import "server-only";
import { bancoEmDemonstracao, db } from "@/lib/dados";

/** Anotações do aluno por aula (tabela anotacoes, migração 0021). */

export const LIMITE_ANOTACAO = 5000;

const mem = ((globalThis as unknown as { __anotacoes?: Map<string, string> }).__anotacoes ??= new Map());
const chave = (email: string, cursoId: string, aulaId: string) => `${email.trim().toLowerCase()}|${cursoId}|${aulaId}`;

export async function lerAnotacao(email: string, cursoId: string, aulaId: string): Promise<string> {
  if (bancoEmDemonstracao) return mem.get(chave(email, cursoId, aulaId)) ?? "";
  const { data, error } = await db()
    .from("anotacoes")
    .select("texto")
    .eq("email", email.trim().toLowerCase())
    .eq("curso_id", cursoId)
    .eq("aula_id", aulaId)
    .maybeSingle();
  if (error) throw error;
  return (data?.texto as string | undefined) ?? "";
}

export async function salvarAnotacao(email: string, cursoId: string, aulaId: string, texto: string): Promise<void> {
  const t = texto.slice(0, LIMITE_ANOTACAO);
  if (bancoEmDemonstracao) {
    mem.set(chave(email, cursoId, aulaId), t);
    return;
  }
  const { error } = await db()
    .from("anotacoes")
    .upsert(
      { email: email.trim().toLowerCase(), curso_id: cursoId, aula_id: aulaId, texto: t, atualizado_em: new Date().toISOString() },
      { onConflict: "email,curso_id,aula_id" },
    );
  if (error) throw error;
}
