import "server-only";
import {
  bancoEmDemonstracao, certificadoDoAluno, certificadoFoiPago, db, EMAIL_DEMO, obterAluno, registrarEventoMatricula, type Certificado,
} from "./dados";
import { getCursos } from "./cursos";
import {
  cancelarEmailAgendado, emailCertificadoEmitido, emailConfigurado, emailConviteCertificado, emailParabensCertificado,
  emailPrazoFinalCertificado, emailUltimoAvisoCertificado, enviarEmail,
} from "./email";
import { dataLimite, PRAZO_DIAS } from "./prazo-acesso";
import { linkPdfCertificado, linkValidarCertificado, nomeArquivoCertificado, pdfDoCertificado } from "./certificado-arquivo";
import { linkDescadastro, obterConfigLembretes } from "./lembretes";
import { linkEmitirCertificado } from "./whatsapp-certificado";

/**
 * E-mails do certificado:
 *  - "comprar": concluiu um curso de certificado pago, viu a tela do certificado e não comprou.
 *     Sai X horas depois (padrão 1). Se comprar antes, o e-mail é cancelado.
 *     A data desta linha também marca a conclusão, para contar o 2º e o 3º.
 *  - "comprar2" (convite) e "comprar3" (aviso importante): X dias depois da conclusão (padrão 1 e 7),
 *     só se a pessoa ainda não comprou/emitiu. A rodada diária das 10h agenda no Resend os que vencem
 *     nas próximas 24h, para saírem no horário exato. Comprou antes: os que faltam são cancelados.
 *  - "comprar4" (último aviso do prazo de 30 dias): X dias depois da conclusão (padrão 25). Só sai com o
 *     prazo de acesso ligado; diz a data em que o curso e o progresso saem da conta (prazo-certificado.ts).
 *  - "entrega": certificado emitido, vai em PDF anexo (na hora).
 * O atraso usa o agendamento do próprio Resend (o e-mail fica guardado lá e sai no horário),
 * então não depende do envio diário das 10h. Cada tipo sai no máximo 1 vez por aluno e curso.
 * Tabela: supabase/migrations/0012_lembretes_certificado.sql.
 */

export type TipoEmailCertificado = "comprar" | "comprar2" | "comprar3" | "comprar4" | "entrega";
export const NOME_EMAIL_CERTIFICADO: Record<TipoEmailCertificado, string> = {
  comprar: "1º Parabéns", comprar2: "2º Convite para emitir", comprar3: "3º Aviso importante", comprar4: "4º Último aviso (prazo)",
  entrega: "Certificado em PDF",
};
/** Os 4 e-mails para quem concluiu e não comprou, na ordem. */
export const SEQUENCIA_CERTIFICADO = ["comprar", "comprar2", "comprar3", "comprar4"] as const;
type TipoSequencia = (typeof SEQUENCIA_CERTIFICADO)[number];
const TIPO_HISTORICO = { comprar: "cert_parabens", comprar2: "cert_convite", comprar3: "cert_ultimo", comprar4: "cert_prazo" } as const;
/** Linha "comprar" de quem desligou o 1º e-mail: só marca a data da conclusão. */
const SO_MARCA = "1º e-mail desligado no painel: esta linha só marca a conclusão (conta os outros e-mails e o prazo de 30 dias).";

export interface RegistroEmailCertificado {
  id: number;
  tipo: TipoEmailCertificado;
  email: string;
  nome: string | null;
  cursoId: string;
  cursoNome: string | null;
  resendId: string | null;
  agendadoPara: string | null;
  status: "reservado" | "agendado" | "cancelado" | "enviado" | "erro";
  detalhe: string | null;
  criadoEm: string;
}

const norm = (e: string) => e.trim().toLowerCase();
const HORA = 3_600_000;
const DIA = 24 * HORA;

const gMem = globalThis as unknown as { __emailsCertDemo?: { lista: RegistroEmailCertificado[]; seq: number } };
const mem = () => (gMem.__emailsCertDemo ??= { lista: [], seq: 1 });

