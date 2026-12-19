import "server-only";
import { bancoEmDemonstracao, db } from "./index";

/**
 * Registro de quem aceitou os Termos de uso e a Política de privacidade na inscrição.
 *
 * Fica na tabela configuracoes_loja, sem SQL novo, com a chave
 * "aceite-termos:<e-mail>|<curso>|<versão>|<onde>". Vale o PRIMEIRO aceite de cada
 * combinação (não é sobrescrito), para servir de prova de quando a pessoa aceitou.
 */

export type OndeAceitou = "matricula-gratis" | "compra-curso" | "compra-certificado";

export interface AceiteTermos {
  email: string;
  cursoId: string;
  versao: string;
  onde: OndeAceitou;
  /** Data e hora (ISO) */
  em: string;
  ip: string | null;
  navegador: string | null;
  /** Matrícula com 1 toque: o aluno já tinha aceitado esta versão antes e não marcou a caixinha de novo. */
  reaproveitado?: boolean;
}

const PREFIXO = "aceite-termos:";
const g = globalThis as unknown as { __aceitesDemo?: AceiteTermos[] };
const aceitesDemo = () => (g.__aceitesDemo ??= []);

/** Nunca atrapalha a matrícula: se falhar, só registra no log. */
export async function registrarAceiteTermos(a: Omit<AceiteTermos, "em">): Promise<void> {
  const r: AceiteTermos = { ...a, email: a.email.trim().toLowerCase(), em: new Date().toISOString() };
  try {
    if (bancoEmDemonstracao) {
      if (!aceitesDemo().some((x) => x.email === r.email && x.cursoId === r.cursoId && x.versao === r.versao && x.onde === r.onde)) aceitesDemo().push(r);
      return;
    }
    const { error } = await db()
      .from("configuracoes_loja")
      .upsert(
        { chave: `${PREFIXO}${r.email}|${r.cursoId}|${r.versao}|${r.onde}`, valor: r, atualizado_em: r.em },
        { onConflict: "chave", ignoreDuplicates: true },
      );
    if (error) throw error;
  } catch (e) {
    console.error("[aceite-termos]", e instanceof Error ? e.message : e);
  }
}

/** Aceites de um aluno, do mais recente para o mais antigo (ficha do aluno no painel). */
export async function aceitesDoAluno(email: string): Promise<AceiteTermos[]> {
  const e = email.trim().toLowerCase();
  if (bancoEmDemonstracao) return aceitesDemo().filter((x) => x.email === e).sort((a, b) => b.em.localeCompare(a.em));
  const { data, error } = await db()
    .from("configuracoes_loja")
    .select("valor")
    .like("chave", `${PREFIXO}${e.replace(/[%_\\]/g, (c) => `\\${c}`)}|%`)
    .order("atualizado_em", { ascending: false })
    .limit(200);
  if (error) throw error;
  return (data ?? []).map((l) => l.valor as AceiteTermos);
}
