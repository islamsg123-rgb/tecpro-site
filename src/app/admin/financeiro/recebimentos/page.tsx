import type { Metadata } from "next";
import Link from "next/link";
import { exigirAdmin } from "@/lib/admin";
import { formatarPreco } from "@/lib/formatar";
import { cobrancasParaRelatorio, mesDoPagamento, nomeMes } from "@/lib/painel-resumo";
import { TabelaVendas } from "@/components/admin/TabelaVendas";
import { Numero, Titulo, Vazio } from "@/components/admin/Blocos";
import type { Cobranca } from "@/lib/pagamentos/tipos";
import { BotaoExportar } from "@/components/admin/BotaoExportar";
import { financasDaVenda, obterTaxas } from "@/lib/taxas";

export const metadata: Metadata = { title: "Extrato de vendas" };
export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ mes?: string; forma?: string; situacao?: string; tipo?: string; busca?: string; aba?: string }> };

type Aba = "aprovadas" | "pendentes" | "naopagas" | "reembolsadas" | "todas";
const ABAS: { id: Aba; rotulo: string }[] = [
  { id: "aprovadas", rotulo: "Aprovadas" },
  { id: "pendentes", rotulo: "Pendentes" },
  { id: "naopagas", rotulo: "Não pagas" },
  { id: "reembolsadas", rotulo: "Reembolsadas" },
  { id: "todas", rotulo: "Todas" },
];
const SITUACAO_ABA: Record<string, Aba> = { pago: "aprovadas", aguardando: "pendentes", vencido: "naopagas", estornado: "reembolsadas" };

/**
 * Financeiro > Extrato de vendas: cartões no topo (vendas, líquido, reembolsos, cartão) e as vendas em abas
 * (Aprovadas, Pendentes, Não pagas, Reembolsadas, Todas), com busca e filtros.
 */
