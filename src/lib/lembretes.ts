import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { bancoEmDemonstracao, certificadosEmitidosDesde, db, EMAIL_DEMO, lerEmPaginas, listarAlunos, progressoPorAlunoCurso } from "./dados";

/** Lê uma tabela inteira em páginas de 1000 linhas (o Supabase não devolve mais que isso por vez). */
async function lerTudo(
  consulta: (de: number, ate: number) => PromiseLike<{ data: Record<string, unknown>[] | null; error: { message: string } | null }>,
): Promise<Record<string, unknown>[]> {
  // Pede 4 páginas de 1000 ao mesmo tempo (antes era uma depois da outra) até vir uma página incompleta.
  const out: Record<string, unknown>[] = [];
  for (let de = 0; de < 1_000_000; de += 4000) {
    const lote = await Promise.all([0, 1, 2, 3].map((i) => consulta(de + i * 1000, de + i * 1000 + 999)));
    for (const { data, error } of lote) {
      if (error) throw new Error(error.message);
      out.push(...(data ?? []));
      if (!data || data.length < 1000) return out;
    }
  }
  return out;
}
import { getCursos, getModulos, quantasAulas } from "./cursos";
import { listarCarrinhos } from "./dados/carrinhos";
import { telefonesDemonstracao } from "./dados/painel";
import { emailConfigurado, emailLembrete, emailNuncaComecou, emailProximoCurso, enviarEmailsEmLote, type CursoIndicado } from "./email";
import { idsCursosMaisProcurados } from "./dados/mais-procurados";
import type { Curso } from "./types";
import resumosCursos from "@/data/resumos-cursos.json";

/** 1ª frase do texto escrito pela escola para o curso ("Para quem quer..."); sem texto, o resumo da Escola Avançada. */
function fraseDoCurso(c: Curso): string {
  const t = (resumosCursos as Record<string, string>)[c.id];
  if (!t) return c.resumo ?? "";
  const corte = t.indexOf(". ");
  return corte > 0 ? t.slice(0, corte + 1) : t;
}
import { SITE_OFICIAL } from "./site";
import { diasDesde } from "./dias";
import { titulosLocais } from "./conteudo-escola";
import { aberturasNuncaComecou, emailsQueVoltaram, inserirComNovaTentativa, lembretesQueSairam } from "./dados/emails";

/** Tempo máximo mandando lembretes numa rodada (a função da Vercel tem 5 minutos no total). */
const TEMPO_MAXIMO_ENVIO = 200_000;
/** Curso usado nas prévias do painel (Administração, id 16 na Escola Avançada). */
const ID_CURSO_EXEMPLO = "16";

/**
 * Lembretes de estudo: quando o aluno começou um curso, não terminou e ficou alguns dias
 * sem estudar, o site manda um e-mail chamando de volta.
 *
 *  - 6 lembretes por "parada" (padrão: 1, 3, 5, 7, 9 e 25 dias sem estudar). Depois disso, para.
 *    O 1º não se repete para o mesmo curso em 7 dias (quem estuda dia sim, dia não não recebe um a cada volta).
 *  - Se o aluno voltar a estudar, a contagem recomeça do zero.
 *  - Curso concluído, curso removido pelo painel, aluno excluído ou descadastrado: não recebe.
 *  - No máximo 1 e-mail por pessoa a cada 2 dias, mesmo com vários cursos parados.
 *  - Também (liga separado no painel): matriculados que nunca abriram uma aula (padrão: 8 e-mails,
 *    nos dias 1, 3, 5, 7, 10, 14, 21 e 30 depois da matrícula; para assim que a pessoa abre a 1ª aula).
 *  - Também (liga separado): "Próximo curso" para quem concluiu e emitiu o certificado (padrão: 3 e-mails, 2, 15 e 30
 *    dias depois de emitir), indicando cursos da mesma área. Para sozinho se a pessoa se matricular ou estudar outro curso.
 * Roda todo dia sozinho (Cron da Vercel, vercel.json) e também pelo botão do painel.
 * Tabelas: supabase/migrations/0010_lembretes_estudo.sql.
 */

const norm = (e: string) => e.trim().toLowerCase();
const DIA = 86_400_000;

/* ---------- Configuração (painel > Alunos > Lembretes de estudo) ---------- */

export interface ConfigLembretes {
  ligado: boolean;
  /** Dias sem estudar para mandar cada lembrete (6, em ordem crescente) */
  dias: number[];
  /** Quem parou há mais tempo que isso não recebe (evita mandar para quem sumiu há meses no dia em que ligar) */
  limiteDias: number;
  /** Antigo máximo de e-mails por dia. Não é mais usado (sem limite desde 2026-12-09); fica só para ler configurações antigas. */
  maximoPorDia: number;
  /** Mensagem pronta do botão "Chamar no WhatsApp" */
  mensagemWhatsapp: string;
  /** Matriculados que nunca abriram uma aula (dias contados da matrícula) */
  nuncaComecou: GrupoExtra;
  /** Emitiu o certificado: e-mails indicando o próximo curso (dias contados da emissão) */
  proximoCurso: GrupoProximo;
  /** E-mails do certificado (não dependem da rodada das 10h) */
  certificado: ConfigCertificado;
  /**
   * Versão da configuração salva. 2 = sequência de 8 e-mails para quem nunca começou e teto de 300 por dia;
   * 3 = sequência de 6 e-mails para quem parou no meio do curso (configurações salvas antes ganham os valores novos sozinhas).
   */
  versao?: number;
}

export interface ConfigCertificado {
  /** Parabéns + importância do certificado para quem concluiu e não comprou */
  ligado: boolean;
  /** Quantas horas depois de ver a tela do certificado sem comprar */
  horas: number;
  /** Manda o certificado em PDF por e-mail assim que é emitido */
  entrega: boolean;
  /**
   * E-mails 2 a 8 da sequência (posição 0 = 2º e-mail), X dias depois de concluir, se ainda não emitiu.
   * O 7º e o 8º (faltam 5 dias / último aviso) só saem com o prazo de acesso ligado.
   */
  emails: EtapaCertificado[];
  /** Sequência antiga de 4 e-mails (2026-11): só lida para levar o "desligado" para a nova. */
  segundo?: EtapaCertificado;
  terceiro?: EtapaCertificado;
  quarto?: EtapaCertificado;
  /** Prazo de acesso de 30 dias para quem concluiu e não pagou o certificado (ver prazo-certificado.ts) */
  prazo: ConfigPrazoAcesso;
  /**
   * Desconto no Certificado Individual (pedido do dono, 2026-12-09): aparece do 5º ao 8º e-mail e vale, para quem
   * recebeu um desses e-mails, até o fim do prazo de 30 dias. Entra sozinho na tela do certificado (sem cupom).
   * Só funciona com o prazo ligado (o e-mail precisa da data até quando vale).
   */
  desconto: ConfigDescontoCertificado;
}

export interface ConfigDescontoCertificado {
  ligado: boolean;
  /** Preço do Certificado Individual com desconto, em centavos */
  precoCentavos: number;
}

/** O desconto aparece a partir deste e-mail da sequência (o 5º, 14 dias depois de concluir). */
export const EMAIL_DO_DESCONTO = 5;

