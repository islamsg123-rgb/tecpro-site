import "server-only";
import { bancoEmDemonstracao, certificadoDoAluno, certificadoFoiPago, db, registrarEventoMatricula, apagarProgressoDoCurso } from "./dados";
import { cursosRemovidos, definirCursoRemovido } from "./dados/painel";
import { obterCarrinho } from "./dados/carrinhos";
import { regraDoCertificado } from "./config-certificados";
import { obterConfigLembretes, salvarConfigLembretes, type ConfigLembretes } from "./lembretes";
import { arquivarSequencia, conclusaoRegistrada, conclusoesParaPrazo, sequenciaCertificadoPronta } from "./lembrete-certificado";
import { dataCurta, dataLimite, PRAZO_DIAS, REMOVIDO_PELO_PRAZO } from "./prazo-acesso";

/**
 * Prazo de 30 dias (regra em prazo-acesso.ts, texto nos Termos de uso):
 * na rodada diária das 10h, quem concluiu um curso gratuito há 30 dias e não pagou nem emitiu o certificado
 * perde o curso: ele sai da área do aluno (tabela cursos_removidos, marcado "prazo-30-dias") e o progresso
 * (aulas e etapas) é apagado. Os e-mails dessa conclusão ficam no histórico (arquivados).
 *
 * A matrícula na Escola Avançada continua (a API dela não tem como desvincular), mas o aluno só estuda pelo
 * nosso site, então para ele o curso some. Se ele se matricular de novo no mesmo curso grátis, o curso volta
 * zerado (voltarCursoRetirado) e ele refaz desde a 1ª aula.
 *
 * Proteção: se a pessoa gerou Pix ou boleto do certificado nos últimos 4 dias, espera (o pagamento pode
 * estar a caminho). Se o pagamento chegar, o acesso fica para sempre.
 */

const DIA = 24 * 3_600_000;
const ESPERA_PAGAMENTO_DIAS = 4;

/**
 * Grava o dia em que a regra começou a valer (só na 1ª vez). Devolve a configuração atualizada.
 * Só começa depois que o SQL prazo-30-dias.sql foi rodado: sem ele o 4º e-mail (último aviso) não sai,
 * e ninguém pode perder o curso sem ter recebido o aviso.
 */
export async function garantirInicioDoPrazo(cfg?: ConfigLembretes): Promise<ConfigLembretes> {
  const c = cfg ?? (await obterConfigLembretes());
  if (!c.certificado.prazo.ligado || c.certificado.prazo.inicio) return c;
  if (!(await sequenciaCertificadoPronta("comprar4").catch(() => false))) return c;
  const novo: ConfigLembretes = { ...c, certificado: { ...c.certificado, prazo: { ...c.certificado.prazo, inicio: new Date().toISOString() } } };
  await salvarConfigLembretes(novo);
  return novo;
}

/** Até quando o aluno fica com o curso (para o quadro do certificado). null = regra desligada. */
export async function prazoDoCurso(email: string, cursoId: string): Promise<Date | null> {
  const cfg = (await obterConfigLembretes()).certificado.prazo;
  if (!cfg.ligado) return null;
  const concluiu = await conclusaoRegistrada(email, cursoId).catch(() => null);
  return dataLimite(concluiu ?? new Date(), cfg.inicio);
}

export interface RodadaPrazo {
  retirados: number;
  /** Esperando um Pix/boleto gerado há pouco. */
  esperando: number;
  erros: number;
}