const daLinha = (r: Record<string, unknown>): RegistroEmailCertificado => ({
  id: Number(r.id), tipo: r.tipo as TipoEmailCertificado, email: String(r.email), nome: (r.nome as string) ?? null,
  cursoId: String(r.curso_id), cursoNome: (r.curso_nome as string) ?? null, resendId: (r.resend_id as string) ?? null,
  agendadoPara: (r.agendado_para as string) ?? null, status: r.status as RegistroEmailCertificado["status"],
  detalhe: (r.detalhe as string) ?? null, criadoEm: String(r.criado_em),
});

/** Agendado cujo horário já passou = já saiu. */
export const situacaoReal = (r: RegistroEmailCertificado): RegistroEmailCertificado["status"] =>
  r.status === "agendado" && r.agendadoPara && new Date(r.agendadoPara).getTime() <= Date.now() ? "enviado" : r.status;

/** Últimos e-mails do certificado (painel). `tabelaFaltando` = o SQL ainda não foi rodado. */
export async function listarEmailsCertificado(limite = 200): Promise<{ lista: RegistroEmailCertificado[]; tabelaFaltando: boolean }> {
  if (bancoEmDemonstracao) return { lista: [...mem().lista].sort((a, b) => b.criadoEm.localeCompare(a.criadoEm)).slice(0, limite), tabelaFaltando: false };
  const { data, error } = await db().from("lembretes_certificado").select("*").order("criado_em", { ascending: false }).limit(limite);
  if (error) return { lista: [], tabelaFaltando: true };
  return { lista: (data ?? []).map(daLinha), tabelaFaltando: false };
}

/** Reserva a linha (tipo, aluno, curso). false = já existe (já foi tratado) ou a tabela não existe. */
async function reservar(
  tipo: TipoEmailCertificado, email: string, cursoId: string, cursoNome: string, nome: string | null, faltaSql?: () => void,
): Promise<number | null> {
  if (bancoEmDemonstracao) {
    if (mem().lista.some((r) => r.tipo === tipo && r.email === email && r.cursoId === cursoId)) return null;
    const r: RegistroEmailCertificado = {
      id: mem().seq++, tipo, email, nome, cursoId, cursoNome, resendId: null, agendadoPara: null, status: "reservado", detalhe: null, criadoEm: new Date().toISOString(),
    };
    mem().lista.push(r);
    return r.id;
  }
  const { data, error } = await db().from("lembretes_certificado")
    .insert({ tipo, email, curso_id: cursoId, curso_nome: cursoNome, nome, status: "reservado" }).select("id").maybeSingle();
  if (error) {
    if (error.code === "23514") faltaSql?.();
    if (error.code !== "23505") console.error("[email certificado] reservar:", error.message);
    return null;
  }
  return data ? Number(data.id) : null;
}

async function atualizar(id: number, campos: Partial<{ status: string; resend_id: string | null; agendado_para: string | null; detalhe: string | null }>) {
  if (bancoEmDemonstracao) {
    const r = mem().lista.find((x) => x.id === id);
    if (r) Object.assign(r, {
      ...(campos.status ? { status: campos.status } : {}),
      ...("resend_id" in campos ? { resendId: campos.resend_id } : {}),
      ...("agendado_para" in campos ? { agendadoPara: campos.agendado_para } : {}),
      ...("detalhe" in campos ? { detalhe: campos.detalhe } : {}),
    });
    return;
  }
  const { error } = await db().from("lembretes_certificado").update({ ...campos, atualizado_em: new Date().toISOString() }).eq("id", id);
  if (error) console.error("[email certificado] atualizar:", error.message);
}

async function descadastrado(email: string): Promise<boolean> {
  if (bancoEmDemonstracao) return false;
  const { data } = await db().from("lembretes_descadastro").select("email").eq("email", email).maybeSingle();
  return Boolean(data);
}

/**
 * Um dos 4 e-mails da sequência. `prazo` = a regra dos 30 dias está ligada (os 3 primeiros ganham o aviso discreto);
 * `venceEm` = dia em que o curso sai da conta (só o 4º usa).
 */