export interface ConfigPrazoAcesso {
  ligado: boolean;
  /**
   * Quando a regra começou a valer (gravado na 1ª rodada diária). Quem concluiu antes disso
   * conta os 30 dias a partir desta data, e não da conclusão.
   */
  inicio: string | null;
}

export interface EtapaCertificado {
  ligado: boolean;
  dias: number;
}

export interface GrupoProximo {
  ligado: boolean;
  /** Dias depois de emitir o certificado de cada e-mail (3 e-mails, em ordem crescente) */
  dias: number[];
}

export interface GrupoExtra {
  ligado: boolean;
  /** Dias depois da matrícula de cada e-mail (8 e-mails, em ordem crescente) */
  dias: number[];
  mensagemWhatsapp: string;
}

/** Tipo de lembrete: aluno parado no meio do curso ou matriculado que nunca começou. */
export type TipoLembrete = "parado" | "nunca" | "proximo";
export const NOME_TIPO: Record<TipoLembrete, string> = { parado: "Parou de estudar", nunca: "Nunca começou", proximo: "Próximo curso" };

export const MENSAGEM_WHATSAPP_PADRAO =
  "Oi, {nome}! Tudo bem? Aqui é da Tecpro Multi Ensino 😊\n\n" +
  "Vi que você já fez {progresso} do curso *{curso}* e está há {dias} dias sem estudar. Você está indo muito bem, não pare agora!\n\n" +
  "Que tal separar 15 minutinhos hoje? É só continuar de onde parou: {link}\n\n" +
  "Se tiver qualquer dificuldade, me chama aqui que eu te ajudo.";

export const MENSAGEM_WHATSAPP_NUNCA =
  "Oi, {nome}! Tudo bem? Aqui é da Tecpro Multi Ensino 😊\n\n" +
  "Seu curso *{curso}* já está liberado faz {dias} dias, mas vi que você ainda não assistiu à primeira aula. Aconteceu alguma coisa? Conseguiu entrar?\n\n" +
  "É só entrar aqui com o seu e-mail: {link}\n\n" +
  "Se tiver qualquer dificuldade, me chama aqui que eu te ajudo.";

/** Quantos e-mails tem a sequência de quem parou no meio do curso (pedido do dono, 2026-12-04) */
export const QTD_PARADO = 6;
export const DIAS_PARADO_PADRAO = [1, 3, 5, 7, 9, 25] as const;
/** O 1º lembrete não se repete para o mesmo curso dentro destes dias. */
const DIAS_SEM_REPETIR_PRIMEIRO = 7;

/** Quantos e-mails tem a sequência de quem nunca começou */
export const QTD_NUNCA = 8;
export const DIAS_NUNCA_PADRAO = [1, 3, 5, 7, 10, 14, 21, 30] as const;
/**
 * Quem não abriu nenhum dos primeiros e-mails não recebe os do meio (só o último, de despedida).
 * Mandar muito e-mail para quem não abre faz o Gmail jogar os e-mails da escola no spam.
 */
export const NUNCA_SEM_ABRIR_APOS = 4;

/** E-mails "Próximo curso" para quem emitiu o certificado (pedido do dono, 2026-12-17): 2, 15 e 30 dias depois. */
export const QTD_PROXIMO = 3;
export const DIAS_PROXIMO_PADRAO = [2, 15, 30] as const;
/** Cursos indicados em cada e-mail "Próximo curso". */
const CURSOS_POR_EMAIL = 3;
/**
 * Um e-mail "Próximo curso" só sai até 7 dias depois do dia dele. Assim, no dia em que ligar, quem emitiu
 * o certificado há meses não recebe nada, e quem perdeu uma rodada ainda recebe.
 */
const JANELA_PROXIMO = 7;

/** Dias dos e-mails 2 a 8 do certificado (pedido do dono, 2026-12-03): 1, 3, 7, 14, 20, 25 e 28 dias depois de concluir. */
export const DIAS_EMAILS_CERTIFICADO = [1, 3, 7, 14, 20, 25, 28];

export const CONFIG_LEMBRETES_PADRAO: ConfigLembretes = {
  ligado: false, dias: [...DIAS_PARADO_PADRAO], limiteDias: 45, maximoPorDia: 300, mensagemWhatsapp: MENSAGEM_WHATSAPP_PADRAO,
  nuncaComecou: { ligado: false, dias: [...DIAS_NUNCA_PADRAO], mensagemWhatsapp: MENSAGEM_WHATSAPP_NUNCA },
  proximoCurso: { ligado: true, dias: [...DIAS_PROXIMO_PADRAO] },
  certificado: { ligado: true, horas: 1, entrega: true, emails: DIAS_EMAILS_CERTIFICADO.map((dias) => ({ ligado: true, dias })),
    prazo: { ligado: true, inicio: null }, desconto: { ligado: true, precoCentavos: 1990 } },
  versao: 3,
};

/**
 * E-mails 2 a 8 salvos, completando com o padrão. Configuração antiga (4 e-mails): o 2º, o 3º e o 4º de antes
 * viraram o 2º, o 4º e o 7º de agora, e quem estava desligado continua desligado.
 */
function completarEmails(c: Partial<ConfigCertificado> | undefined): EtapaCertificado[] {
  const padrao = DIAS_EMAILS_CERTIFICADO.map((dias) => ({ ligado: true, dias }));
  if (c?.emails?.length) return padrao.map((p, i) => ({ ...p, ...c.emails![i] }));
  const antigo: [EtapaCertificado | undefined, number][] = [[c?.segundo, 0], [c?.terceiro, 2], [c?.quarto, 5]];
  for (const [e, i] of antigo) if (e && e.ligado === false) padrao[i].ligado = false;
  return padrao;
}

/** Junta o que está salvo com o padrão (configurações antigas não têm os grupos novos). */
function completar(c: Partial<ConfigLembretes> | undefined): ConfigLembretes {
  const p = CONFIG_LEMBRETES_PADRAO;
  // Configuração salva antes da versão 2: tinha só 3 e-mails para quem nunca começou e teto de 90 por dia.
  const antiga = c && (c.versao ?? 1) < 2;
  const nunca = { ...p.nuncaComecou, ...c?.nuncaComecou };
  if (antiga || !Array.isArray(nunca.dias) || nunca.dias.length !== QTD_NUNCA) nunca.dias = [...DIAS_NUNCA_PADRAO];
  // Antes da versão 3, quem parou de estudar tinha só 3 e-mails (3, 7 e 14 dias).
  const diasParado = c && (c.versao ?? 1) >= 3 && Array.isArray(c.dias) && c.dias.length === QTD_PARADO ? c.dias : [...DIAS_PARADO_PADRAO];
  return {
    ...p, ...c,
    dias: diasParado,
    ...(antiga ? { maximoPorDia: Math.max(c?.maximoPorDia ?? 0, p.maximoPorDia), limiteDias: Math.max(c?.limiteDias ?? 0, p.limiteDias) } : {}),
    versao: p.versao,
    nuncaComecou: nunca,
    proximoCurso: {
      ligado: c?.proximoCurso?.ligado ?? p.proximoCurso.ligado,
      dias: Array.isArray(c?.proximoCurso?.dias) && c.proximoCurso.dias.length === QTD_PROXIMO ? c.proximoCurso.dias : [...DIAS_PROXIMO_PADRAO],
    },
    certificado: {
      ...p.certificado, ...c?.certificado,
      emails: completarEmails(c?.certificado),
      prazo: { ...p.certificado.prazo, ...c?.certificado?.prazo },
      desconto: { ...p.certificado.desconto, ...c?.certificado?.desconto },
    },
  };
}

