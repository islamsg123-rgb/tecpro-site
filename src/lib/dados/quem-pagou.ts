import "server-only";
import { listarCarrinhos } from "./carrinhos";
import { bancoEmDemonstracao, db, listarCertificadosPagos } from "./index";

const norm = (e: string) => e.trim().toLowerCase();

/** Consulta em blocos de 100 e-mails, para o endereço da consulta não ficar grande demais. */
async function emBlocos(emails: string[], consulta: (bloco: string[]) => PromiseLike<{ data: { email: unknown }[] | null; error: { message: string } | null }>): Promise<string[]> {
  const blocos: string[][] = [];
  for (let i = 0; i < emails.length; i += 100) blocos.push(emails.slice(i, i + 100));
  const respostas = await Promise.all(blocos.map((b) => consulta(b)));
  return respostas.flatMap((r) => {
    if (r.error) throw new Error(r.error.message);
    return (r.data ?? []).map((l) => String(l.email));
  });
}

/**
 * Dos e-mails recebidos, quais já pagaram alguma coisa (certificado, pacote ou curso).
 * Matrícula grátis, certificado sem cobrança e Pix/boleto ainda não pago não contam.
 * Devolve null se o banco não respondeu, para a tela não chamar de "não pagou" quem pagou.
 */
export async function quemPagou(lista: (string | null)[]): Promise<Set<string> | null> {
  const emails = [...new Set(lista.flatMap((e) => (e ? [norm(e)] : [])))];
  try {
    if (bancoEmDemonstracao) {
      const [certificados, { lista: compras }] = await Promise.all([listarCertificadosPagos(), listarCarrinhos()]);
      return new Set([...certificados.map((c) => c.email), ...compras.filter((c) => (c.etapa === "pago" || c.etapa === "matriculado") && (c.valorCentavos ?? 0) > 0).map((c) => c.email)]);
    }
    const [certificados, compras] = await Promise.all([
      emBlocos(emails, (b) => db().from("certificados_pagos").select("email").in("email", b)),
      emBlocos(emails, (b) => db().from("carrinhos").select("email").in("email", b).in("etapa", ["pago", "matriculado"]).gt("valor_centavos", 0)),
    ]);
    return new Set([...certificados, ...compras]);
  } catch (e) {
    console.error("[mensagens] quem pagou", e instanceof Error ? e.message : e);
    return null;
  }
}

export const pagou = (pagantes: Set<string>, email: string | null) => Boolean(email && pagantes.has(norm(email)));
