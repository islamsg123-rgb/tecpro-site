/**
 * Escolha de período do painel (Hoje, Ontem, Últimos 7 dias, Últimos 30 dias ou datas escolhidas),
 * sempre pelo calendário de Brasília/Belém.
 */
export type Periodo = "hoje" | "ontem" | "7dias" | "30dias" | "personalizado";

export const diaBR = (d: Date | string | number = Date.now()) => new Date(d).toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
export const somaDias = (dia: string, n: number) => {
  const d = new Date(`${dia}T12:00:00-03:00`);
  d.setDate(d.getDate() + n);
  return diaBR(d);
};
export const dataCurtaDia = (dia: string) => new Date(`${dia}T12:00:00-03:00`).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" });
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
  else if (q.periodo === "personalizado" && (ehDia(q.de) || ehDia(q.ate))) {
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