const gMem = globalThis as unknown as {
  __lembretesDemo?: { config?: ConfigLembretes; registros: RegistroLembrete[]; descadastro: Set<string>; seq: number; ultima?: UltimaRodada };
};
const mem = () => (gMem.__lembretesDemo ??= { registros: [], descadastro: new Set(), seq: 1 });

export async function obterConfigLembretes(): Promise<ConfigLembretes> {
  if (bancoEmDemonstracao) return completar(mem().config);
  const { data, error } = await db().from("configuracoes_loja").select("valor").eq("chave", "lembretes").maybeSingle();
  if (error) return CONFIG_LEMBRETES_PADRAO;
  return completar((data?.valor as Partial<ConfigLembretes>) ?? undefined);
}

export async function salvarConfigLembretes(c: ConfigLembretes): Promise<void> {
  if (bancoEmDemonstracao) {
    mem().config = c;
    return;
  }
  const { error } = await db()
    .from("configuracoes_loja")
    .upsert({ chave: "lembretes", valor: c, atualizado_em: new Date().toISOString() }, { onConflict: "chave" });
  if (error) throw error;
}

/* ---------- Registro dos lembretes ---------- */

export interface RegistroLembrete {
  id: number;
  tipo: TipoLembrete;
  email: string;
  nome: string | null;
  cursoId: string;
  cursoNome: string | null;
  etapa: number;
  diasParado: number;
  progressoPct: number | null;
  /** Data de referência: última aula (parado), matrícula (nunca começou)  */
  ultimaAtividade: string;
  status: "enviado" | "erro";
  detalhe: string | null;
  enviadoEm: string;
}

const daLinha = (r: Record<string, unknown>): RegistroLembrete => ({
  id: Number(r.id), tipo: ((r.tipo as TipoLembrete) ?? "parado"), email: String(r.email), nome: (r.nome as string) ?? null, cursoId: String(r.curso_id),
  cursoNome: (r.curso_nome as string) ?? null, etapa: Number(r.etapa), diasParado: Number(r.dias_parado),
  progressoPct: r.progresso_pct == null ? null : Number(r.progresso_pct), ultimaAtividade: String(r.ultima_atividade),
  status: r.status as "enviado" | "erro", detalhe: (r.detalhe as string) ?? null, enviadoEm: String(r.enviado_em),
});

/** Lembretes dos últimos `dias` dias (mais recentes primeiro). `tabelaFaltando` = o SQL ainda não foi rodado. */
export async function listarLembretes(dias = 120, limite = 100_000): Promise<{ lista: RegistroLembrete[]; tabelaFaltando: boolean }> {
  const desde = new Date(Date.now() - dias * DIA).toISOString();
  if (bancoEmDemonstracao) {
    return { lista: mem().registros.filter((r) => r.enviadoEm >= desde).sort((a, b) => b.enviadoEm.localeCompare(a.enviadoEm)).slice(0, limite), tabelaFaltando: false };
  }
  try {
    const consulta = (contar = false) => db().from("lembretes_estudo").select("*", contar ? { count: "exact" } : undefined)
      .gte("enviado_em", desde).order("enviado_em", { ascending: false }).order("id");
    let linhas: Record<string, unknown>[];
    if (limite <= 1000) {
      const { data, error } = await consulta().limit(limite);
      if (error) throw error;
      linhas = data ?? [];
    } else {
      // Várias páginas de 1000 ao mesmo tempo (antes era uma depois da outra).
      linhas = await lerEmPaginas<Record<string, unknown>>((de, ate, contar) => consulta(contar).range(de, ate), limite);
    }
    return { lista: linhas.map(daLinha), tabelaFaltando: false };
  } catch {
    return { lista: [], tabelaFaltando: true };
  }
}

/** Grava vários registros de uma vez (500 por chamada, com nova tentativa). Devolve quantos não deu para gravar. */
async function registrarVarios(lista: Omit<RegistroLembrete, "id">[]): Promise<number> {
  if (bancoEmDemonstracao) {
    for (const r of lista) mem().registros.push({ ...r, id: mem().seq++ });
    return 0;
  }
  // Sem a coluna "tipo" (SQL lembretes-novos-alunos.sql não rodado), só há lembretes de parados: vai sem ela.
  const comTipo = lista.some((r) => r.tipo !== "parado");
  let falhou = 0;
  for (let i = 0; i < lista.length; i += 500) {
    const parte = lista.slice(i, i + 500);
    const erro = await inserirComNovaTentativa("lembretes_estudo", parte.map((r) => ({
      ...(comTipo ? { tipo: r.tipo } : {}),
      email: r.email, nome: r.nome, curso_id: r.cursoId, curso_nome: r.cursoNome, etapa: r.etapa, dias_parado: r.diasParado,
      progresso_pct: r.progressoPct, ultima_atividade: r.ultimaAtividade, status: r.status, detalhe: r.detalhe?.slice(0, 500) ?? null,
      enviado_em: r.enviadoEm,
    })));
    if (erro) {
      console.error("[lembretes] gravar histórico:", erro);
      falhou += parte.length;
    }
  }
  return falhou;
}

/** true quando falta rodar o SQL que cria a coluna "tipo" (lembretes para quem nunca começou). */
export async function faltaSqlTipos(): Promise<boolean> {
  if (bancoEmDemonstracao) return false;
  const { error } = await db().from("lembretes_estudo").select("tipo").limit(1);
  return Boolean(error);
}

/* ---------- Descadastro (LGPD) ---------- */

export async function descadastrados(): Promise<Set<string>> {
  if (bancoEmDemonstracao) return new Set(mem().descadastro);
  const linhas = await lerTudo((de, ate) => db().from("lembretes_descadastro").select("email").order("email").range(de, ate)).catch((e) => {
    throw new Error(`Tabela de lembretes não encontrada (rode o SQL lembretes-estudo.sql no Supabase): ${e.message}`);
  });
  return new Set(linhas.map((r) => String(r.email)));
}

export async function definirDescadastro(email: string, sair: boolean): Promise<void> {
  const e = norm(email);
  if (bancoEmDemonstracao) {
    if (sair) mem().descadastro.add(e);
    else mem().descadastro.delete(e);
    return;
  }
  const t = db().from("lembretes_descadastro");
  const { error } = sair ? await t.upsert({ email: e }, { onConflict: "email", ignoreDuplicates: true }) : await t.delete().eq("email", e);
  if (error) throw error;
}

/** Assinatura do link de descadastro: só quem recebeu o e-mail consegue sair da lista daquele endereço. */
function assinatura(email: string): string {
  const segredo = process.env.LEMBRETES_SEGREDO || process.env.SUPABASE_SERVICE_ROLE_KEY || "tecpro-demo";
  return createHmac("sha256", segredo).update(`lembretes:${norm(email)}`).digest("base64url").slice(0, 32);
}

