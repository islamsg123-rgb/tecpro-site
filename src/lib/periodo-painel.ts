/**
 * Escolha de período do painel (Hoje, Ontem, Últimos 7 dias, Últimos 30 dias ou datas escolhidas),
 * sempre pelo calendário de Brasília/Belém.
 */
export type Periodo = "hoje" | "ontem" | "7dias" | "30dias" | "mes" | "mespassado" | "personalizado";

import { diaBR } from "./dias";
export { diaBR };
export const somaDias = (dia: string, n: number) => {
  const d = new Date(`${dia}T12:00:00-03:00`);
  d.setDate(d.getDate() + n);
  return diaBR(d);
};
export const dataCurtaDia = (dia: string) => `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;
export const nomeDia = (dia: string) => new Date(`${dia}T12:00:00-03:00`).toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", timeZone: "America/Sao_Paulo" }).replace(".", "");
export const diasEntre = (de: string, ate: string) => Math.round((Date.parse(`${ate}T12:00:00Z`) - Date.parse(`${de}T12:00:00Z`)) / 86400000) + 1;
const ehDia = (v?: string) => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T12:00:00Z`));
/** Meia-noite de Brasília do dia (ISO), para consultar o banco. */
export const inicioDoDia = (dia: string) => new Date(`${dia}T00:00:00-03:00`).toISOString();

export const OPCOES_PERIODO: { id: Periodo; rotulo: string }[] = [
  { id: "hoje", rotulo: "Hoje" },
  { id: "ontem", rotulo: "Ontem" },
  { id: "7dias", rotulo: "Últimos 7 dias" },
  { id: "30dias", rotulo: "Últimos 30 dias" },
];

/** Financeiro: períodos de dinheiro (inclui o mês corrente e o mês passado). */
export const OPCOES_FINANCEIRO: { id: Periodo; rotulo: string }[] = [
  { id: "hoje", rotulo: "Hoje" },
  { id: "ontem", rotulo: "Ontem" },
  { id: "7dias", rotulo: "Últimos 7 dias" },
  { id: "mes", rotulo: "Este mês" },
  { id: "mespassado", rotulo: "Mês passado" },
];

const ultimoDiaDoMes = (mes: string) => {
  const [a, m] = mes.split("-").map(Number);
  return `${mes}-${String(new Date(Date.UTC(a, m, 0)).getUTCDate()).padStart(2, "0")}`;
};
const mesAntes = (mes: string) => {
  const [a, m] = mes.split("-").map(Number);
  return new Date(Date.UTC(a, m - 2, 15)).toISOString().slice(0, 7);
};
export const nomeDoMesLongo = (mes: string) =>
  new Date(`${mes}-15T12:00:00-03:00`).toLocaleDateString("pt-BR", { month: "long", timeZone: "America/Sao_Paulo" });

export interface PeriodoLido {
  periodo: Periodo;
  de: string;
  ate: string;
  /** "hoje", "ontem", "nos últimos 7 dias"... para frases */
  nome: string;
  titulo: string;
  /** Período anterior do mesmo tamanho, para comparar */
  antDe: string;
  antAte: string;
  nomeAnterior: string;
}

