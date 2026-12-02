import "server-only";
import todas from "@/data/conteudo-escola/provas.json";

/**
 * Provas (perguntas + gabarito) lidas da página "Gabarito das provas" do painel da Escola Avançada.
 * Organizadas por nome do curso; dentro do curso, por título da aula (t) ou pelo número da aula (n).
 * O gabarito nunca vai para o navegador: a correção é feita no servidor.
 */
type Pergunta = [pergunta: string, alternativas: string[], correta: number];
type ProvasCurso = { t: Record<string, Pergunta[]>; n: Record<string, Pergunta[]> };

const PROVAS = todas as unknown as Record<string, ProvasCurso>;

const norm = (t: string) =>
  t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const semNumero = (t: string) => norm(t).replace(/^(aula |prova |atividade )?\d+\s*/, "").trim();

function perguntasDaAula(cursoNome: string, posicao: number, titulo: string): Pergunta[] {
  const p = PROVAS[norm(cursoNome)];
  if (!p) return [];
  return p.t[semNumero(titulo)] ?? p.t[norm(titulo)] ?? p.n[String(posicao + 1)] ?? [];
}

/** Perguntas sem o gabarito, para mostrar ao aluno. */
export interface PerguntaPublica {
  pergunta: string;
  alternativas: string[];
}

export function provaDaAula(cursoNome: string, posicao: number, titulo: string): PerguntaPublica[] {
  return perguntasDaAula(cursoNome, posicao, titulo).map(([pergunta, alternativas]) => ({
    pergunta,
    alternativas: alternativas.filter((a) => a && a.trim()),
  }));
}

/**
 * Nota mínima: provas curtas (de cada aula) exigem acertar todas; provas longas
 * (mais de 10 perguntas, as provas finais) passam com 70%. Decisão do Islam em 2026-11-29.
 */
export const LIMITE_PROVA_LONGA = 10;
export const PCT_MINIMO_PROVA_LONGA = 0.7;
export function minimoParaAprovar(total: number): number {
  return total > LIMITE_PROVA_LONGA ? Math.ceil(PCT_MINIMO_PROVA_LONGA * total) : total;
}

export interface ResultadoProva {
  acertos: number;
  total: number;
  /** Quantos acertos precisa para passar. */
  minimo: number;
  aprovado: boolean;
  /** Índice da alternativa certa de cada pergunta (só depois de enviar). */
  corretas: number[];
  respostas: number[];
}

/** O que a correção devolve para a tela: o resultado, ou um aviso de falha com as respostas marcadas. */
export type EstadoProva = ResultadoProva | { erro: string; respostas: number[] } | null;

export function corrigir(cursoNome: string, posicao: number, titulo: string, respostas: number[]): ResultadoProva | null {
  const ps = perguntasDaAula(cursoNome, posicao, titulo);
  if (!ps.length) return null;
  // Algumas provas da Escola Avançada repetem o texto da alternativa certa em duas letras.
  // Quem marcou a cópia com o mesmo texto também acertou.
  const corretas = ps.map(([, alts, c], i) => {
    const visiveis = alts.filter((a) => a && a.trim());
    const certa = alts[c]?.trim().toLowerCase();
    const r = respostas[i];
    if (certa && r >= 0 && visiveis[r]?.trim().toLowerCase() === certa) return r;
    // índice relativo às alternativas não vazias (as mesmas mostradas ao aluno)
    return alts.slice(0, c).filter((a) => a && a.trim()).length;
  });
  const acertos = corretas.filter((c, i) => respostas[i] === c).length;
  const minimo = minimoParaAprovar(ps.length);
  return { acertos, total: ps.length, minimo, aprovado: acertos >= minimo, corretas, respostas };
}