export function assinaturaValida(email: string, t: string): boolean {
  const a = Buffer.from(assinatura(email));
  const b = Buffer.from(String(t));
  return a.length === b.length && timingSafeEqual(a, b);
}

export const linkDescadastro = (email: string, base = SITE_OFICIAL) =>
  `${base}/lembretes/sair?e=${encodeURIComponent(norm(email))}&t=${assinatura(email)}`;

export const linkContinuar = (slug: string, base = SITE_OFICIAL) => `${base}/continuar/${encodeURIComponent(slug)}`;
/** Link que leva direto para a 1ª aula pendente (para quem ainda não começou). */
export const linkComecar = (slug: string, base = SITE_OFICIAL) => `${linkContinuar(slug, base)}?para=aula`;

/** Dados do curso usados nos e-mails de quem nunca começou (títulos das aulas vêm do arquivo do site, sem chamar a API). */
function dadosDoCurso(cursoId: string, horas: number, gratuito: boolean) {
  return { aulas: titulosLocais(cursoId).map((t) => t.trim()), horas, gratuito };
}

/* ---------- Quem está parado ---------- */

export interface AlunoParado {
  email: string;
  nome: string | null;
  telefone: string | null;
  cursoId: string;
  cursoNome: string;
  cursoSlug: string;
  feitas: number;
  total: number;
  pct: number;
  ultimaAtividade: string;
  diasParado: number;
  /** Título da próxima aula (a primeira que falta) */
  proximaAula: string | null;
}

/**
 * Cursos começados e não concluídos, com os dias sem estudar (do mais recente para o mais antigo).
 * Lê a tabela de progresso inteira em páginas de 1000 linhas.
 */
type Progresso = Map<string, { aulas: Set<string>; ultima: string }>;

/** Progresso de todos os alunos: "email|curso" -> aulas concluídas e data da última atividade. */
async function lerProgresso(): Promise<Progresso> {
  const porPar: Progresso = new Map();
  const somar = (email: string, cursoId: string, aulaId: string, quando: string) => {
    const k = `${norm(email)}|${cursoId}`;
    const p = porPar.get(k) ?? { aulas: new Set<string>(), ultima: quando };
    if (!aulaId.includes("#")) p.aulas.add(aulaId);
    if (quando > p.ultima) p.ultima = quando;
    porPar.set(k, p);
  };

  if (bancoEmDemonstracao) {
    // Demonstração: o aluno de teste parou há 8 dias no curso de Excel.
    const g = globalThis as unknown as { __bancoDemo?: { progresso: Map<string, Set<string>> } };
    const oito = new Date(Date.now() - 8 * DIA).toISOString();
    for (const [k, s] of g.__bancoDemo?.progresso ?? []) {
      const [email, curso] = k.split("|");
      for (const a of s) somar(email, curso, a, oito);
    }
    return porPar;
  }
  // Resumo pronto do banco (uma chamada só), guardado por 60 s.
  return progressoPorAlunoCurso();
}

/**
 * `rapido` (painel): conta as aulas sem esperar a Escola Avançada e não descobre a próxima aula.
 * O envio dos e-mails usa o modo completo (precisa do nome da próxima aula).
 */
export async function cursosParados(minimoDias = 1, progresso?: Progresso, rapido = false): Promise<AlunoParado[]> {
  const porPar = progresso ?? (await lerProgresso());

  const [alunos, cursos, removidos, telefones] = await Promise.all([
    todosAlunos(), getCursos(), todosCursosRemovidos(), telefonesDosAlunos(),
  ]);
  const aluno = new Map(alunos.map((a) => [norm(a.email), a]));

  const candidatos = Array.from(porPar.entries()).flatMap(([k, p]) => {
    const [email, cursoId] = k.split("|");
    const dias = diasDesde(p.ultima) ?? 0;
    if (dias < minimoDias || !aluno.has(email) || removidos.has(k)) return [];
    const curso = cursos.find((c) => c.id === cursoId);
    return curso ? [{ email, cursoId, curso, p, dias }] : [];
  });

  // Total de aulas de cada curso (poucos cursos por vez).
  const totais = new Map<string, { id: string; titulo: string }[]>();
  const ids = Array.from(new Set(candidatos.map((c) => c.cursoId)));
  if (rapido) {
    const qtd = new Map(await Promise.all(ids.map(async (id) => [id, await quantasAulas(id)] as const)));
    const out: AlunoParado[] = [];
    for (const c of candidatos) {
      const total = qtd.get(c.cursoId) ?? 0;
      const feitas = Math.min(c.p.aulas.size, total);
      if (!total || feitas >= total) continue; // curso sumiu ou concluído
      const a = aluno.get(c.email)!;
      out.push({
        email: c.email, nome: a.nome, telefone: telefones.get(c.email) ?? null,
        cursoId: c.cursoId, cursoNome: c.curso.nome, cursoSlug: c.curso.slug,
        feitas, total, pct: Math.round((feitas / total) * 100),
        ultimaAtividade: c.p.ultima, diasParado: c.dias, proximaAula: null,
      });
    }
    return out.sort((x, y) => x.diasParado - y.diasParado);
  }
  for (let i = 0; i < ids.length; i += 8) {
    await Promise.all(ids.slice(i, i + 8).map(async (id) => {
      const mods = await getModulos(id).catch(() => []);
      totais.set(id, mods.flatMap((m) => m.aulas.map((a) => ({ id: a.id, titulo: a.titulo }))));
    }));
  }

  const out: AlunoParado[] = [];
  for (const c of candidatos) {
    const aulas = totais.get(c.cursoId) ?? [];
    if (!aulas.length) continue;
    const feitas = aulas.filter((a) => c.p.aulas.has(a.id)).length;
    if (feitas >= aulas.length) continue; // curso concluído
    const a = aluno.get(c.email)!;
    out.push({
      email: c.email, nome: a.nome, telefone: telefones.get(c.email) ?? null,
      cursoId: c.cursoId, cursoNome: c.curso.nome, cursoSlug: c.curso.slug,
      feitas, total: aulas.length, pct: Math.round((feitas / aulas.length) * 100),
      ultimaAtividade: c.p.ultima, diasParado: c.dias,
      proximaAula: aulas.find((a) => !c.p.aulas.has(a.id))?.titulo?.trim() || null,
    });
  }
  return out.sort((x, y) => x.diasParado - y.diasParado);
}

async function todosAlunos(): Promise<{ email: string; nome: string | null }[]> {
  if (bancoEmDemonstracao) return listarAlunos();
  const linhas = await lerTudo((de, ate) => db().from("alunos").select("email, nome").order("email").range(de, ate));
  return linhas.map((r) => ({ email: String(r.email), nome: (r.nome as string) ?? null }));
}

export async function todosCursosRemovidos(): Promise<Set<string>> {
  if (bancoEmDemonstracao) {
    const g = globalThis as unknown as { __painelDemo?: { removidos: Map<string, string> } };
    return new Set(g.__painelDemo?.removidos.keys() ?? []);
  }
  const linhas = await lerTudo((de, ate) => db().from("cursos_removidos").select("email, curso_id").order("email").order("curso_id").range(de, ate)).catch(() => []);
  return new Set(linhas.map((r) => `${norm(String(r.email))}|${r.curso_id}`));
}