export default async function Recebimentos({ searchParams }: Props) {
  await exigirAdmin("financeiro");
  const q = await searchParams;
  const { mes = "", forma = "", tipo = "", busca = "" } = q;
  const aba: Aba = (ABAS.some((x) => x.id === q.aba) ? q.aba : SITUACAO_ABA[q.situacao ?? ""] ?? "aprovadas") as Aba;
  const [todas, taxas] = await Promise.all([cobrancasParaRelatorio(), obterTaxas()]);
  const hoje = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
  const termo = busca.trim().toLowerCase();
  // Filtros (menos a aba): servem para os cartões e para contar cada aba.
  const base = todas.filter((c) => {
    if (mes && mesDoPagamento(c) !== mes) return false;
    if (forma && c.forma !== forma) return false;
    if (tipo && c.produto?.tipo !== tipo) return false;
    if (termo && !`${c.cliente ?? ""} ${c.clienteEmail ?? ""} ${c.descricao ?? ""} ${c.id}`.toLowerCase().includes(termo)) return false;
    return true;
  });
  const naAba = (x: Aba, c: Cobranca) =>
    x === "todas" ||
    (x === "aprovadas" && c.situacao === "pago") ||
    (x === "pendentes" && c.situacao === "aguardando" && c.vencimento >= hoje) ||
    (x === "naopagas" && (c.situacao === "vencido" || (c.situacao === "aguardando" && c.vencimento < hoje))) ||
    (x === "reembolsadas" && c.situacao === "estornado");
  const lista = base.filter((c) => naAba(aba, c));
  const meses = Array.from(new Set(todas.map(mesDoPagamento))).sort().reverse();
  const pagas = base.filter((c) => c.situacao === "pago");
  const reemb = base.filter((c) => c.situacao === "estornado");
  const soma = (l: Cobranca[]) => l.reduce((s, c) => s + c.valorCentavos, 0);
  const liquido = pagas.reduce((s, c) => s + financasDaVenda(c, taxas).liquidoCentavos, 0);
  const cartao = pagas.filter((c) => c.forma === "CREDIT_CARD");
  const pctReemb = pagas.length + reemb.length ? (reemb.length / (pagas.length + reemb.length)) * 100 : 0;
  const sel = "rounded-lg border border-slate-200 bg-white px-3 py-2 text-[13px] text-marca-900";
  const filtrosAtivos = Boolean(mes || forma || tipo || busca);
  const linkAba = (x: Aba) => {
    const u = new URLSearchParams(Object.entries({ mes, forma, tipo, busca }).filter(([, v]) => v) as [string, string][]);
    if (x !== "aprovadas") u.set("aba", x);
    const t = u.toString();
    return `/admin/financeiro/recebimentos${t ? `?${t}` : ""}`;
  };

  return (
    <>
      <Titulo acao={<BotaoExportar tipo="vendas" />} descricao="Cada matrícula e cada certificado vendido: forma de pagamento, situação, a taxa do Mercado Pago, quanto fica para a Tecpro e o dia em que o dinheiro cai.">
        Extrato de vendas
      </Titulo>

      <div className="grid gap-4 sm:grid-cols-2">
        <Numero rotulo="Vendas aprovadas" valor={String(pagas.length)} detalhe={formatarPreco(soma(pagas))} cor="verde" dica="Pagamentos confirmados com os filtros escolhidos." />
        <Numero rotulo="Valor líquido" valor={formatarPreco(liquido)} detalhe={`taxas: ${formatarPreco(soma(pagas) - liquido)}`} cor="marca" dica="O que fica para a Tecpro depois das taxas, nas vendas aprovadas." />
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Numero rotulo="Total reembolsado" valor={formatarPreco(soma(reemb))} detalhe={`${reemb.length} ${reemb.length === 1 ? "venda" : "vendas"}`} cor={reemb.length ? "vermelho" : "cinza"} href="/admin/financeiro/reembolsos" dica="Vendas devolvidas ao cliente." />
        <Numero rotulo="Vendas no cartão" valor={formatarPreco(soma(cartao))} detalhe={`${cartao.length} ${cartao.length === 1 ? "venda" : "vendas"}`} cor="marca" dica="Vendas aprovadas no cartão de crédito." />
        <Numero rotulo="Porcentagem de reembolso" valor={`${pctReemb.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`} detalhe="das vendas pagas" cor="cinza" dica="De cada 100 vendas pagas, quantas foram devolvidas." />
        <Numero rotulo="Não pagas" valor={formatarPreco(soma(base.filter((c) => naAba("naopagas", c))))} detalhe="Pix e boletos vencidos" href="/admin/financeiro/devedores" cor="laranja" dica="Pix e boletos que passaram do prazo. Veja em Recuperar vendas." />
      </div>

      <section className="mt-6 rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <nav aria-label="Situação das vendas" className="flex gap-1 overflow-x-auto border-b border-slate-100 px-4">
          {ABAS.map((x) => {
            const n = base.filter((c) => naAba(x.id, c)).length;
            return (
              <Link
                key={x.id}
                href={linkAba(x.id)}
                aria-current={aba === x.id ? "page" : undefined}
                className={`-mb-px flex items-center gap-2 whitespace-nowrap border-b-2 px-3 py-3.5 text-sm font-semibold ${aba === x.id ? "border-marca-900 text-marca-900" : "border-transparent text-slate-500 hover:text-marca-900"}`}
              >
                {x.rotulo}
                <span className={`rounded-full px-2 py-0.5 text-[11px] ${aba === x.id ? "bg-marca-900 text-white" : "bg-slate-100 text-slate-500"}`}>{n}</span>
              </Link>
            );
          })}
        </nav>
        <form className="flex flex-wrap items-center gap-2 p-4">
          {aba !== "aprovadas" && <input type="hidden" name="aba" value={aba} />}
          <label className="relative min-w-0 flex-1 sm:max-w-xs">
            <span className="sr-only">Pesquisar</span>
            <svg viewBox="0 0 24 24" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
            <input name="busca" defaultValue={busca} placeholder="Pesquisar nome, e-mail ou curso" className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-[13px]" />
          </label>
          <select name="mes" defaultValue={mes} className={sel} aria-label="Mês">
            <option value="">Todos os meses</option>
            {meses.map((m) => <option key={m} value={m}>{nomeMes(m)}</option>)}
          </select>
          <select name="tipo" defaultValue={tipo} className={sel} aria-label="Tipo">
            <option value="">Matrículas e certificados</option>
            <option value="curso">Só matrículas</option>
            <option value="certificado">Só certificados</option>
          </select>
          <select name="forma" defaultValue={forma} className={sel} aria-label="Forma">
            <option value="">Todas as formas</option>
            <option value="PIX">Pix</option>
            <option value="CREDIT_CARD">Cartão</option>
            <option value="BOLETO">Boleto</option>
          </select>
          <button className="rounded-lg bg-marca-900 px-4 py-2 text-[13px] font-semibold text-white">Filtrar</button>
          {filtrosAtivos && <Link href={linkAba(aba).split("?")[0] + (aba !== "aprovadas" ? `?aba=${aba}` : "")} className="px-2 text-[13px] text-slate-500 underline">limpar</Link>}
        </form>
      </section>

      <div className="mt-4">
        {lista.length ? <TabelaVendas vendas={lista} taxas={taxas} /> : <Vazio>Nenhuma venda nesta aba com esses filtros.</Vazio>}
      </div>
    </>
  );
}
