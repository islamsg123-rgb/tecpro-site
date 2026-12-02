import "server-only";
import { bancoEmDemonstracao, db, listarAlunos } from "./index";
import { listarCarrinhos } from "./carrinhos";

/**
 * Matrículas num intervalo de datas, direto do banco (sem limite de 1000 linhas):
 * - alunosNovos: pessoas que viraram aluno (primeira matrícula) no intervalo;
 * - inscricoes: cada curso em que alguém se inscreveu pelo site (grátis ou pago), inclusive aluno antigo em curso novo.
 */
export interface AlunoNovo {
  email: string;
  nome: string | null;
  em: string;
}

export interface Inscricao {
  email: string;
  nome: string | null;
  cursoId: string;
  em: string;
  valorCentavos: number | null;
}

type Linha = Record<string, unknown>;

/** Lê todas as linhas, de 1000 em 1000 (o Supabase devolve no máximo 1000 por vez). */
async function todas(consulta: (de: number, ate: number) => PromiseLike<{ data: Linha[] | null; error: { message: string } | null }>): Promise<Linha[]> {
  const out: Linha[] = [];
  for (let i = 0; i < 50; i++) {
    const { data, error } = await consulta(i * 1000, i * 1000 + 999);
    if (error) throw new Error(error.message);
    out.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  return out;
}

export async function matriculasEntre(deISO: string, ateISO: string): Promise<{ alunosNovos: AlunoNovo[]; inscricoes: Inscricao[] }> {
  if (bancoEmDemonstracao) {
    const [alunos, { lista }] = await Promise.all([listarAlunos(5000), listarCarrinhos(5000)]);
    const dentro = (iso: string | null) => !!iso && iso >= deISO && iso < ateISO;
    return {
      alunosNovos: alunos.filter((a) => dentro(a.criadoEm)).map((a) => ({ email: a.email, nome: a.nome, em: a.criadoEm! })),
      inscricoes: lista
        .filter((c) => c.tipo === "curso" && (c.etapa === "pago" || c.etapa === "matriculado") && dentro(c.atualizadoEm))
        .map((c) => ({ email: c.email, nome: c.nome, cursoId: c.cursoId, em: c.atualizadoEm, valorCentavos: c.valorCentavos })),
    };
  }
  const [alunos, carrinhos] = await Promise.all([
    todas((a, b) => db().from("alunos").select("email, nome, criado_em").gte("criado_em", deISO).lt("criado_em", ateISO).order("criado_em", { ascending: false }).range(a, b)),
    todas((a, b) =>
      db().from("carrinhos").select("email, nome, curso_id, atualizado_em, valor_centavos")
        .eq("tipo", "curso").in("etapa", ["pago", "matriculado"])
        .gte("atualizado_em", deISO).lt("atualizado_em", ateISO).order("atualizado_em", { ascending: false }).range(a, b),
    ).catch((e) => {
      console.error("[matriculas] carrinhos", e instanceof Error ? e.message : e);
      return [] as Linha[];
    }),
  ]);
  return {
    alunosNovos: alunos.map((r) => ({ email: String(r.email), nome: (r.nome as string) ?? null, em: String(r.criado_em) })),
    inscricoes: carrinhos.map((r) => ({
      email: String(r.email), nome: (r.nome as string) ?? null, cursoId: String(r.curso_id),
      em: String(r.atualizado_em), valorCentavos: (r.valor_centavos as number) ?? null,
    })),
  };
}