function modelo(tipo: TipoSequencia, d: { nome: string; curso: string; horas: number; link: string; linkSair: string; prazo: boolean; venceEm: string }) {
  if (tipo === "comprar4") return emailPrazoFinalCertificado(d);
  const m = { comprar: emailParabensCertificado, comprar2: emailConviteCertificado, comprar3: emailUltimoAvisoCertificado }[tipo];
  return m(d);
}

/** Monta um dos e-mails da sequência (com o link de sair da lista). */
function montarSequencia(tipo: TipoSequencia, d: { nome: string; curso: string; horas: number; slug: string; email: string; prazo: boolean; venceEm: string }) {
  const linkSair = linkDescadastro(d.email);
  return {
    ...modelo(tipo, { nome: d.nome, curso: d.curso, horas: d.horas, link: linkEmitirCertificado(d.slug), linkSair, prazo: d.prazo, venceEm: d.venceEm }),
    cabecalhos: { "List-Unsubscribe": `<${linkSair}>` },
  };
}

/** Guarda o e-mail no Resend para sair no horário `quando` e registra. Nunca lança erro. */
async function agendarNoResend(
  id: number, tipo: TipoSequencia, email: string, curso: { nome: string; cargaHoraria: number; slug: string }, nome: string, quando: string,
  prazo: { ligado: boolean; venceEm: string },
) {
  try {
    const e = montarSequencia(tipo, { nome, curso: curso.nome, horas: curso.cargaHoraria, slug: curso.slug, email, prazo: prazo.ligado, venceEm: prazo.venceEm });
    const resendId = await enviarEmail({ para: email, ...e, agendarPara: quando, tipo: TIPO_HISTORICO[tipo], curso: curso.nome });
    await atualizar(id, { status: "agendado", resend_id: resendId, agendado_para: quando });
    return true;
  } catch (err) {
    await atualizar(id, { status: "erro", detalhe: (err instanceof Error ? err.message : String(err)).slice(0, 500) });
    return false;
  }
}

/** Aluno viu a tela do certificado (curso concluído, certificado pago e não comprado). */
export async function lembrarDeComprar(emailAluno: string, cursoId: string) {
  try {
    const cfg = (await obterConfigLembretes()).certificado;
    const algumEmail = (cfg.ligado || cfg.segundo.ligado || cfg.terceiro.ligado || cfg.quarto.ligado) && emailConfigurado;
    // A linha "comprar" também marca a data da conclusão para o prazo de 30 dias: grava mesmo sem e-mails.
    if (!algumEmail && !cfg.prazo.ligado) return;
    const email = norm(emailAluno);
    if (email === EMAIL_DEMO && !bancoEmDemonstracao) return;
    const [cursos, aluno, saiu] = await Promise.all([getCursos(), obterAluno(email), descadastrado(email)]);
    if (saiu && !cfg.prazo.ligado) return;
    const curso = cursos.find((c) => c.id === cursoId);
    if (!curso) return;
    const id = await reservar("comprar", email, cursoId, curso.nome, aluno?.nome ?? null);
    if (id === null) return;
    if (!cfg.ligado || !emailConfigurado || saiu) {
      await atualizar(id, { status: "cancelado", detalhe: saiu ? "A pessoa saiu da lista de e-mails: esta linha só marca a conclusão." : SO_MARCA });
      return;
    }
    const quando = new Date(Date.now() + Math.max(cfg.horas, 0.1) * HORA).toISOString();
    await agendarNoResend(id, "comprar", email, curso, aluno?.nome ?? "", quando, {
      ligado: cfg.prazo.ligado, venceEm: dataLimite(new Date(), cfg.prazo.inicio).toISOString(),
    });
  } catch (err) {
    console.error("[email certificado] agendar comprar:", err instanceof Error ? err.message : err);
  }
}

export interface RodadaCertificado {
  agendados: number;
  erros: number;
  /** O SQL emails-certificado-3.sql ainda não foi rodado (a tabela não aceita o 2º e o 3º). */
  faltaSql: boolean;
}