/** Rodada diária: tira o curso de quem passou dos 30 dias sem pagar o certificado. */
export async function rodadaPrazo(): Promise<RodadaPrazo> {
  const r: RodadaPrazo = { retirados: 0, esperando: 0, erros: 0 };
  try {
    const cfg = (await garantirInicioDoPrazo()).certificado.prazo;
    if (!cfg.ligado || !cfg.inicio) return r;
    const agora = Date.now();
    // Quem venceu nos últimos 60 dias (se a rodada falhar uns dias, ainda pega). Quem pagou sai da janela sozinho.
    const desde = new Date(agora - (PRAZO_DIAS + 60) * DIA).toISOString();
    const vencidos = (await conclusoesParaPrazo(desde)).filter((c) => dataLimite(c.criadoEm, cfg.inicio).getTime() <= agora);
    for (const c of vencidos) {
      try {
        const res = await retirarSeVencido(c.email, c.cursoId, c.cursoNome ?? c.cursoId, new Date(agora));
        if (res === "retirado") r.retirados++;
        else if (res === "esperando") r.esperando++;
      } catch (err) {
        r.erros++;
        console.error("[prazo 30 dias]", c.email, c.cursoId, err instanceof Error ? err.message : err);
      }
    }
  } catch (err) {
    console.error("[prazo 30 dias] rodada:", err instanceof Error ? err.message : err);
    r.erros++;
  }
  return r;
}

async function retirarSeVencido(email: string, cursoId: string, cursoNome: string, agora: Date): Promise<"retirado" | "esperando" | "fica"> {
  const [cert, pago, regra, removidos, carrinho] = await Promise.all([
    certificadoDoAluno(email, cursoId), certificadoFoiPago(email, cursoId), regraDoCertificado(cursoId),
    cursosRemovidos(email), obterCarrinho(email, cursoId, "certificado").catch(() => null),
  ]);
  // Emitiu, pagou, ou o curso deixou de ter certificado pago: fica para sempre.
  if (cert || pago || regra.modo !== "pago") return "fica";
  // Já tirado pelo painel: não mexe.
  if (removidos.has(cursoId)) return "fica";
  // Pix/boleto gerado há pouco: espera o pagamento.
  if (carrinho?.etapa === "pagamento" && agora.getTime() - new Date(carrinho.atualizadoEm).getTime() < ESPERA_PAGAMENTO_DIAS * DIA) return "esperando";

  await definirCursoRemovido(email, cursoId, true, REMOVIDO_PELO_PRAZO);
  const apagadas = await apagarProgressoDoCurso(email, cursoId);
  await arquivarSequencia(email, cursoId, agora);
  await registrarEventoMatricula(
    "prazo de 30 dias", true,
    `Curso ${cursoNome} (${cursoId}) saiu da conta de ${email}: ${PRAZO_DIAS} dias sem pagar o certificado. ${apagadas} registros de progresso apagados.`,
  );
  return "retirado";
}

/** Cursos que saíram da conta do aluno pelo prazo (cursoId -> data), para a ficha no painel. */
export async function cursosRetiradosPeloPrazo(emailAluno: string): Promise<Map<string, string>> {
  const email = emailAluno.trim().toLowerCase();
  if (bancoEmDemonstracao) return new Map();
  const { data, error } = await db().from("cursos_removidos").select("curso_id, removido_em").eq("email", email).eq("removido_por", REMOVIDO_PELO_PRAZO);
  if (error) return new Map();
  return new Map((data ?? []).map((x) => [String(x.curso_id), dataCurta(String(x.removido_em))]));
}

/**
 * Matrícula grátis de novo num curso que saiu pelo prazo: devolve o curso (zerado, o progresso já foi apagado).
 * Cursos tirados à mão pelo painel continuam tirados.
 */
export async function voltarCursoRetirado(emailAluno: string, cursoId: string): Promise<void> {
  const email = emailAluno.trim().toLowerCase();
  if (bancoEmDemonstracao) {
    if ((await cursosRemovidos(email)).has(cursoId)) await definirCursoRemovido(email, cursoId, false, "matricula");
    return;
  }
  const { error } = await db().from("cursos_removidos").delete().eq("email", email).eq("curso_id", cursoId).eq("removido_por", REMOVIDO_PELO_PRAZO);
  if (error) console.warn("[prazo 30 dias] devolver curso:", error.message);
}
