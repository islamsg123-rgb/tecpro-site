import "server-only";
import { bancoEmDemonstracao, db, type ConfigLoja } from "@/lib/dados";

/** A venda só vale com as duas chaves ligadas: a da carteirinha e a da venda. */
export const vendaCarteirinhaLigada = (loja: ConfigLoja | null) => loja?.carteirinhaLigada !== false && loja?.vendaCarteirinha === true;

/** Pré-lista da carteirinha de estudante (tabela carteirinha_interesse, migração 0022). */

export interface InteresseCarteirinha {
  email: string;
  nome: string | null;
  tinhaCertificado: boolean;
  estavaEstudando: boolean;
  criadoEm: string;
}

const mem = ((globalThis as unknown as { __carteirinha?: Map<string, InteresseCarteirinha> }).__carteirinha ??= new Map());
const norm = (e: string) => e.trim().toLowerCase();

/** true se o aluno já está na pré-lista. Se a tabela ainda não existir, responde false. */
export async function estaNaPreLista(email: string): Promise<boolean> {
  if (bancoEmDemonstracao) return mem.has(norm(email));
  const { data, error } = await db().from("carteirinha_interesse").select("email").eq("email", norm(email)).maybeSingle();
  if (error) return false;
  return !!data;
}

/** Coloca o aluno na pré-lista (se já estiver, mantém a data do primeiro pedido). */
export async function entrarNaPreLista(i: Omit<InteresseCarteirinha, "criadoEm">): Promise<void> {
  const email = norm(i.email);
  if (bancoEmDemonstracao) {
    if (!mem.has(email)) mem.set(email, { ...i, email, criadoEm: new Date().toISOString() });
    return;
  }
  const { error } = await db()
    .from("carteirinha_interesse")
    .upsert(
      { email, nome: i.nome, tinha_certificado: i.tinhaCertificado, estava_estudando: i.estavaEstudando },
      { onConflict: "email", ignoreDuplicates: true },
    );
  if (error) throw error;
}

export async function listarPreLista(): Promise<{ lista: InteresseCarteirinha[]; tabelaFaltando: boolean }> {
  if (bancoEmDemonstracao) return { lista: [...mem.values()].sort((a, b) => b.criadoEm.localeCompare(a.criadoEm)), tabelaFaltando: false };
  const lista: InteresseCarteirinha[] = [];
  // Supabase devolve no máximo 1000 linhas por vez.
  for (let de = 0; ; de += 1000) {
    const { data, error } = await db().from("carteirinha_interesse").select("*").order("criado_em", { ascending: false }).range(de, de + 999);
    if (error) {
      console.error("[carteirinha]", error.message);
      return { lista: [], tabelaFaltando: true };
    }
    for (const r of data ?? []) {
      lista.push({ email: r.email, nome: r.nome, tinhaCertificado: !!r.tinha_certificado, estavaEstudando: !!r.estava_estudando, criadoEm: r.criado_em });
    }
    if (!data || data.length < 1000) break;
  }
  return { lista, tabelaFaltando: false };
}