/**
 * Rodada diária (junto com os lembretes das 10h): agenda o 2º, o 3º e o 4º e-mail de quem concluiu
 * e ainda não comprou. Pega os que vencem até daqui a 24h (saem no horário exato pelo Resend).
 * Quem concluiu há muito tempo (vencimento há mais de 30 dias) não recebe: evita mandar e-mails
 * velhos no dia em que o painel liga um e-mail novo.
 * O 4º (prazo) conta a partir da conclusão ou do início da regra dos 30 dias, o que for mais tarde,
 * e não sai se o curso já tiver saído da conta.
 */
export async function rodadaEmailsCertificado(): Promise<RodadaCertificado> {
  const r: RodadaCertificado = { agendados: 0, erros: 0, faltaSql: false };
  try {
    const cfg = (await obterConfigLembretes()).certificado;
    const etapas = ([["comprar2", cfg.segundo], ["comprar3", cfg.terceiro], ["comprar4", cfg.quarto]] as const)
      .filter(([t, e]) => e.ligado && e.dias > 0 && (t !== "comprar4" || cfg.prazo.ligado));
    if (!etapas.length || !emailConfigurado) return r;
    const agora = Date.now();
    // Com o prazo ligado, quem concluiu antes da regra ainda pode receber o 4º: lê desde o início da regra.
    const desdeRegra = cfg.prazo.ligado && cfg.prazo.inicio ? new Date(cfg.prazo.inicio).getTime() - 2 * PRAZO_DIAS * DIA : agora;
    const maisAntigo = new Date(Math.min(agora - (Math.max(...etapas.map(([, e]) => e.dias)) + 30) * DIA, desdeRegra)).toISOString();
    let linhas: RegistroEmailCertificado[];
    if (bancoEmDemonstracao) linhas = mem().lista.filter((x) => x.criadoEm >= maisAntigo || x.tipo !== "comprar");
    else {
      const { data, error } = await db().from("lembretes_certificado").select("*")
        .in("tipo", SEQUENCIA_CERTIFICADO as unknown as string[]).gte("criado_em", maisAntigo).limit(10000);
      if (error) return r;
      linhas = (data ?? []).map(daLinha);
    }
    const ja = new Set(linhas.filter((x) => x.tipo !== "comprar").map((x) => `${x.tipo}|${x.email}|${x.cursoId}`));
    const cursos = await getCursos();
    const conferido = new Map<string, boolean>();
    for (const base of linhas.filter((x) => x.tipo === "comprar")) {
      const concluiu = new Date(base.criadoEm).getTime();
      const saiDaConta = dataLimite(base.criadoEm, cfg.prazo.inicio ?? new Date(agora).toISOString());
      for (const [tipo, etapa] of etapas) {
        // O 4º conta a partir do mesmo ponto do prazo (conclusão, ou início da regra para quem concluiu antes).
        const ponto = tipo === "comprar4" ? saiDaConta.getTime() - PRAZO_DIAS * DIA : concluiu;
        const vence = ponto + etapa.dias * DIA;
        if (vence > agora + DIA || vence < agora - 30 * DIA) continue;
        if (tipo === "comprar4" && saiDaConta.getTime() <= agora + HORA) continue;
        if (ja.has(`${tipo}|${base.email}|${base.cursoId}`)) continue;
        const curso = cursos.find((c) => c.id === base.cursoId);
        if (!curso) continue;
        // Ainda não comprou nem emitiu? (uma consulta por aluno e curso)
        const chave = `${base.email}|${base.cursoId}`;
        if (!conferido.has(chave)) {
          const [cert, pago, saiu] = await Promise.all([
            certificadoDoAluno(base.email, base.cursoId), certificadoFoiPago(base.email, base.cursoId), descadastrado(base.email),
          ]);
          conferido.set(chave, !cert && !pago && !saiu);
        }
        if (!conferido.get(chave)) continue;
        const id = await reservar(tipo, base.email, base.cursoId, curso.nome, base.nome, () => (r.faltaSql = true));
        if (r.faltaSql) return r;
        if (id === null) continue;
        const quando = new Date(Math.max(vence, agora + 5 * 60_000)).toISOString();
        const prazo = { ligado: cfg.prazo.ligado, venceEm: saiDaConta.toISOString() };
        if (await agendarNoResend(id, tipo, base.email, curso, base.nome ?? "", quando, prazo)) r.agendados++;
        else r.erros++;
        await new Promise((ok) => setTimeout(ok, 550)); // o Resend aceita até 2 por segundo
      }
    }
  } catch (err) {
    console.error("[email certificado] rodada:", err instanceof Error ? err.message : err);
    r.erros++;
  }
  return r;
}

