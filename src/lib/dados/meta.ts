import "server-only";
import { bancoEmDemonstracao, db } from "./index";

/**
 * Meta de vendas do mês (Financeiro), mostrada no cantinho do menu com a barra de quanto falta.
 * Fica na tabela configuracoes_loja (chave "meta_mensal"), sem SQL novo. Valor em centavos; 0 = sem meta.
 */
const CHAVE = "meta_mensal";
const g = globalThis as unknown as { __metaDemo?: number };

export async function obterMetaMensal(): Promise<number> {
  if (bancoEmDemonstracao) return g.__metaDemo ?? (process.env.FOTOS_DEMO ? 1_000_000 : 0);
  const { data, error } = await db().from("configuracoes_loja").select("valor").eq("chave", CHAVE).maybeSingle();
  if (error) throw error;
  const v = (data?.valor as { centavos?: number } | undefined)?.centavos;
  return typeof v === "number" && v > 0 ? Math.round(v) : 0;
}

export async function salvarMetaMensal(centavos: number): Promise<void> {
  const v = Math.max(0, Math.round(centavos));
  if (bancoEmDemonstracao) {
    g.__metaDemo = v;
    return;
  }
  const { error } = await db()
    .from("configuracoes_loja")
    .upsert({ chave: CHAVE, valor: { centavos: v }, atualizado_em: new Date().toISOString() }, { onConflict: "chave" });
  if (error) throw error;
}
