import "server-only";
import { bancoEmDemonstracao, db, lerEmPaginas } from "./dados";
import {
  listarEmailsCertificado, numeroDoEmail, SEQUENCIA_CERTIFICADO, situacaoReal,
  type RegistroEmailCertificado, type TipoEmailCertificado, type TipoSequencia,
} from "./lembrete-certificado";

/**
 * Mensagens > E-mails do certificado: os números da sequência de 8 e-mails num período
 * (pedido do dono em 2026-12-15: tela mais clara sobre o que aconteceu e os resultados).
 *
 * - Enviado: e-mail que já saiu (agendado com horário vencido conta como enviado).
 * - Abriu / clicou: avisos do Resend (webhook) anotados em emails_enviados, ligados pelo id do Resend.
 * - Comprou depois deste e-mail: a pessoa pagou o certificado daquele curso (ou usou crédito) depois do e-mail.
 *   Se recebeu vários, o crédito vai só para o último que chegou antes da compra (cada compra conta 1 vez).
 * - Cancelado: o e-mail estava agendado, mas a pessoa comprou antes do horário (não precisou sair).
 * Tudo é lido de uma vez, sem o corte de 1000 linhas.
 */

const DIA = 86_400_000;
const norm = (e: string) => e.trim().toLowerCase();
/** Curso arquivado pelo prazo vira "<id>~saiu-AAAA-MM-DD": a compra é do id original. */
const cursoReal = (id: string) => id.split("~")[0];
const par = (email: string, curso: string) => `${norm(email)}|${cursoReal(curso)}`;
const quando = (r: RegistroEmailCertificado) => new Date(r.agendadoPara ?? r.criadoEm).getTime();

/** Situação mostrada no painel (mais clara que a do banco). */
export type SituacaoEmail = "vai_sair" | "enviado" | "comprou_antes" | "nao_mandado" | "erro" | "preparando";
export function situacaoDoEmail(r: RegistroEmailCertificado): SituacaoEmail {
  const s = situacaoReal(r);
  if (s === "agendado") return "vai_sair";
  if (s === "enviado") return "enviado";
  if (s === "erro") return "erro";
  if (s === "reservado") return "preparando";
  // Cancelado com observação = nunca foi mandado (1º e-mail desligado, pessoa saiu da lista...).
  return r.detalhe ? "nao_mandado" : "comprou_antes";
}

export interface LinhaEtapa {
  n: number;
  tipo: TipoSequencia;
  enviados: number;
  abertos: number;
  clicados: number;
  compraram: number;
  comprouAntes: number;
  erros: number;
}

export interface Comprador {
  email: string;
  nome: string | null;
  curso: string;
  n: number;
  emailEm: string;
  pagoEm: string;
}

export interface ResultadoCertificado {
  /** Chegou algum aviso de abertura no período (rastreio do Resend ligado). */
  rastreioAtivo: boolean;
  /** Conclusões sem certificado que entraram na sequência no período, e quantas já compraram. */
  concluiram: number;
  concluiramCompraram: number;
  enviados: number;
  pessoas: number;
  abertos: number;
  clicados: number;
  compraram: number;
  comprouAntes: number;
  erros: number;
  porEmail: LinhaEtapa[];
  compradores: Comprador[];
  pdfEnviados: number;
}