/** O banco já aceita este tipo de e-mail? (false = falta rodar o SQL: comprar3 = emails-certificado-3.sql, comprar4 = prazo-30-dias.sql) */
export async function sequenciaCertificadoPronta(tipo: "comprar3" | "comprar4" = "comprar3"): Promise<boolean> {
  if (bancoEmDemonstracao) return true;
  const teste = { tipo, email: "__verificacao__", curso_id: "__verificacao__", status: "cancelado" };
  const { error } = await db().from("lembretes_certificado").insert(teste);
  if (error && error.code === "23514") return false;
  await db().from("lembretes_certificado").delete().eq("email", "__verificacao__");
  return true;
}

/** Quando a pessoa concluiu o curso (linha "comprar"), ou null se ainda não há registro. */
export async function conclusaoRegistrada(emailAluno: string, cursoId: string): Promise<string | null> {
  const email = norm(emailAluno);
  if (bancoEmDemonstracao) return mem().lista.find((r) => r.tipo === "comprar" && r.email === email && r.cursoId === cursoId)?.criadoEm ?? null;
  const { data, error } = await db().from("lembretes_certificado").select("criado_em")
    .eq("tipo", "comprar").eq("email", email).eq("curso_id", cursoId).maybeSingle();
  if (error || !data) return null;
  return String(data.criado_em);
}

/** Linhas "comprar" (uma por conclusão sem certificado), para a rodada do prazo de 30 dias. */
export async function conclusoesParaPrazo(desde: string): Promise<RegistroEmailCertificado[]> {
  if (bancoEmDemonstracao) return mem().lista.filter((r) => r.tipo === "comprar" && r.criadoEm >= desde);
  const { data, error } = await db().from("lembretes_certificado").select("*").eq("tipo", "comprar").gte("criado_em", desde).limit(10000);
  if (error) throw error;
  return (data ?? []).map(daLinha);
}

/**
 * O curso saiu da conta pelo prazo: os e-mails dessa conclusão ficam no histórico, mas com o curso marcado
 * como "<id>~saiu-AAAA-MM-DD". Assim, se a pessoa se matricular de novo e concluir, a sequência e o prazo recomeçam.
 */
export async function arquivarSequencia(emailAluno: string, cursoId: string, quando: Date): Promise<void> {
  const email = norm(emailAluno);
  const novo = `${cursoId}~saiu-${quando.toISOString().slice(0, 10)}`;
  if (bancoEmDemonstracao) {
    for (const r of mem().lista) if (r.email === email && r.cursoId === cursoId && r.tipo !== "entrega") r.cursoId = novo;
    return;
  }
  const { error } = await db().from("lembretes_certificado").update({ curso_id: novo, atualizado_em: new Date().toISOString() })
    .eq("email", email).eq("curso_id", cursoId).in("tipo", SEQUENCIA_CERTIFICADO as unknown as string[]);
  if (error) throw error;
}