/** Telefone do aluno: o da ficha; se não tiver, o que ele digitou no checkout. */
export async function telefonesDosAlunos(): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  if (bancoEmDemonstracao) return telefonesDemonstracao();
  const [carr, fichas] = await Promise.all([
    lerTudo((de, ate) => db().from("carrinhos").select("email, telefone, criado_em").not("telefone", "is", null).order("criado_em", { ascending: false }).order("email").range(de, ate)).catch(() => []),
    lerTudo((de, ate) => db().from("alunos").select("email, telefone").not("telefone", "is", null).order("email").range(de, ate)).catch(() => []),
  ]);
  for (const r of carr) if (r.telefone && !out.has(norm(String(r.email)))) out.set(norm(String(r.email)), String(r.telefone));
  for (const r of fichas) if (r.telefone) out.set(norm(String(r.email)), String(r.telefone));
  return out;
}

/* ---------- Quem se matriculou e nunca começou ---------- */

export interface PessoaSemAula {
  email: string;
  nome: string | null;
  telefone: string | null;
  cursoId: string;
  cursoNome: string;
  cursoSlug: string;
  gratuito: boolean;
  horas: number;
  /** Data da matrícula */
  desde: string;
  dias: number;
}

interface LinhaCarrinho { email: string; cursoId: string; nome: string | null; telefone: string | null; etapa: string; criadoEm: string; atualizadoEm: string }

async function carrinhosDeCurso(): Promise<LinhaCarrinho[]> {
  if (bancoEmDemonstracao) {
    const { lista } = await listarCarrinhos(50_000);
    return lista.filter((c) => c.tipo === "curso").map((c) => ({ ...c, email: norm(c.email) }));
  }
  const linhas = await lerTudo((de, ate) =>
    db().from("carrinhos").select("email, curso_id, nome, telefone, etapa, criado_em, atualizado_em").eq("tipo", "curso")
      .order("email").order("curso_id").range(de, ate)).catch(() => []);
  return linhas.map((r) => ({
    email: norm(String(r.email)), cursoId: String(r.curso_id), nome: (r.nome as string) ?? null, telefone: (r.telefone as string) ?? null,
    etapa: String(r.etapa), criadoEm: String(r.criado_em), atualizadoEm: String(r.atualizado_em),
  }));
}

/**
 * Matriculados pelo site (inscrição concluída) que não abriram nenhuma aula daquele curso.
 * O curso de cada pessoa vem da inscrição feita no site (alunos cadastrados só pelo painel ficam de fora).
 */
export async function semAula(minimoDias = 1, progresso?: Progresso): Promise<{ nunca: PessoaSemAula[] }> {
  const [porPar, carrinhos, alunos, cursos, removidos, telefones] = await Promise.all([
    progresso ?? lerProgresso(), carrinhosDeCurso(), todosAlunos(), getCursos(), todosCursosRemovidos(), telefonesDosAlunos(),
  ]);
  const aluno = new Map(alunos.map((a) => [norm(a.email), a]));
  const nunca: PessoaSemAula[] = [];
  for (const c of carrinhos) {
    const curso = cursos.find((x) => x.id === c.cursoId);
    if (!curso) continue;
    if (c.etapa !== "pago" && c.etapa !== "matriculado") continue;
    const desde = c.atualizadoEm;
    const dias = diasDesde(desde) ?? 0;
    if (dias < minimoDias) continue;
    const base = {
      email: c.email, telefone: telefones.get(c.email) ?? c.telefone, cursoId: c.cursoId, cursoNome: curso.nome, cursoSlug: curso.slug,
      gratuito: curso.gratuito, horas: curso.cargaHoraria, desde, dias,
    };
    const a = aluno.get(c.email);
    if (!a || porPar.has(`${c.email}|${c.cursoId}`) || removidos.has(`${c.email}|${c.cursoId}`)) continue;
    nunca.push({ ...base, nome: a.nome ?? c.nome });
  }
  const ordem = (x: PessoaSemAula, y: PessoaSemAula) => x.dias - y.dias;
  return { nunca: nunca.sort(ordem) };
}

/* ---------- Quem emitiu o certificado (Próximo curso) ---------- */

export interface PessoaCertificada {
  email: string;
  nome: string | null;
  /** Curso do certificado mais recente */
  cursoId: string;
  cursoNome: string;
  area: string;
  emitidoEm: string;
  dias: number;
  /** Cursos que a pessoa já tem (matrícula, progresso ou certificado): não são indicados */
  tem: Set<string>;
}

/**
 * Quem emitiu um certificado nos últimos `maxDias` dias (vale o mais recente de cada pessoa).
 * Fica de fora quem já voltou: estudou ou se matriculou em OUTRO curso depois de emitir.
 */
export async function quemEmitiuCertificado(maxDias: number, progresso?: Progresso): Promise<PessoaCertificada[]> {
  const desde = new Date(Date.now() - (maxDias + 1) * DIA).toISOString();
  const [porPar, certs, carrinhos, alunos, cursos] = await Promise.all([
    progresso ?? lerProgresso(), certificadosEmitidosDesde(desde), carrinhosDeCurso(), todosAlunos(), getCursos(),
  ]);
  const aluno = new Map(alunos.map((a) => [norm(a.email), a]));
  const ultimo = new Map<string, (typeof certs)[number]>();
  for (const c of certs) {
    const e = norm(c.email);
    const u = ultimo.get(e);
    if (!u || c.emitidoEm > u.emitidoEm) ultimo.set(e, c);
  }
  // Cursos de cada pessoa e a última vez que mexeu em cada um.
  const daPessoa = new Map<string, { cursoId: string; quando: string }[]>();
  const anotar = (email: string, cursoId: string, quando: string) => {
    if (!ultimo.has(email)) return;
    daPessoa.set(email, [...(daPessoa.get(email) ?? []), { cursoId, quando }]);
  };
  for (const [k, p] of porPar) {
    const [email, cursoId] = k.split("|");
    anotar(email, cursoId, p.ultima);
  }
  for (const c of carrinhos) if (c.etapa === "pago" || c.etapa === "matriculado") anotar(c.email, c.cursoId, c.atualizadoEm);
  for (const c of certs) anotar(norm(c.email), c.cursoId, c.emitidoEm);

  const out: PessoaCertificada[] = [];
  for (const [email, c] of ultimo) {
    const a = aluno.get(email);
    if (!a) continue; // aluno excluído
    const emitido = new Date(c.emitidoEm).getTime();
    const lista = daPessoa.get(email) ?? [];
    // Já voltou para a escola: os e-mails param.
    if (lista.some((x) => x.cursoId !== c.cursoId && new Date(x.quando).getTime() > emitido)) continue;
    const curso = cursos.find((x) => x.id === c.cursoId);
    out.push({
      email, nome: a.nome ?? c.nomeAluno, cursoId: c.cursoId, cursoNome: curso?.nome ?? c.cursoNome, area: curso?.area || "Administração e Negócios",
      emitidoEm: c.emitidoEm, dias: diasDesde(c.emitidoEm) ?? 0, tem: new Set([c.cursoId, ...lista.map((x) => x.cursoId)]),
    });
  }
  return out.sort((x, y) => x.dias - y.dias);
}

