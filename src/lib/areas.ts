/**
 * Áreas da loja (Saúde, Beleza, Indústria...).
 * A Escola Avançada manda só 5 categorias largas ("Diversas Áreas" junta saúde, beleza, solda...).
 * Aqui o site separa os cursos em áreas que o aluno reconhece, pelo nome do curso.
 * Curso novo que não bater com nenhuma palavra cai na área da categoria da Escola Avançada.
 */

export const AREAS = [
  "Saúde",
  "Beleza e Estética",
  "Indústria e Segurança",
  "Administração e Negócios",
  "Informática e Tecnologia",
  "Educação",
  "ENEM e Preparatórios",
  "Idiomas",
] as const;

export type Area = (typeof AREAS)[number];

const semAcento = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Palavras do nome do curso que decidem a área (a primeira regra que bater vale). */
const REGRAS: [RegExp, Area][] = [
  [/necropsia|radiologia|socorrista|veterinari|analises clinicas|saude|cuidador|farmacia|enfermagem|hospitalar/, "Saúde"],
  [/massagem|cilios|sobrancelha|maquiagem|manicure|pedicure|barbeiro|cabelo|estetica|unha/, "Beleza e Estética"],
  [/empilhadeira|eletricista|\bnr-?\d|solda|carregadeira|retroescavadeira|treinamento basico operacional|energia solar|ponte rolante|mecanic/, "Indústria e Segurança"],
  [/creche|mediador escolar|pedagog|teologia/, "Educação"],
  [/frentista|fiscal de loja|operador de caixa|portaria|corretor|hotelaria/, "Administração e Negócios"],
];

const PELA_CATEGORIA: Record<string, Area> = {
  administrativo: "Administração e Negócios",
  "informatica e tecnologia": "Informática e Tecnologia",
  informatica: "Informática e Tecnologia",
  tecnologia: "Informática e Tecnologia",
  preparatorios: "ENEM e Preparatórios",
  idiomas: "Idiomas",
  negocios: "Administração e Negócios",
  design: "Informática e Tecnologia",
};

export function areaDoCurso(nome: string, categoria: string): Area {
  const n = semAcento(nome);
  for (const [r, area] of REGRAS) if (r.test(n)) return area;
  return PELA_CATEGORIA[semAcento(categoria).trim()] ?? "Administração e Negócios";
}
