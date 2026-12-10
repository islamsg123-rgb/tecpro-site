import "server-only";
import { bancoEmDemonstracao, db, type Certificado } from "./dados";

/**
 * Datas corrigidas pelo painel em certificados já emitidos (início do curso e conclusão).
 * Guardado no banco (configuracoes_loja, chave "datas_certificados"), sem tabela nova.
 * Formato: { "TP-XXXX-XXXX": { inicio: "2026-03-01" | null, conclusao: "2026-12-10" | null, motivo, quem, quando } }.
 * Sem correção, o certificado mostra só a conclusão = dia em que foi emitido (como sempre foi).
 */

const CHAVE = "datas_certificados";
export interface DatasCorrigidas { inicio: string | null; conclusao: string | null; motivo: string; quem: string; quando: string }
type Registro = Record<string, DatasCorrigidas>;
const g = globalThis as unknown as { __datasCertDemo?: Registro };

async function ler(): Promise<Registro> {
  if (bancoEmDemonstracao) return (g.__datasCertDemo ??= {});
  const { data, error } = await db().from("configuracoes_loja").select("valor").eq("chave", CHAVE).maybeSingle();
  if (error) throw error;
  return (data?.valor as Registro | null) ?? {};
}

/** "2026-03-01" -> data ISO ao meio-dia de Brasília (assim nunca "volta" um dia por causa do fuso). */
export const diaParaIso = (dia: string) => `${dia}T12:00:00-03:00`;
/** Data ISO -> "2026-03-01" no horário de Brasília (para preencher o campo de data). */
export const isoParaDia = (iso: string) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));

/** Correções de todos os certificados (para a ficha do aluno). */
export async function datasCorrigidas(): Promise<Registro> {
  return ler().catch((e) => {
    console.error("[datas-certificado]", e instanceof Error ? e.message : e);
    return {};
  });
}

/** Certificado com as datas que devem ser impressas: início (se houver) e conclusão. */
export async function comDatasDoCertificado(cert: Certificado): Promise<Certificado & { inicioEm: string | null; conclusaoEm: string }> {
  const d = (await datasCorrigidas())[cert.codigo];
  return {
    ...cert,
    inicioEm: d?.inicio ? diaParaIso(d.inicio) : null,
    conclusaoEm: d?.conclusao ? diaParaIso(d.conclusao) : cert.emitidoEm,
  };
}

/** Grava (ou apaga, com as duas datas vazias) a correção de datas de um certificado. */
export async function salvarDatasCertificado(codigo: string, inicio: string | null, conclusao: string | null, motivo: string, quem: string): Promise<void> {
  const r = await ler();
  if (!inicio && !conclusao) delete r[codigo];
  else r[codigo] = { inicio, conclusao, motivo, quem, quando: new Date().toISOString() };
  if (bancoEmDemonstracao) return;
  const { error } = await db().from("configuracoes_loja").upsert({ chave: CHAVE, valor: r, atualizado_em: new Date().toISOString() }, { onConflict: "chave" });
  if (error) throw error;
}
