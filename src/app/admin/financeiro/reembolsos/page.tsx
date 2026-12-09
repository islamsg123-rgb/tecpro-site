import type { Metadata } from "next";
import Link from "next/link";
import { exigirAdmin } from "@/lib/admin";
import { formatarPreco } from "@/lib/formatar";
import { cobrancasParaRelatorio } from "@/lib/painel-resumo";
import { eIdMercadoPago, pedidoMp } from "@/lib/pagamentos/mercadopago";
import { Caixa, Numero, Titulo, Vazio } from "@/components/admin/Blocos";
import { nomeForma } from "@/components/admin/EtiquetaSituacao";
import { Itens, Recolhivel } from "@/components/ListaRecolhida";
import type { Cobranca } from "@/lib/pagamentos/tipos";
import { dataCurtaDia, diaBR } from "@/lib/periodo-painel";

export const metadata: Metadata = { title: "Reembolsos" };
export const dynamic = "force-dynamic";

type Json = Record<string, unknown>;

/** O que o Mercado Pago diz sobre a devolução, em português. */
function tipoDevolucao(o: Json | null): string {
  if (!o) return "Devolvido";
  const pags = ((o.transactions as Json | undefined)?.payments as Json[] | undefined) ?? [];
  const p = pags[0] ?? {};
  const st = `${String(p.status ?? "")} ${String(p.status_detail ?? "")} ${String(o.status_detail ?? "")}`;
  if (/charged_back|chargeback/.test(st)) return "Contestação no cartão (o cliente pediu ao banco)";
  if (/partially_refunded/.test(st)) return "Devolvido em parte";
  if (/in_mediation|dispute/.test(st)) return "Em disputa no Mercado Pago";
  return "Devolvido pelo Mercado Pago";
}

/**
 * Financeiro > Reembolsos: tudo o que foi devolvido ao cliente (estornos e contestações no cartão).
 * A devolução em si é feita no Mercado Pago; aqui ela aparece sozinha, com o tipo de devolução.
 */
export default async function Reembolsos() {
  await exigirAdmin("financeiro");
  const hoje = diaBR();
  const mes = hoje.slice(0, 7);
  const cobrancas = await cobrancasParaRelatorio().catch(() => [] as Cobranca[]);
  const devolvidas = cobrancas
    .filter((c) => c.situacao === "estornado")
    .sort((a, b) => String(b.pagoEm ?? b.criadoEm ?? "").localeCompare(String(a.pagoEm ?? a.criadoEm ?? "")));
  const pagas = cobrancas.filter((c) => c.situacao === "pago" || c.situacao === "estornado");
  const quando = (c: Cobranca) => String(c.pagoEm ?? c.criadoEm ?? "").slice(0, 10);
  const doMes = devolvidas.filter((c) => quando(c).startsWith(mes));
  const soma = (l: Cobranca[]) => l.reduce((s, c) => s + c.valorCentavos, 0);

  // O tipo de devolução vem do Mercado Pago (só das 30 mais recentes, para a tela abrir rápido).
  const tipos = new Map<string, string>();
  await Promise.all(
    devolvidas.slice(0, 30).map(async (c) => {
      if (!eIdMercadoPago(c.id)) return;
      const o = await Promise.race([pedidoMp(c.id).catch(() => null), new Promise<null>((r) => setTimeout(() => r(null), 4000))]);
      tipos.set(c.id, tipoDevolucao(o as Json | null));
    }),
  );

  return (
    <>
      <Titulo descricao="Tudo o que foi devolvido ao cliente: devoluções feitas no Mercado Pago e contestações no cartão. A devolução é feita no app ou no site do Mercado Pago; aqui ela aparece sozinha.">
        Reembolsos
      </Titulo>

      <div className="grid gap-4 sm:grid-cols-3">
        <Numero rotulo="Devolvido neste mês" valor={formatarPreco(soma(doMes))} detalhe={`${doMes.length} ${doMes.length === 1 ? "venda" : "vendas"}`} cor={doMes.length ? "vermelho" : "cinza"} dica="Soma das vendas deste mês que foram devolvidas ao cliente." />
        <Numero rotulo="Devolvido desde o começo" valor={formatarPreco(soma(devolvidas))} detalhe={`${devolvidas.length} ${devolvidas.length === 1 ? "venda" : "vendas"}`} cor="cinza" dica="Tudo o que já foi devolvido desde que o site começou a vender." />
        <Numero rotulo="Taxa de devolução" valor={pagas.length ? `${((devolvidas.length / pagas.length) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%` : "—"} detalhe="das vendas pagas" cor="cinza" dica="De cada 100 vendas pagas, quantas foram devolvidas. Quanto menor, melhor." />
      </div>

      <Caixa titulo="Vendas devolvidas" className="mt-6">
        {!devolvidas.length ? (
          <Vazio>Nenhuma devolução até agora.</Vazio>
        ) : (
          <Recolhivel total={devolvidas.length}>
            <ul className="divide-y divide-slate-100 text-sm"><Itens>
              {devolvidas.map((c) => {
                const nome = (c.cliente ?? "").split(" · ")[0] || c.clienteEmail || "Cliente";
                return (
                  <li key={c.id} className="flex flex-wrap items-center gap-3 py-3">
                    <span className="w-14 shrink-0 font-mono text-xs text-slate-500">{quando(c) ? dataCurtaDia(quando(c)) : "—"}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold text-marca-900">
                        {c.clienteEmail ? <Link href={`/admin/alunos/ficha?email=${encodeURIComponent(c.clienteEmail)}`} className="hover:underline">{nome}</Link> : nome}
                      </span>
                      <span className="block truncate text-xs text-slate-500">{c.descricao} · {nomeForma[c.forma] ?? c.forma}</span>
                    </span>
                    <span className="shrink-0 rounded-full bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700">{tipos.get(c.id) ?? "Devolvido"}</span>
                    <span className="w-24 shrink-0 text-right font-semibold text-marca-900">{formatarPreco(c.valorCentavos)}</span>
                  </li>
                );
              })}
            </Itens></ul>
          </Recolhivel>
        )}
        <p className="mt-3 text-xs text-slate-500">A data é a do pagamento original. O Mercado Pago não informa o motivo escrito pelo cliente, só o tipo de devolução.</p>
      </Caixa>
    </>
  );
}
