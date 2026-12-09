import "server-only";
import { bancoEmDemonstracao, db, lembrarPainel, lerEmPaginas, listarAlunos } from "./index";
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
  // Guardado por chave de datas: trocar Hoje/Ontem/7/30 dias e voltar não refaz a leitura.
  return lembrarPainel(`matriculas:${deISO}:${ateISO}`, () => lerMatriculas(deISO, ateISO), 120);
}

async function lerMatriculas(deISO: string, ateISO: string): Promise<{ alunosNovos: AlunoNovo[]; inscricoes: Inscricao[] }> {
  const [alunos, carrinhos] = await Promise.all([
    lerEmPaginas<Linha>((a, b, contar) => db().from("alunos").select("email, nome, criado_em", contar ? { count: "exact" } : undefined).gte("criado_em", deISO).lt("criado_em", ateISO).order("criado_em", { ascending: false }).order("email").range(a, b)),
    lerEmPaginas<Linha>((a, b, contar) =>
      db().from("carrinhos").select("email, nome, curso_id, atualizado_em, valor_centavos", contar ? { count: "exact" } : undefined)
        .eq("tipo", "curso").in("etapa", ["pago", "matriculado"])
        .gte("atualizado_em", deISO).lt("atualizado_em", ateISO).order("atualizado_em", { ascending: false }).order("email").order("curso_id").range(a, b),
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
