import "server-only";
import excel from "@/data/estudo-aulas/42.json";

/**
 * Resumo e glossário de cada aula (escritos pela Tecpro, não vêm da Escola Avançada).
 * Um arquivo por curso em src/data/estudo-aulas/<código do curso>.json, na mesma ordem e com os
 * mesmos títulos das aulas de src/data/conteudo-escola/cursos.json. Curso sem arquivo: o bloco não aparece.
 */

export interface TermoGlossario {
  termo: string;
  explicacao: string;
}

export interface EstudoAula {
  titulo: string;
  resumo: string[];
  glossario: TermoGlossario[];
}

const CURSOS: Record<string, { aulas: EstudoAula[] }> = {
  "42": excel,
};

const norm = (t: string) =>
  t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** O curso tem resumo/glossário (e por isso mostra o bloco "Estude esta aula", com anotações). */
export function temEstudo(cursoId: string): boolean {
  return Boolean(CURSOS[cursoId]?.aulas.length);
}

/** Resumo e glossário da aula. Procura pelo título; se não achar, usa a posição no curso. */
export function estudoDaAula(cursoId: string, posicao: number, titulo?: string): EstudoAula | null {
  const curso = CURSOS[cursoId];
  if (!curso) return null;
  let a: EstudoAula | undefined;
  if (titulo) {
    const alvo = norm(titulo);
    a = curso.aulas.find((x) => norm(x.titulo) === alvo);
  }
  a ??= curso.aulas[posicao];
  return a ?? null;
}