export async function resultadoCertificado(inicioIso: string, fimIso: string): Promise<ResultadoCertificado> {
  const inicio = new Date(inicioIso).getTime();
  const fim = new Date(fimIso).getTime();
  // E-mails do 2º ao 8º saem até ~1 dia depois de criados: lê um pouco antes do período.
  const desde = new Date(inicio - 2 * DIA).toISOString();

  let linhas: RegistroEmailCertificado[];
  let pagos: Map<string, string>;
  let abertura: Map<string, { aberto: boolean; clicado: boolean }>;
  if (bancoEmDemonstracao) {
    linhas = (await listarEmailsCertificado(100_000)).lista.filter((r) => r.criadoEm >= desde);
    const d = demoExtras(linhas);
    pagos = d.pagos;
    abertura = d.abertura;
  } else {
    const [l, p, a] = await Promise.all([
      lerEmPaginas<Record<string, unknown>>((de, ate, contar) =>
        db().from("lembretes_certificado")
          .select("id, tipo, email, nome, curso_id, curso_nome, resend_id, agendado_para, status, detalhe, criado_em", contar ? { count: "exact" } : undefined)
          .gte("criado_em", desde).order("id").range(de, ate)),
      lerEmPaginas<{ email: string; curso_id: string; pago_em: string }>((de, ate, contar) =>
        db().from("certificados_pagos").select("email, curso_id, pago_em", contar ? { count: "exact" } : undefined)
          .gte("pago_em", desde).order("pago_em").range(de, ate)),
      lerEmPaginas<{ resend_id: string; aberto_em: string | null; clicado_em: string | null }>((de, ate, contar) =>
        db().from("emails_enviados").select("resend_id, aberto_em, clicado_em", contar ? { count: "exact" } : undefined)
          .like("tipo", "cert_%").not("resend_id", "is", null).gte("criado_em", desde).order("id").range(de, ate))
        .catch(() => []),
    ]);
    linhas = l.map((r) => ({
      id: Number(r.id), tipo: r.tipo as TipoEmailCertificado, email: norm(String(r.email)), nome: (r.nome as string) ?? null,
      cursoId: String(r.curso_id), cursoNome: (r.curso_nome as string) ?? null, resendId: (r.resend_id as string) ?? null,
      agendadoPara: (r.agendado_para as string) ?? null, status: r.status as RegistroEmailCertificado["status"],
      detalhe: (r.detalhe as string) ?? null, criadoEm: String(r.criado_em),
    }));
    pagos = new Map(p.map((x) => [par(x.email, x.curso_id), x.pago_em]));
    abertura = new Map(a.map((x) => [x.resend_id, { aberto: Boolean(x.aberto_em || x.clicado_em), clicado: Boolean(x.clicado_em) }]));
  }
  return calcular(linhas, pagos, abertura, inicio, fim);
}

function calcular(
  linhas: RegistroEmailCertificado[], pagos: Map<string, string>, abertura: Map<string, { aberto: boolean; clicado: boolean }>,
  inicio: number, fim: number,
): ResultadoCertificado {
  const seq = linhas.filter((r) => r.tipo !== "entrega");
  const enviados = seq.filter((r) => situacaoDoEmail(r) === "enviado");

  // Crédito da compra: o último e-mail enviado antes de pagar (por pessoa e curso).
  const porPar = new Map<string, RegistroEmailCertificado[]>();
  for (const r of enviados) {
    const k = par(r.email, r.cursoId);
    porPar.set(k, [...(porPar.get(k) ?? []), r]);
  }
  const creditado = new Map<number, string>();
  for (const [k, lista] of porPar) {
    const pago = pagos.get(k);
    if (!pago) continue;
    const antes = lista.filter((r) => quando(r) < new Date(pago).getTime()).sort((a, b) => quando(a) - quando(b));
    if (antes.length) creditado.set(antes[antes.length - 1].id, pago);
  }

  const noPeriodo = (r: RegistroEmailCertificado) => quando(r) >= inicio && quando(r) < fim;
  const env = enviados.filter(noPeriodo);
  const abriu = (r: RegistroEmailCertificado) => Boolean(r.resendId && abertura.get(r.resendId)?.aberto);
  const clicou = (r: RegistroEmailCertificado) => Boolean(r.resendId && abertura.get(r.resendId)?.clicado);
  const cancelados = seq.filter((r) => situacaoDoEmail(r) === "comprou_antes" && noPeriodo(r));
  const erros = seq.filter((r) => situacaoDoEmail(r) === "erro" && noPeriodo(r));

  const porEmail: LinhaEtapa[] = SEQUENCIA_CERTIFICADO.map((tipo) => {
    const e = env.filter((r) => r.tipo === tipo);
    return {
      n: numeroDoEmail(tipo), tipo, enviados: e.length, abertos: e.filter(abriu).length, clicados: e.filter(clicou).length,
      compraram: e.filter((r) => creditado.has(r.id)).length,
      comprouAntes: cancelados.filter((r) => r.tipo === tipo).length,
      erros: erros.filter((r) => r.tipo === tipo).length,
    };
  });

  const compradores: Comprador[] = env.filter((r) => creditado.has(r.id)).map((r) => ({
    email: r.email, nome: r.nome, curso: r.cursoNome ?? cursoReal(r.cursoId), n: numeroDoEmail(r.tipo as TipoSequencia),
    emailEm: new Date(quando(r)).toISOString(), pagoEm: creditado.get(r.id)!,
  })).sort((a, b) => b.pagoEm.localeCompare(a.pagoEm));

  // Conclusões do período (linha do 1º e-mail, criada quando a pessoa termina o curso e não emite).
  const conclusoes = seq.filter((r) => r.tipo === "comprar" && new Date(r.criadoEm).getTime() >= inicio && new Date(r.criadoEm).getTime() < fim);
  const concluiramCompraram = conclusoes.filter((r) => pagos.has(par(r.email, r.cursoId))).length;

  return {
    rastreioAtivo: env.some(abriu),
    concluiram: conclusoes.length,
    concluiramCompraram,
    enviados: env.length,
    pessoas: new Set(env.map((r) => r.email)).size,
    abertos: env.filter(abriu).length,
    clicados: env.filter(clicou).length,
    compraram: compradores.length,
    comprouAntes: cancelados.length,
    erros: erros.length,
    porEmail,
    compradores,
    pdfEnviados: linhas.filter((r) => r.tipo === "entrega" && situacaoReal(r) === "enviado" && noPeriodo(r)).length,
  };
}

