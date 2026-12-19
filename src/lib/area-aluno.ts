import "server-only";
import { redirect } from "next/navigation";
import { alunoLogado, type Aluno } from "./auth";
import { getCursoPorSlug, getCursos, getModulos } from "./cursos";
import { aulasConcluidas, cursosGratuitos, obterAluno } from "./dados";
import { cursosVinculados } from "./escola-avancada/client";
import { cursosRemovidos } from "./dados/painel";
import type { Aula, Curso, Modulo } from "./types";

export async function exigirAluno(): Promise<Aluno> {
  const aluno = await alunoLogado();
  if (!aluno) redirect("/entrar");
  return aluno;
}

export interface CursoDoAluno {
  curso: Curso;
  modulos: Modulo[];
  aulas: Aula[];
  concluidas: Set<string>;
  total: number;
  feitas: number;
  pct: number;
  proxima: Aula | null;
  /** Índice da última aula liberada: a primeira ainda não concluída (as seguintes ficam bloqueadas). */
  liberadaAte: number;
}

async function montar(email: string, curso: Curso): Promise<CursoDoAluno> {
  const [modulos, concluidas] = await Promise.all([getModulos(curso.id), aulasConcluidas(email, curso.id)]);
  const aulas = modulos.flatMap((m) => m.aulas);
  const feitas = aulas.filter((a) => concluidas.has(a.id)).length;
  const primeiraPendente = aulas.findIndex((a) => !concluidas.has(a.id));
  return {
    liberadaAte: primeiraPendente < 0 ? aulas.length - 1 : primeiraPendente,
    curso,
    modulos,
    aulas,
    concluidas,
    total: aulas.length,
    feitas,
    pct: aulas.length ? Math.round((feitas / aulas.length) * 100) : 0,
    proxima: aulas.find((a) => !concluidas.has(a.id)) ?? aulas[0] ?? null,
  };
}

/** IDs dos cursos do aluno, consultados na Escola Avançada (fonte oficial das matrículas). */
export async function idsDosCursos(email: string): Promise<string[]> {
  const aluno = await obterAluno(email);
  if (!aluno) return [];
  const [ids, removidos] = await Promise.all([idsNaEscola(aluno.eaUsuarioId), cursosRemovidos(email)]);
  // Cursos tirados do aluno pelo painel (aba Alunos > ficha) deixam de aparecer para ele.
  return removidos.size ? ids.filter((id) => !removidos.has(id)) : ids;
}

async function idsNaEscola(eaUsuarioId: string): Promise<string[]> {
  const brutos = await cursosVinculados(eaUsuarioId);
  if (!brutos.some((b) => b.startsWith("nome:"))) return brutos;
  // A Escola Avançada às vezes só informa o nome do curso: casamos pelo nome.
  const norm = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  const cursos = await getCursos();
  return brutos.flatMap((b) => {
    if (!b.startsWith("nome:")) return [b];
    const achado = cursos.find((c) => norm(c.nome) === norm(b.slice(5)));
    return achado ? [achado.id] : [];
  });
}

export async function cursosDoAluno(email: string): Promise<CursoDoAluno[]> {
  const [ids, cursos] = await Promise.all([idsDosCursos(email), getCursos()]);
  const lista = ids
    .map((id) => cursos.find((c) => c.id === id))
    .filter((c): c is Curso => Boolean(c));
  // Monta poucos cursos por vez para não disparar centenas de chamadas à Escola Avançada ao mesmo tempo.
  const out: CursoDoAluno[] = [];
  for (let k = 0; k < lista.length; k += 8) out.push(...(await Promise.all(lista.slice(k, k + 8).map((c) => montar(email, c)))));
  return out;
}

/** Curso do aluno pelo slug; manda para "Meus cursos" se ele não estiver matriculado. */
export async function cursoDoAluno(email: string, slug: string): Promise<CursoDoAluno> {
  const curso = await getCursoPorSlug(slug);
  if (!curso) redirect("/minha-conta");
  if (!(await matriculado(email, curso.id))) redirect(`/cursos/${slug}`);
  return montar(email, curso);
}

/**
 * O aluno tem este curso? Quem responde é a Escola Avançada. Se ela estiver fora do ar (acontece:
 * "Erro ao conectar ao banco de dados"), a aula não pode cair com "Application error": liberamos
 * o curso grátis ou o curso em que o aluno já tem progresso guardado no site.
 */
async function matriculado(email: string, cursoId: string): Promise<boolean> {
  try {
    return (await idsDosCursos(email)).includes(cursoId);
  } catch (e) {
    console.error("[area-aluno] Escola Avançada não respondeu os cursos do aluno:", e instanceof Error ? e.message : e);
    const [removidos, gratis, feitas] = await Promise.all([cursosRemovidos(email), cursosGratuitos(), aulasConcluidas(email, cursoId)]);
    if (removidos.has(cursoId)) return false;
    if (gratis.has(cursoId) || feitas.size > 0) return true;
    throw e;
  }
}