export function lerPeriodo(q: { periodo?: string; de?: string; ate?: string }, hoje = diaBR()): PeriodoLido {
  const ontem = somaDias(hoje, -1);
  let r: Omit<PeriodoLido, "antDe" | "antAte" | "nomeAnterior">;
  if (q.periodo === "ontem") r = { periodo: "ontem", de: ontem, ate: ontem, nome: "ontem", titulo: "Ontem" };
  else if (q.periodo === "7dias") r = { periodo: "7dias", de: somaDias(hoje, -6), ate: hoje, nome: "nos últimos 7 dias", titulo: "Últimos 7 dias" };
  else if (q.periodo === "30dias") r = { periodo: "30dias", de: somaDias(hoje, -29), ate: hoje, nome: "nos últimos 30 dias", titulo: "Últimos 30 dias" };
  else if (q.periodo === "mes" || q.periodo === "mespassado") {
    // Este mês: do dia 1 até hoje, comparado com os mesmos dias do mês anterior.
    // Mês passado: o mês inteiro, comparado com o mês inteiro anterior a ele.
    const mes = q.periodo === "mes" ? hoje.slice(0, 7) : mesAntes(hoje.slice(0, 7));
    const ant = mesAntes(mes);
    const de = `${mes}-01`;
    const ate = q.periodo === "mes" ? hoje : ultimoDiaDoMes(mes);
    const diaFinal = Math.min(Number(ate.slice(8)), Number(ultimoDiaDoMes(ant).slice(8)));
    const antAte = q.periodo === "mes" ? `${ant}-${String(diaFinal).padStart(2, "0")}` : ultimoDiaDoMes(ant);
    const nomeMes = nomeDoMesLongo(mes);
    const nomeAnt = nomeDoMesLongo(ant);
    return {
      periodo: q.periodo, de, ate, nome: q.periodo === "mes" ? "neste mês" : `em ${nomeMes}`,
      titulo: nomeMes.charAt(0).toUpperCase() + nomeMes.slice(1),
      antDe: `${ant}-01`, antAte, nomeAnterior: q.periodo === "mes" ? `mesmos dias de ${nomeAnt}` : nomeAnt,
    };
  } else if (q.periodo === "personalizado" && (ehDia(q.de) || ehDia(q.ate))) {
    let de = ehDia(q.de) ? q.de! : q.ate!;
    let ate = ehDia(q.ate) ? q.ate! : q.de!;
    if (de > ate) [de, ate] = [ate, de];
    if (ate > hoje) ate = hoje;
    if (de > hoje) de = hoje;
    // No máximo 1 ano, para a consulta não ficar pesada.
    if (diasEntre(de, ate) > 366) de = somaDias(ate, -365);
    const titulo = de === ate ? dataCurtaDia(de) : `${dataCurtaDia(de)} a ${dataCurtaDia(ate)}`;
    r = { periodo: "personalizado", de, ate, nome: de === ate ? `em ${dataCurtaDia(de)}` : `de ${titulo}`, titulo };
  } else r = { periodo: "hoje", de: hoje, ate: hoje, nome: "hoje", titulo: "Hoje" };
  const qtd = diasEntre(r.de, r.ate);
  const antDe = somaDias(r.de, -qtd);
  const antAte = somaDias(r.de, -1);
  const nomeAnterior = r.periodo === "hoje" ? "ontem" : r.periodo === "ontem" ? "anteontem" : qtd === 1 ? `dia ${dataCurtaDia(antDe)}` : `${dataCurtaDia(antDe)} a ${dataCurtaDia(antAte)}`;
  return { ...r, antDe, antAte, nomeAnterior };
}

/**
 * Quando o período termina hoje, o dia de hoje ainda não acabou. Para a comparação ser justa,
 * o período anterior é cortado no mesmo horário: hoje às 11:32 compara com ontem até 11:32.
 * Devolve o instante do corte (no último dia do período anterior) e a hora "HH:MM",
 * ou null quando o período já terminou (ontem, mês passado, datas antigas).
 */
export function corteMesmoHorario(p: PeriodoLido, hoje = diaBR(), agora = Date.now()): { ate: number; hora: string } | null {
  if (p.ate !== hoje) return null;
  const hhmmss = new Date(agora - 3 * 3_600_000).toISOString().slice(11, 19);
  return { ate: Date.parse(`${p.antAte}T${hhmmss}-03:00`), hora: hhmmss.slice(0, 5) };
}

/** Texto da etiqueta de comparação: "vs ontem até 11:32", "vs mesmos dias de novembro até 11:32"... */
export function textoComparacao(p: PeriodoLido, corte: { hora: string } | null): string {
  const base = p.periodo === "hoje" ? "vs ontem" : p.periodo === "ontem" ? "vs anteontem" : p.periodo === "mes" ? "vs mês passado" : p.periodo === "mespassado" ? "vs mês anterior" : "vs período anterior";
  return corte ? `${base} até ${corte.hora}` : base;
}
