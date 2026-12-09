import { redirect } from "next/navigation";

/**
 * O antigo "Resumo do mês" foi juntado com "Vendas por período" (botões Este mês e Mês passado,
 * formas de pagamento e o gráfico mês a mês). Quem abrir o endereço antigo vai para lá.
 */
export default async function Financeiro({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const { mes } = await searchParams;
  const atual = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" }).slice(0, 7);
  if (mes && /^\d{4}-\d{2}$/.test(mes) && mes !== atual) {
    const [a, m] = mes.split("-").map(Number);
    const fim = new Date(Date.UTC(a, m, 0)).toISOString().slice(0, 10);
    redirect(`/admin/financeiro/hoje?periodo=personalizado&de=${mes}-01&ate=${fim}`);
  }
  redirect("/admin/financeiro/hoje?periodo=mes");
}