/**
 * Cursos indicados no e-mail `etapa` (3 por e-mail, cada e-mail com cursos diferentes): primeiro os da mesma área,
 * depois os mais procurados das outras áreas. Nunca indica curso escondido ou que a pessoa já tem.
 * Ordem: cursos em destaque, depois os grátis com mais matrículas nos últimos 14 dias.
 */
export function cursosIndicados(
  p: { cursoId: string; area: string; tem: Set<string> }, etapa: number, cursos: Curso[], procurados: string[], base = SITE_OFICIAL,
): CursoIndicado[] {
  const pos = new Map(procurados.map((id, i) => [id, i]));
  const nota = (c: Curso) => (c.destaque ? -1000 : 0) + (pos.get(c.id) ?? 500);
  const ordenar = (l: Curso[]) => [...l].sort((a, b) => nota(a) - nota(b) || a.nome.localeCompare(b.nome, "pt-BR"));
  const livres = cursos.filter((c) => c.visivel && c.id !== p.cursoId && !p.tem.has(c.id));
  const lista = [...ordenar(livres.filter((c) => c.area === p.area)), ...ordenar(livres.filter((c) => c.area !== p.area))];
  let fatia = lista.slice((etapa - 1) * CURSOS_POR_EMAIL, etapa * CURSOS_POR_EMAIL);
  if (fatia.length < CURSOS_POR_EMAIL) fatia = lista.slice(0, CURSOS_POR_EMAIL);
  return fatia.map((c) => ({
    nome: c.nome, link: `${base}/cursos/${encodeURIComponent(c.slug)}`, capaUrl: c.capaUrl, horas: c.cargaHoraria, gratuito: c.gratuito, resumo: fraseDoCurso(c), area: c.area,
  }));
}

const linkDaArea = (area: string, base = SITE_OFICIAL) => `${base}/cursos?categoria=${encodeURIComponent(area)}`;

/* ---------- Envio ---------- */

/** Qual lembrete (1, 2 ou 3) cabe para quem está há `dias` sem estudar. 0 = nenhum. */
export function etapaPara(dias: number, cfg: ConfigLembretes, tipo: TipoLembrete = "parado"): number {
  if (tipo === "proximo") {
    // Dias contados da emissão do certificado; cada e-mail só sai até 7 dias depois do dia dele.
    const d = cfg.proximoCurso.dias;
    let e = 0;
    d.forEach((x, i) => { if (dias >= x) e = i + 1; });
    return e && dias <= d[e - 1] + JANELA_PROXIMO ? e : 0;
  }
  const lista = tipo === "parado" ? cfg.dias : cfg.nuncaComecou.dias;
  let etapa = 0;
  lista.forEach((d, i) => { if (dias >= d) etapa = i + 1; });
  return dias > cfg.limiteDias ? 0 : etapa;
}

export interface ResultadoRodada {
  enviados: number;
  erros: number;
  pulados: string[];
  detalhes: string[];
}

export interface UltimaRodada extends ResultadoRodada {
  quando: string;
  origem: "automatico" | "painel";
  erroGeral: string | null;
}

export async function ultimaRodada(): Promise<UltimaRodada | null> {
  if (bancoEmDemonstracao) return mem().ultima ?? null;
  const { data } = await db().from("configuracoes_loja").select("valor").eq("chave", "lembretes_ultima_rodada").maybeSingle();
  return (data?.valor as UltimaRodada) ?? null;
}

/** Roda os lembretes do dia (Cron da Vercel, todo dia, e botão "Rodar agora" do painel) e guarda o resumo. */
export async function rodarLembretes(origem: UltimaRodada["origem"], base = SITE_OFICIAL): Promise<UltimaRodada> {
  let r: ResultadoRodada = { enviados: 0, erros: 0, pulados: [], detalhes: [] };
  let erroGeral: string | null = null;
  try {
    r = await rodada(base);
  } catch (e) {
    erroGeral = e instanceof Error ? e.message : String(e);
    console.error("[lembretes]", erroGeral);
  }
  const u: UltimaRodada = { ...r, detalhes: r.detalhes.slice(0, 20), quando: new Date().toISOString(), origem, erroGeral };
  if (bancoEmDemonstracao) mem().ultima = u;
  else {
    await db().from("configuracoes_loja")
      .upsert({ chave: "lembretes_ultima_rodada", valor: u, atualizado_em: u.quando }, { onConflict: "chave" })
      .then(({ error }) => error && console.error("[lembretes] ultima rodada", error.message));
  }
  return u;
}

/** Tipo do e-mail no histórico e nome usado nos links (utm_campaign) de cada grupo. */
export const TIPO_EMAIL = { parado: "lembrete", nunca: "nunca_comecou", proximo: "proximo_curso" } as const satisfies Record<TipoLembrete, string>;
export const CAMPANHA: Record<TipoLembrete, string> = { parado: "lembrete", nunca: "nunca-comecou", proximo: "proximo-curso" };

interface Envio {
  tipo: TipoLembrete;
  email: string;
  nome: string | null;
  cursoId: string;
  cursoNome: string;
  referencia: string;
  dias: number;
  pct: number | null;
  montar: (etapa: number) => { assunto: string; html: string; texto: string };
}

/** Quantos dias para trás a rodada confere se todo e-mail que saiu está no histórico. */
const DIAS_PARA_CONFERIR = 7;

/**
 * Compara os e-mails que saíram (`sairam`, anotados lote por lote) com o histórico dos lembretes (`enviados`).
 * `avisos` = os que saíram e não estão no histórico. `faltando` = os registros deles, com o número do e-mail
 * calculado pelo dia em que saiu; só para quem não voltou a estudar depois (para os outros a sequência recomeça).
 */
function envioSemRegistro(
  sairam: Awaited<ReturnType<typeof lembretesQueSairam>>, enviados: RegistroLembrete[], fila: Envio[], cfg: ConfigLembretes,
) {
  const chave = (tipoEmail: string, email: string, curso: string | null) => `${tipoEmail}|${email.trim().toLowerCase()}|${curso ?? ""}`;
  const gravados = new Map<string, number[]>();
  for (const h of enviados) {
    const k = chave(TIPO_EMAIL[h.tipo], h.email, h.cursoNome);
    gravados.set(k, [...(gravados.get(k) ?? []), new Date(h.enviadoEm).getTime()]);
  }
  // O histórico é gravado no fim da rodada: poucos minutos depois do envio.
  const avisos = sairam.filter((x) => !gravados.get(chave(x.tipo, x.email, x.cursoNome))?.some((t) => Math.abs(t - new Date(x.quando).getTime()) < 3_600_000));
  const naFila = new Map(fila.map((p) => [chave(TIPO_EMAIL[p.tipo], p.email, p.cursoNome), p]));
  const faltando: Omit<RegistroLembrete, "id">[] = [];
  for (const x of avisos) {
    const p = naFila.get(chave(x.tipo, x.email, x.cursoNome));
    if (!p || new Date(p.referencia).getTime() >= new Date(x.quando).getTime()) continue;
    const dias = diasDesde(p.referencia, x.quando) ?? 0;
    const etapa = etapaPara(dias, cfg, p.tipo);
    if (!etapa) continue;
    faltando.push({
      tipo: p.tipo, email: p.email, nome: p.nome, cursoId: p.cursoId, cursoNome: p.cursoNome, etapa, diasParado: dias,
      progressoPct: p.pct, ultimaAtividade: p.referencia, status: "enviado", detalhe: null, enviadoEm: x.quando,
    });
  }
  return { faltando, avisos };
}

