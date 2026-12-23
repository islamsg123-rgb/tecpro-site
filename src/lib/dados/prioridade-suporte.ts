import "server-only";
import { conclusoesParaPrazo } from "../lembrete-certificado";
import { listarCarrinhos } from "./carrinhos";
import { bancoEmDemonstracao, db, listarCertificados, listarCertificadosPagos, ultimaAtividadePorAluno } from "./index";
import type { MensagemAjuda } from "./mensagens";

/**
 * Ordem de atendimento do suporte (decidida com o Islam em 2026-12-23):
 *  1. já comprou ou está com problema para pagar;
 *  2. concluiu o curso e ainda não tem o certificado;
 *  3. estudou nos últimos 7 dias;
 *  4. os demais.
 * A pessoa é reconhecida pelo e-mail da mensagem, mesmo que não tenha conseguido entrar na conta.
 */
export type Prioridade = 1 | 2 | 3 | 4;

export interface NaFila {
  prioridade: Prioridade;
  /** Por que a pessoa está nesta posição (aparece como etiqueta na mensagem). */
  motivo: string | null;
}

const DIA = 86_400_000;
const DIAS_ESTUDANDO = 7;
const DIAS_TENTANDO_PAGAR = 7;
const norm = (e: string) => e.trim().toLowerCase();

interface Fatos {
  comprou: Set<string>;
  tentandoPagar: Set<string>;
  /** e-mail -> curso concluído sem certificado (o mais recente) */
  concluiu: Map<string, string>;
  ultimaAula: Map<string, string>;
}

type Linha = Record<string, unknown>;

/** Consulta em blocos de 100 e-mails, para o endereço da consulta não ficar grande demais. */
async function emBlocos(emails: string[], consulta: (bloco: string[]) => PromiseLike<{ data: Linha[] | null; error: { message: string } | null }>): Promise<Linha[]> {
  const blocos: string[][] = [];
  for (let i = 0; i < emails.length; i += 100) blocos.push(emails.slice(i, i + 100));
  const respostas = await Promise.all(blocos.map((b) => consulta(b)));
  return respostas.flatMap((r) => {
    if (r.error) throw new Error(r.error.message);
    return r.data ?? [];
  });
}

interface Compra { email: string; etapa: string; valor: number; em: string }
interface Par { email: string; cursoId: string; nome?: string | null; em?: string }

async function lerDados(emails: string[]) {
  if (bancoEmDemonstracao) {
    const [pagos, { lista }, certs, concl] = await Promise.all([listarCertificadosPagos(), listarCarrinhos(), listarCertificados(), conclusoesParaPrazo("")]);
    return {
      pagos: pagos.map((p) => p.email),
      compras: lista.map((c): Compra => ({ email: c.email, etapa: c.etapa, valor: c.valorCentavos ?? 0, em: c.atualizadoEm })),
      certificados: certs.map((c): Par => ({ email: c.email, cursoId: c.cursoId })),
      conclusoes: concl.map((c): Par => ({ email: c.email, cursoId: c.cursoId, nome: c.cursoNome, em: c.criadoEm })),
    };
  }
  const [pagos, compras, certificados, conclusoes] = await Promise.all([
    emBlocos(emails, (b) => db().from("certificados_pagos").select("email").in("email", b)),
    emBlocos(emails, (b) => db().from("carrinhos").select("email,etapa,valor_centavos,atualizado_em").in("email", b).gt("valor_centavos", 0)),
    emBlocos(emails, (b) => db().from("certificados").select("email,curso_id").in("email", b)),
    emBlocos(emails, (b) => db().from("lembretes_certificado").select("email,curso_id,curso_nome,criado_em").eq("tipo", "comprar").in("email", b)),
  ]);
  return {
    pagos: pagos.map((r) => String(r.email)),
    compras: compras.map((r): Compra => ({ email: String(r.email), etapa: String(r.etapa), valor: Number(r.valor_centavos), em: String(r.atualizado_em) })),
    certificados: certificados.map((r): Par => ({ email: String(r.email), cursoId: String(r.curso_id) })),
    conclusoes: conclusoes.map((r): Par => ({ email: String(r.email), cursoId: String(r.curso_id), nome: (r.curso_nome as string) ?? null, em: String(r.criado_em) })),
  };
}

async function lerFatos(emails: string[]): Promise<Fatos> {
  const [d, ultimaAula] = await Promise.all([lerDados(emails), ultimaAtividadePorAluno()]);
  const comprou = new Set(d.pagos);
  const tentandoPagar = new Set<string>();
  const recente = Date.now() - DIAS_TENTANDO_PAGAR * DIA;
  for (const c of d.compras) {
    if (c.valor <= 0) continue;
    if (c.etapa === "pago" || c.etapa === "matriculado") comprou.add(c.email);
    else if (c.etapa === "pagamento" && new Date(c.em).getTime() >= recente) tentandoPagar.add(c.email);
  }
  const emitidos = new Set(d.certificados.map((c) => `${c.email}|${c.cursoId}`));
  const concluiu = new Map<string, string>();
  for (const c of [...d.conclusoes].sort((a, b) => (a.em ?? "").localeCompare(b.em ?? ""))) {
    // "~saiu-" = o curso já saiu da conta pelo prazo de 30 dias: não dá mais para emitir.
    if (!c.cursoId.includes("~saiu-") && !emitidos.has(`${c.email}|${c.cursoId}`)) concluiu.set(c.email, c.nome ?? "um curso");
  }
  return { comprou, tentandoPagar, concluiu, ultimaAula };
}

function posicao(m: MensagemAjuda, f: Fatos): NaFila {
  const email = m.email ? norm(m.email) : "";
  if (f.comprou.has(email)) return { prioridade: 1, motivo: "Já comprou" };
  if (f.tentandoPagar.has(email)) return { prioridade: 1, motivo: "Pagamento em aberto" };
  if (m.tipo === "pagamento") return { prioridade: 1, motivo: "Problema no pagamento" };
  const curso = f.concluiu.get(email);
  if (curso) return { prioridade: 2, motivo: `Concluiu ${curso}` };
  const ultima = f.ultimaAula.get(email);
  if (ultima) {
    const dias = Math.floor((Date.now() - new Date(ultima).getTime()) / DIA);
    if (dias < DIAS_ESTUDANDO) return { prioridade: 3, motivo: dias < 1 ? "Estudou nas últimas 24 horas" : `Estudou há ${dias} ${dias === 1 ? "dia" : "dias"}` };
  }
  return { prioridade: 4, motivo: null };
}

/** Posição de cada mensagem na fila. `falhou`: o banco não respondeu e a fila saiu só pelo assunto. */
export async function filaDeAtendimento(lista: MensagemAjuda[]): Promise<{ fila: Map<number, NaFila>; falhou: boolean }> {
  const emails = [...new Set(lista.flatMap((m) => (m.email ? [norm(m.email)] : [])))];
  let falhou = false;
  const fatos = await lerFatos(emails).catch((e): Fatos => {
    console.error("[suporte] prioridade", e instanceof Error ? e.message : e);
    falhou = true;
    return { comprou: new Set(), tentandoPagar: new Set(), concluiu: new Map(), ultimaAula: new Map() };
  });
  return { fila: new Map(lista.map((m) => [m.id, posicao(m, fatos)])), falhou };
}
