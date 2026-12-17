import type { Curso } from "./types";

/** Quantos cursos a faixa "Cursos que combinam com você" mostra (lista curta, regra do painel/site). */
export const QTD_COMBINAM = 3;

/**
 * Cursos para indicar ao aluno em "Meus cursos": primeiro os da mesma área dos cursos que ele faz ou
 * concluiu (a área com mais cursos dele vem antes; empate = a do curso em andamento), depois, se faltar,
 * os mais procurados das outras áreas. Mesma ideia dos e-mails "Próximo curso" (lembretes.ts).
 * Nunca indica curso escondido ou que o aluno já tem.
 */
export function cursosQueCombinam(meus: Curso[], todos: Curso[], procurados: string[], qtd = QTD_COMBINAM): Curso[] {
  const tem = new Set(meus.map((c) => c.id));
  const livres = todos.filter((c) => c.visivel && !tem.has(c.id));

  const contagem = new Map<string, number>();
  meus.forEach((c) => contagem.set(c.area, (contagem.get(c.area) ?? 0) + 1));
  const ordemArea = [...contagem.keys()].sort((a, b) => (contagem.get(b)! - contagem.get(a)!));
  const pesoArea = (c: Curso) => {
    const i = ordemArea.indexOf(c.area);
    return i < 0 ? 100 : i;
  };

  const pos = new Map(procurados.map((id, i) => [id, i]));
  const nota = (c: Curso) => (c.destaque ? -1000 : 0) + (pos.get(c.id) ?? 500);
  return [...livres]
    .sort((a, b) => pesoArea(a) - pesoArea(b) || nota(a) - nota(b) || a.nome.localeCompare(b.nome, "pt-BR"))
    .slice(0, qtd);
}