async function rodada(base: string): Promise<ResultadoRodada> {
  const cfg = await obterConfigLembretes();
  const r: ResultadoRodada = { enviados: 0, erros: 0, pulados: [], detalhes: [] };
  const extras = cfg.nuncaComecou.ligado;
  const proximo = cfg.proximoCurso.ligado;
  if (!cfg.ligado && !extras && !proximo) {
    r.pulados.push("Lembretes desligados no painel.");
    return r;
  }
  if (!emailConfigurado) {
    r.pulados.push("RESEND_API_KEY não está na Vercel: nenhum e-mail pode ser enviado.");
    return r;
  }
  const progresso = await lerProgresso();
  const maxProximo = cfg.proximoCurso.dias[QTD_PROXIMO - 1] + JANELA_PROXIMO;
  const [parados, sem, certificados, cursos, procurados, sairam, { lista: historico, tabelaFaltando }, faltaTipo] = await Promise.all([
    cfg.ligado ? cursosParados(Math.min(...cfg.dias), progresso) : Promise.resolve([]),
    extras ? semAula(1, progresso) : Promise.resolve({ nunca: [] }),
    proximo ? quemEmitiuCertificado(maxProximo, progresso) : Promise.resolve([]),
    proximo ? getCursos() : Promise.resolve([] as Curso[]),
    proximo ? idsCursosMaisProcurados().catch(() => [] as string[]) : Promise.resolve([] as string[]),
    descadastrados(), listarLembretes(Math.max(cfg.limiteDias, maxProximo) + 30), extras || proximo ? faltaSqlTipos() : Promise.resolve(false),
  ]);
  if (tabelaFaltando) throw new Error("Tabela de lembretes não encontrada: rode o SQL lembretes-estudo.sql no Supabase.");

  const sair = (email: string) => linkDescadastro(email, base);
  // Ordem de prioridade: quem parou no meio do curso, depois quem nunca começou.
  const fila: Envio[] = [
    ...parados.map((p): Envio => ({
      tipo: "parado", email: p.email, nome: p.nome, cursoId: p.cursoId, cursoNome: p.cursoNome, referencia: p.ultimaAtividade, dias: p.diasParado, pct: p.pct,
      montar: (etapa) => emailLembrete({
        nome: p.nome ?? "", curso: p.cursoNome, pct: p.pct, feitas: p.feitas, total: p.total, dias: p.diasParado, etapa,
        proximaAula: p.proximaAula, linkContinuar: linkComecar(p.cursoSlug, base), linkSair: sair(p.email),
      }),
    })),
  ];
  if ((extras || proximo) && faltaTipo) {
    r.pulados.push("Lembretes para quem nunca começou e Próximo curso: falta rodar o SQL lembretes-novos-alunos.sql no Supabase.");
  } else {
    if (proximo) {
      fila.push(...certificados.map((p): Envio => ({
        tipo: "proximo", email: p.email, nome: p.nome, cursoId: p.cursoId, cursoNome: p.cursoNome, referencia: p.emitidoEm, dias: p.dias, pct: 100,
        montar: (etapa) => emailProximoCurso({
          nome: p.nome ?? "", cursoFeito: p.cursoNome, area: p.area, etapa, cursos: cursosIndicados(p, etapa, cursos, procurados, base),
          linkArea: linkDaArea(p.area, base), linkSair: sair(p.email),
        }),
      })));
    }
    if (cfg.nuncaComecou.ligado) {
      fila.push(...sem.nunca.map((p): Envio => ({
        tipo: "nunca", email: p.email, nome: p.nome, cursoId: p.cursoId, cursoNome: p.cursoNome, referencia: p.desde, dias: p.dias, pct: 0,
        montar: (etapa) => emailNuncaComecou({
          nome: p.nome ?? "", curso: p.cursoNome, etapa, link: linkComecar(p.cursoSlug, base), linkCatalogo: `${base}/cursos?tipo=gratuitos`, linkSair: sair(p.email),
          ...dadosDoCurso(p.cursoId, p.horas, p.gratuito),
        }),
      })));
    }
  }

  // Quem não abriu nenhum dos primeiros e-mails de "nunca começou" pula os do meio e recebe só o último.
  const aberturas = extras ? await aberturasNuncaComecou(Math.max(cfg.limiteDias, 30) + 30) : null;

  // Endereço que devolveu e-mail nos últimos 30 dias (caixa cheia, não existe...) descansa: insistir faz o
  // Gmail e o Resend desconfiarem do domínio (o Resend considera risco acima de 4% de devoluções).
  const voltaram = await emailsQueVoltaram().catch((e) => {
    console.error("[lembretes] e-mails que voltaram:", e instanceof Error ? e.message : e);
    return new Set<string>();
  });

  const enviados = historico.filter((h) => h.status === "enviado");
  // Se a rodada anterior mandou e não conseguiu gravar o histórico, completa agora (senão o mesmo e-mail sairia de novo).
  // Se esta leitura falhar, a rodada para: melhor atrasar do que repetir e-mail.
  const { faltando, avisos } = envioSemRegistro(await lembretesQueSairam(DIAS_PARA_CONFERIR), enviados, fila, cfg);
  enviados.push(...faltando.map((f) => ({ ...f, id: 0 })));
  if (faltando.length) await registrarVarios(faltando);
  const chaveEnvio = (tipo: string, email: string, curso: string, etapa: number, ref: string) => `${tipo}|${email}|${curso}|${etapa}|${new Date(ref).getTime()}`;
  const jaFoi = new Set(enviados.map((h) => chaveEnvio(h.tipo, h.email, h.cursoId, h.etapa, h.ultimaAtividade)));
  const ultimoPorAluno = new Map<string, number>();
  for (const h of enviados) ultimoPorAluno.set(h.email, Math.max(ultimoPorAluno.get(h.email) ?? 0, new Date(h.enviadoEm).getTime()));
  for (const a of avisos) ultimoPorAluno.set(a.email, Math.max(ultimoPorAluno.get(a.email) ?? 0, new Date(a.quando).getTime()));
  const ultimoParadoDoCurso = new Map<string, number>();
  for (const h of enviados) {
    if (h.tipo !== "parado") continue;
    const k = `${h.email}|${h.cursoId}`;
    ultimoParadoDoCurso.set(k, Math.max(ultimoParadoDoCurso.get(k) ?? 0, new Date(h.enviadoEm).getTime()));
  }

  // Quem pode receber hoje, e qual e-mail da sequência.
  const pode = (p: Envio): number => {
    if (sairam.has(p.email) || (p.email === EMAIL_DEMO && !bancoEmDemonstracao)) return 0;
    if (voltaram.has(p.email.trim().toLowerCase())) return 0;
    const etapa = etapaPara(p.dias, cfg, p.tipo);
    if (!etapa) return 0;
    if (jaFoi.has(chaveEnvio(p.tipo, p.email, p.cursoId, etapa, p.referencia))) return 0;
    // Quem volta a estudar e para de novo recomeça a sequência, mas o 1º e-mail não se repete em menos de 7 dias.
    if (p.tipo === "parado" && etapa === 1 && Date.now() - (ultimoParadoDoCurso.get(`${p.email}|${p.cursoId}`) ?? 0) < DIAS_SEM_REPETIR_PRIMEIRO * DIA) return 0;
    if (p.tipo === "nunca" && etapa > NUNCA_SEM_ABRIR_APOS && etapa < QTD_NUNCA && aberturas?.rastreioAtivo) {
      const a = aberturas.porPessoa.get(`${p.email}|${p.cursoNome}`);
      if (a && a.enviados >= NUNCA_SEM_ABRIR_APOS && !a.abertos) return 0;
    }
    if (Date.now() - (ultimoPorAluno.get(p.email) ?? 0) < 2 * DIA - 3_600_000) return 0;
    return etapa;
  };

  // Ordem justa: primeiro quem já está no meio da sequência (2º e-mail em diante, dos dois grupos),
  // depois os 1ºs e-mails alternando "parou no meio" e "nunca começou". Antes, os 1ºs e-mails de quem
  // parou ontem (centenas por dia) ocupavam a rodada toda e os outros nunca saíam.
  const comEtapa = fila.map((p) => ({ p, etapa: pode(p) })).filter((x) => x.etapa > 0);
  const seguintes = comEtapa.filter((x) => x.etapa > 1);
  const primeirosParado = comEtapa.filter((x) => x.etapa === 1 && x.p.tipo === "parado");
  const primeirosNunca = comEtapa.filter((x) => x.etapa === 1 && x.p.tipo === "nunca");
  const ordem = [...seguintes];
  for (let i = 0; i < Math.max(primeirosParado.length, primeirosNunca.length); i++) {
    if (primeirosNunca[i]) ordem.push(primeirosNunca[i]);
    if (primeirosParado[i]) ordem.push(primeirosParado[i]);
  }
  ordem.push(...comEtapa.filter((x) => x.etapa === 1 && x.p.tipo === "proximo"));

  // Um e-mail por pessoa por rodada, sem limite por dia (pedido do dono em 2026-12-09: todos que precisam recebem).
  const vistos = new Set<string>();
  const escolhidos: { p: Envio; etapa: number }[] = [];
  for (const x of ordem) {
    if (vistos.has(x.p.email)) continue;
    vistos.add(x.p.email);
    escolhidos.push(x);
  }

  // Envio em lotes de até 100 (o Resend aceita 2 chamadas por segundo; um por um, a rodada só dava conta de ~300).
  const prazo = Date.now() + TEMPO_MAXIMO_ENVIO;
  const montados = escolhidos.map(({ p, etapa }) => ({
    para: p.email, ...p.montar(etapa), cabecalhos: { "List-Unsubscribe": `<${sair(p.email)}>` },
    tipo: TIPO_EMAIL[p.tipo], curso: p.cursoNome, campanha: `${CAMPANHA[p.tipo]}-${etapa}`,
  }));
  const resultados = await enviarEmailsEmLote(montados, prazo);
  let faltou = 0;
  const registros: Omit<RegistroLembrete, "id">[] = [];
  const enviadoEm = new Date().toISOString();
  for (let i = 0; i < escolhidos.length; i++) {
    const res = resultados[i];
    if (!res) { faltou++; continue; }
    const { p, etapa } = escolhidos[i];
    const erro = "erro" in res ? res.erro : null;
    if (erro) { r.erros++; r.detalhes.push(`${p.email}: ${erro}`); } else r.enviados++;
    registros.push({
      tipo: p.tipo, email: p.email, nome: p.nome, cursoId: p.cursoId, cursoNome: p.cursoNome, etapa, diasParado: p.dias,
      progressoPct: p.pct, ultimaAtividade: p.referencia, status: erro ? "erro" : "enviado", detalhe: erro, enviadoEm,
    });
  }
  const semGravar = await registrarVarios(registros);
  if (semGravar) r.pulados.push(`${semGravar} e-mails saíram, mas não entraram no Histórico. A próxima rodada completa sozinha, sem repetir o e-mail.`);
  if (faltou) r.pulados.push(`Tempo da rodada esgotado depois de ${r.enviados + r.erros} e-mails; ${faltou} ficam para amanhã.`);
  return r;
}