/** Cancela um e-mail agendado que ainda não saiu (a pessoa comprou). Nunca lança erro. */
async function cancelar(emailAluno: string, cursoId: string) {
  try {
    const email = norm(emailAluno);
    let linhas: RegistroEmailCertificado[];
    if (bancoEmDemonstracao) linhas = mem().lista.filter((r) => r.tipo !== "entrega" && r.email === email && r.cursoId === cursoId);
    else {
      const { data, error } = await db().from("lembretes_certificado").select("*")
        .in("tipo", SEQUENCIA_CERTIFICADO as unknown as string[]).eq("email", email).eq("curso_id", cursoId);
      if (error) return;
      linhas = (data ?? []).map(daLinha);
    }
    for (const r of linhas) {
      if (situacaoReal(r) !== "agendado") continue;
      try {
        if (r.resendId) await cancelarEmailAgendado(r.resendId);
        await atualizar(r.id, { status: "cancelado" });
      } catch (err) {
        await atualizar(r.id, { detalhe: `Não deu para cancelar: ${(err instanceof Error ? err.message : String(err)).slice(0, 400)}` });
      }
    }
  } catch (err) {
    console.error("[email certificado] cancelar:", err instanceof Error ? err.message : err);
  }
}

/** Certificado pago (ou crédito do pacote usado): cancela os e-mails da sequência que ainda não saíram. */
export async function certificadoLiberado(email: string, cursoId: string) {
  await cancelar(email, cursoId);
}

/** Manda o certificado em PDF por e-mail. `forcar` = reenvio pelo painel (manda mesmo se já foi). */
export async function enviarCertificadoPorEmail(cert: Certificado, forcar = false): Promise<void> {
  const email = norm(cert.email);
  const pdf = await pdfDoCertificado(cert);
  const e = emailCertificadoEmitido({
    nome: cert.nomeAluno, curso: cert.cursoNome, horas: cert.cargaHoraria, codigo: cert.codigo, emitidoEm: cert.emitidoEm,
    linkPdf: linkPdfCertificado(cert.codigo), linkValidar: linkValidarCertificado(cert.codigo),
  });
  const id = await reservar("entrega", email, cert.cursoId, cert.cursoNome, cert.nomeAluno);
  if (id === null && !forcar) return;
  try {
    const resendId = await enviarEmail({ para: email, ...e, tipo: "cert_pdf", curso: cert.cursoNome, anexos: [{ nome: nomeArquivoCertificado(cert), conteudo: pdf }] });
    if (id !== null) await atualizar(id, { status: "enviado", resend_id: resendId, agendado_para: new Date().toISOString() });
    await registrarEventoMatricula("e-mail do certificado", true, `Certificado ${cert.codigo} enviado para ${email}${forcar ? " (reenvio pelo painel)" : ""}`);
  } catch (err) {
    const msg = (err instanceof Error ? err.message : String(err)).slice(0, 500);
    if (id !== null) await atualizar(id, { status: "erro", detalhe: msg });
    await registrarEventoMatricula("e-mail do certificado", false, `${cert.codigo} para ${email}: ${msg}`);
    throw err;
  }
}

/** Certificado acabou de ser emitido: manda o PDF (se ligado). Nunca lança erro. */
export async function certificadoEmitido(cert: Certificado) {
  try {
    const cfg = (await obterConfigLembretes()).certificado;
    if (!cfg.entrega || !emailConfigurado) return;
    if (norm(cert.email) === EMAIL_DEMO && !bancoEmDemonstracao) return;
    await enviarCertificadoPorEmail(cert);
  } catch (err) {
    console.error("[email certificado] entrega:", err instanceof Error ? err.message : err);
  }
}

/** E-mails de exemplo (prévia e teste do painel). */
export function exemploEmailCertificado(tipo: TipoEmailCertificado, nome: string, emailSair: string, prazo = true) {
  const base = { nome, curso: "Excel Avançado", horas: 40 };
  if (tipo !== "entrega") {
    return modelo(tipo, {
      ...base, link: linkEmitirCertificado("excel-avancado"), linkSair: linkDescadastro(emailSair),
      prazo, venceEm: new Date(Date.now() + 5 * DIA).toISOString(),
    });
  }
  return emailCertificadoEmitido({
    ...base, codigo: "TP-AB2C-D3EF", emitidoEm: new Date().toISOString(),
    linkPdf: linkPdfCertificado("TP-AB2C-D3EF"), linkValidar: linkValidarCertificado("TP-AB2C-D3EF"),
  });
}