/** Próximos envios: e-mails guardados no Resend que ainda vão sair, por número do e-mail. */
export async function proximosEnvios(): Promise<{ total: number; porEmail: Map<number, number>; proximo: string | null }> {
  const agora = new Date().toISOString();
  let lista: { tipo: string; agendado_para: string }[];
  if (bancoEmDemonstracao) {
    lista = (await listarEmailsCertificado(100_000)).lista
      .filter((r) => r.status === "agendado" && r.agendadoPara && r.agendadoPara > agora)
      .map((r) => ({ tipo: r.tipo, agendado_para: r.agendadoPara! }));
  } else {
    lista = await lerEmPaginas<{ tipo: string; agendado_para: string }>((de, ate, contar) =>
      db().from("lembretes_certificado").select("tipo, agendado_para", contar ? { count: "exact" } : undefined)
        .eq("status", "agendado").gt("agendado_para", agora).order("agendado_para").range(de, ate)).catch(() => []);
  }
  const porEmail = new Map<number, number>();
  for (const r of lista) {
    if (r.tipo === "entrega") continue;
    const n = numeroDoEmail(r.tipo as TipoSequencia);
    porEmail.set(n, (porEmail.get(n) ?? 0) + 1);
  }
  const ordenada = lista.map((r) => r.agendado_para).sort();
  return { total: [...porEmail.values()].reduce((a, b) => a + b, 0), porEmail, proximo: ordenada[0] ?? null };
}

/* ---------- Histórico com filtros ---------- */

export type FiltroSituacao = "" | "vai_sair" | "enviado" | "comprou_antes" | "erro";
export interface LinhaHistorico extends RegistroEmailCertificado {
  situacao: SituacaoEmail;
  abriu: boolean;
  clicou: boolean;
  comprouEm: string | null;
}