/** E-mail com dados de exemplo (prévia e teste do painel). */
export async function emailDeExemplo(tipo: TipoLembrete, etapa: number, cfg: ConfigLembretes, nome: string, emailSair: string) {
  const linkSair = linkDescadastro(emailSair);
  if (tipo === "proximo") {
    // Exemplo: quem emitiu o certificado de Administração recebe cursos de verdade da mesma área.
    const [cursos, procurados] = await Promise.all([getCursos().catch(() => [] as Curso[]), idsCursosMaisProcurados().catch(() => [] as string[])]);
    const feito = cursos.find((c) => c.id === ID_CURSO_EXEMPLO);
    const p = { cursoId: ID_CURSO_EXEMPLO, area: feito?.area || "Administração e Negócios", tem: new Set([ID_CURSO_EXEMPLO]) };
    return emailProximoCurso({
      nome, cursoFeito: feito?.nome ?? "Administração", area: p.area, etapa, cursos: cursosIndicados(p, etapa, cursos, procurados),
      linkArea: linkDaArea(p.area), linkSair,
    });
  }
  if (tipo === "nunca") {
    // Exemplo com um curso de verdade do site (títulos das aulas reais).
    return emailNuncaComecou({
      nome, curso: "Administração", etapa, link: linkComecar("administracao"), linkCatalogo: `${SITE_OFICIAL}/cursos?tipo=gratuitos`, linkSair,
      aulas: titulosLocais(ID_CURSO_EXEMPLO).length ? titulosLocais(ID_CURSO_EXEMPLO) : ["O que é e para que serve", "Papéis administrativos", "Eficiência e eficácia"],
      horas: 40, gratuito: true,
    });
  }
  // Exemplo com um curso de verdade do site (título real da próxima aula).
  const aulas = titulosLocais(ID_CURSO_EXEMPLO).map((t) => t.trim());
  const total = aulas.length || 20, feitas = Math.min(Math.round(total * 0.35) + etapa - 1, total - 1);
  return emailLembrete({
    nome, curso: "Administração", pct: Math.round((feitas / total) * 100), feitas, total, dias: cfg.dias[etapa - 1] ?? etapa, etapa,
    proximaAula: aulas[feitas] || "Eficiência e eficácia", linkContinuar: linkComecar("administracao"), linkSair,
  });
}

/** As listas do painel, lendo o progresso uma vez só. `certificados` = quem está na sequência "Próximo curso". */
export async function listasDoPainel(cfg: ConfigLembretes) {
  const progresso = await lerProgresso();
  const [parados, sem, certificados] = await Promise.all([
    cursosParados(Math.min(...cfg.dias), progresso, true), semAula(1, progresso),
    quemEmitiuCertificado(cfg.proximoCurso.dias[QTD_PROXIMO - 1] + JANELA_PROXIMO, progresso).catch(() => [] as PessoaCertificada[]),
  ]);
  return { parados, ...sem, certificados };
}