/** Últimos e-mails do certificado, com filtro por e-mail (1 a 8 ou PDF), situação e nome/e-mail da pessoa. */
export async function historicoCertificado(f: { tipo?: string; situacao?: FiltroSituacao; busca?: string }, limite = 200): Promise<LinhaHistorico[]> {
  const tipos = [...SEQUENCIA_CERTIFICADO, "entrega"] as string[];
  const tipo = f.tipo && tipos.includes(f.tipo) ? f.tipo : "";
  const busca = (f.busca ?? "").trim().toLowerCase().replace(/[%,()]/g, " ").trim();
  const agora = new Date().toISOString();
  let lista: RegistroEmailCertificado[];
  let pagos = new Map<string, string>();
  let abertura = new Map<string, { aberto: boolean; clicado: boolean }>();

  if (bancoEmDemonstracao) {
    lista = (await listarEmailsCertificado(100_000)).lista
      .filter((r) => !tipo || r.tipo === tipo)
      .filter((r) => !busca || r.email.includes(busca) || (r.nome ?? "").toLowerCase().includes(busca))
      .filter((r) => !f.situacao || situacaoDoEmail(r) === f.situacao);
    const d = demoExtras(lista);
    pagos = d.pagos;
    abertura = d.abertura;
  } else {
    let q = db().from("lembretes_certificado").select("*").neq("email", "__verificacao__");
    if (tipo) q = q.eq("tipo", tipo);
    if (busca) q = q.or(`email.ilike.%${busca}%,nome.ilike.%${busca}%`);
    if (f.situacao === "vai_sair") q = q.eq("status", "agendado").gt("agendado_para", agora);
    else if (f.situacao === "enviado") q = q.or(`status.eq.enviado,and(status.eq.agendado,agendado_para.lte.${agora})`);
    else if (f.situacao === "comprou_antes") q = q.eq("status", "cancelado").is("detalhe", null);
    else if (f.situacao === "erro") q = q.eq("status", "erro");
    const { data, error } = await q.order("criado_em", { ascending: false }).limit(limite);
    if (error) return [];
    lista = (data ?? []).map((r) => ({
      id: Number(r.id), tipo: r.tipo, email: norm(String(r.email)), nome: r.nome ?? null, cursoId: String(r.curso_id),
      cursoNome: r.curso_nome ?? null, resendId: r.resend_id ?? null, agendadoPara: r.agendado_para ?? null,
      status: r.status, detalhe: r.detalhe ?? null, criadoEm: String(r.criado_em),
    }));
    const ids = lista.map((r) => r.resendId).filter((x): x is string => Boolean(x));
    const emails = [...new Set(lista.map((r) => r.email))];
    const [a, p] = await Promise.all([
      ids.length
        ? db().from("emails_enviados").select("resend_id, aberto_em, clicado_em").in("resend_id", ids).then(({ data: d }) => d ?? [])
        : Promise.resolve([]),
      emails.length
        ? db().from("certificados_pagos").select("email, curso_id, pago_em").in("email", emails).then(({ data: d }) => d ?? [])
        : Promise.resolve([]),
    ]);
    abertura = new Map(a.map((x) => [String(x.resend_id), { aberto: Boolean(x.aberto_em || x.clicado_em), clicado: Boolean(x.clicado_em) }]));
    pagos = new Map(p.map((x) => [par(String(x.email), String(x.curso_id)), String(x.pago_em)]));
  }
  return lista.slice(0, limite).map((r) => ({
    ...r,
    situacao: situacaoDoEmail(r),
    abriu: Boolean(r.resendId && abertura.get(r.resendId)?.aberto),
    clicou: Boolean(r.resendId && abertura.get(r.resendId)?.clicado),
    comprouEm: r.tipo === "entrega" ? null : pagos.get(par(r.email, r.cursoId)) ?? null,
  }));
}

/* ---------- Modo demonstração (prévias) ---------- */

/** Aberturas e compras de exemplo, sempre iguais para a mesma lista (para as prévias). */
function demoExtras(linhas: RegistroEmailCertificado[]) {
  const pagos = new Map<string, string>();
  const abertura = new Map<string, { aberto: boolean; clicado: boolean }>();
  for (const r of linhas) {
    const h = (r.id * 2654435761) % 100;
    if (r.resendId) abertura.set(r.resendId, { aberto: h < 42, clicado: h < 9 });
  }
  // Quem tem e-mail "não precisou" comprou 3 horas depois do último que recebeu.
  for (const r of linhas) {
    if (situacaoDoEmail(r) !== "comprou_antes") continue;
    const antes = linhas.filter((x) => x.email === r.email && x.cursoId === r.cursoId && situacaoDoEmail(x) === "enviado");
    const ultimo = Math.max(...antes.map(quando), new Date(r.criadoEm).getTime() - 86_400_000);
    pagos.set(par(r.email, r.cursoId), new Date(ultimo + 3 * 3_600_000).toISOString());
  }
  return { pagos, abertura };
}
