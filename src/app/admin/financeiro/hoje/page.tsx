import type { Metadata } from "next";
import Link from "next/link";
import { exigirAdmin } from "@/lib/admin";
import { formatarPreco } from "@/lib/formatar";
import { cobrancasParaRelatorio } from "@/lib/painel-resumo";
import { listarVendasRegistradas } from "@/lib/dados/avisos-venda";
import { detalheOrigem } from "@/lib/origem";
import { financasDaVenda, obterTaxas } from "@/lib/taxas";
import { nomeForma } from "@/components/admin/EtiquetaSituacao";
import { Caixa, Numero, Titulo, Vazio } from "@/components/admin/Blocos";
import type { Cobranca } from "@/lib/pagamentos/tipos";
import { Itens, Recolhivel } from "@/components/ListaRecolhida";

export const metadata: Metadata = { title: "Vendas por período" };
export const dynamic = "force-dynamic";

const diaBR = (d: Date) => d.toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
const somaDias = (dia: string, n: number) => {
  const d = new Date(`${dia}T12:00:00-03:00`);
  d.setDate(d.getDate() + n);
  return diaBR(d);
};
const nomeDia = (dia: string) => new Date(`${dia}T12:00:00-03:00`).toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", timeZone: "America/Sao_Paulo" }).replace(".", "");
const dataCurta = (dia: string) => new Date(`${dia}T12:00:00-03:00`).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" });
const diasEntre = (de: string, ate: string) => Math.round((Date.parse(`${ate}T12:00:00Z`) - Date.parse(`${de}T12:00:00Z`)) / 86400000) + 1;
const ehDia = (v?: string) => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T12:00:00Z`));

type Periodo = "hoje" | "ontem" | "7dias" | "personalizado";
type Props = { searchParams: Promise<{ periodo?: string; de?: string; ate?: string }> };

const OPCOES: { id: Periodo; rotulo: string }[] = [
  { id: "hoje", rotulo: "Hoje" },
  { id: "ontem", rotulo: "Ontem" },
  { id: "7dias", rotulo: "Últimos 7 dias" },
];

/** Descobre o primeiro e o último dia do período escolhido (no horário de Brasília/Belém). */
function lerPeriodo(q: { periodo?: string; de?: string; ate?: string }, hoje: string) {
  const ontem = somaDias(hoje, -1);
  if (q.periodo === "ontem") return { periodo: "ontem" as Periodo, de: ontem, ate: ontem, nome: "ontem", titulo: "Ontem" };
  if (q.periodo === "7dias") return { periodo: "7dias" as Periodo, de: somaDias(hoje, -6), ate: hoje, nome: "nos últimos 7 dias", titulo: "Últimos 7 dias" };
  if (q.periodo === "personalizado" && (ehDia(q.de) || ehDia(q.ate))) {
    let de = ehDia(q.de) ? q.de! : q.ate!;
    let ate = ehDia(q.ate) ? q.ate! : q.de!;
    if (de > ate) [de, ate] = [ate, de];
    if (ate > hoje) ate = hoje;
    if (de > hoje) de = hoje;
    const titulo = de === ate ? dataCurta(de) : `${dataCurta(de)} a ${dataCurta(ate)}`;
    return { periodo: "personalizado" as Periodo, de, ate, nome: de === ate ? `em ${dataCurta(de)}` : `de ${titulo}`, titulo };
  }
  return { periodo: "hoje" as Periodo, de: hoje, ate: hoje, nome: "hoje", titulo: "Hoje" };
}

/**
 * Financeiro > Hoje: a primeira tela do dinheiro. Quanto vendeu, quanto fica para a Tecpro,
 * a comparação com o período anterior, cada venda (com horário e de onde veio) e o que vai cair na conta.
 * No topo dá para trocar o período: Hoje, Ontem, Últimos 7 dias ou datas escolhidas (de/até).
 */
export default async function Hoje({ searchParams }: Props) {
  await exigirAdmin("financeiro");
  const hoje = diaBR(new Date());
  const p = lerPeriodo(await searchParams, hoje);
  const umDia = p.de === p.ate;
  const qtdDias = diasEntre(p.de, p.ate);
  // Período anterior do mesmo tamanho, para comparar (hoje x ontem, ontem x anteontem, 7 dias x 7 dias antes).
  const antDe = somaDias(p.de, -qtdDias);
  const antAte = somaDias(p.de, -1);
  const nomeAnterior = p.periodo === "hoje" ? "ontem" : p.periodo === "ontem" ? "anteontem" : umDia ? `dia ${dataCurta(antDe)}` : `${dataCurta(antDe)} a ${dataCurta(antAte)}`;

  const [cobrancas, taxas, registros] = await Promise.all([
    cobrancasParaRelatorio().catch(() => [] as Cobranca[]),
    obterTaxas(),
    listarVendasRegistradas(new Date(`${somaDias(p.de, -1)}T00:00:00-03:00`).toISOString()).catch(() => []),
  ]);
  const registro = new Map(registros.map((r) => [r.cobrancaId, r]));
  const pagas = cobrancas.filter((c) => c.situacao === "pago");
  const diaPago = (c: Cobranca) => (c.pagoEm ?? "").slice(0, 10);
  const doDia = (d: string) => pagas.filter((c) => diaPago(c) === d);
  const entre = (de: string, ate: string) => pagas.filter((c) => diaPago(c) >= de && diaPago(c) <= ate);
  const soma = (l: Cobranca[]) => l.reduce((s, c) => s + c.valorCentavos, 0);

  const vendas = entre(p.de, p.ate).sort((a, b) =>
    (registro.get(b.id)?.em ?? diaPago(b)).localeCompare(registro.get(a.id)?.em ?? diaPago(a)),
  );
  const total = soma(vendas);
  const totalAnterior = soma(entre(antDe, antAte));
  const fin = vendas.map((c) => financasDaVenda(c, taxas));
  const liquido = fin.reduce((s, f) => s + f.liquidoCentavos, 0);
  const algumEstimado = fin.some((f) => f.estimado);
  const variacao = totalAnterior ? Math.round(((total - totalAnterior) / totalAnterior) * 100) : null;
  const pendentes = cobrancas.filter((c) => {
    const d = String(c.criadoEm ?? "").slice(0, 10);
    return c.situacao === "aguardando" && d >= p.de && d <= p.ate;
  });

  // Gráfico dia a dia: num dia só, mostra a semana que termina nele; num período, cada dia do período
  // (até 31 dias; acima disso, junta por mês para as barras não ficarem fininhas).
  const porMes = qtdDias > 31;
  const barras = umDia
    ? Array.from({ length: 7 }, (_, i) => somaDias(p.ate, i - 6)).map((d) => ({ chave: d, rotulo: nomeDia(d), centavos: soma(doDia(d)), qtd: doDia(d).length, destaque: d === p.ate }))
    : porMes
      ? [...new Set(Array.from({ length: qtdDias }, (_, i) => somaDias(p.de, i).slice(0, 7)))].map((m) => {
          const l = vendas.filter((c) => diaPago(c).startsWith(m));
          return { chave: m, rotulo: new Date(`${m}-15T12:00:00-03:00`).toLocaleDateString("pt-BR", { month: "short", timeZone: "America/Sao_Paulo" }).replace(".", ""), centavos: soma(l), qtd: l.length, destaque: false };
        })
      : Array.from({ length: qtdDias }, (_, i) => somaDias(p.de, i)).map((d) => ({ chave: d, rotulo: qtdDias > 7 ? d.slice(8) : nomeDia(d), centavos: soma(doDia(d)), qtd: doDia(d).length, destaque: d === hoje }));
  const maxBarra = Math.max(1, ...barras.map((s) => s.centavos));
  const tituloGrafico = umDia ? (p.ate === hoje ? "Últimos 7 dias" : `7 dias até ${dataCurta(p.ate)}`) : porMes ? "Mês a mês no período" : "Dia a dia no período";

  // Dinheiro que ainda vai ficar disponível (cartão segura alguns dias, conforme o plano do Mercado Pago).
  const aCair = new Map<string, number>();
  for (const c of pagas) {
    const f = financasDaVenda(c, taxas);
    if (f.liberaEm && f.liberaEm > hoje) aCair.set(f.liberaEm, (aCair.get(f.liberaEm) ?? 0) + f.liquidoCentavos);
  }
  const proximos = [...aCair].sort(([a], [b]) => a.localeCompare(b)).slice(0, 8);

  return (
    <>
      <Titulo descricao="Quanto entrou, quanto fica para a Tecpro depois das taxas e cada venda com o horário e de onde a pessoa veio. Escolha o período logo abaixo. A página se atualiza ao abrir; o aviso com som avisa quando entrar venda nova.">
        {p.titulo}
      </Titulo>

      <div className="mb-6 flex flex-wrap items-start gap-2 text-sm">
        {OPCOES.map((o) => (
          <Link
            key={o.id}
            href={o.id === "hoje" ? "/admin/financeiro/hoje" : `/admin/financeiro/hoje?periodo=${o.id}`}
            aria-current={p.periodo === o.id ? "page" : undefined}
            className={`rounded-full border px-4 py-2 font-semibold ${p.periodo === o.id ? "border-marca-900 bg-marca-900 text-white" : "border-slate-300 bg-white text-marca-900 hover:border-marca-900"}`}
          >
            {o.rotulo}
          </Link>
        ))}
        <details open={p.periodo === "personalizado"} className="group basis-full sm:basis-auto">
          <summary className={`inline-flex cursor-pointer list-none items-center gap-1.5 rounded-full border px-4 py-2 font-semibold [&::-webkit-details-marker]:hidden ${p.periodo === "personalizado" ? "border-marca-900 bg-marca-900 text-white" : "border-slate-300 bg-white text-marca-900 hover:border-marca-900"}`}>
            Escolher datas
            <span aria-hidden className="inline-block transition-transform group-open:rotate-180">▾</span>
          </summary>
          <form action="/admin/financeiro/hoje" className="mt-2 flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-4">
            <input type="hidden" name="periodo" value="personalizado" />
            <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600">
              De
              <input type="date" name="de" required max={hoje} defaultValue={p.de} className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-marca-900" />
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600">
              Até
              <input type="date" name="ate" required max={hoje} defaultValue={p.ate} className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-marca-900" />
            </label>
            <button className="rounded-full bg-laranja-500 px-5 py-2 text-sm font-semibold text-white hover:bg-laranja-600">Ver período</button>
          </form>
        </details>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Numero rotulo={`Vendido ${p.nome}`} valor={formatarPreco(total)} detalhe={`${vendas.length} ${vendas.length === 1 ? "venda" : "vendas"}`} cor="verde" dica={`Soma dos pagamentos confirmados ${p.nome} (cartão aprovado, Pix e boletos pagos).`} />
        <Numero
          rotulo="Fica para a Tecpro"
          valor={formatarPreco(liquido)}
          detalhe={`taxas: ${formatarPreco(total - liquido)}${algumEstimado ? " (estimadas)" : ""}`}
          dica="O que sobra depois das taxas do Mercado Pago. Quando o Mercado Pago ainda não informou a taxa exata, usamos a estimativa de Financeiro > Taxas e prazos."
        />
        <Numero
          rotulo={`Comparado a ${nomeAnterior}`}
          valor={variacao === null ? "—" : `${variacao >= 0 ? "+" : ""}${variacao}%`}
          detalhe={`${nomeAnterior}: ${formatarPreco(totalAnterior)}`}
          cor={variacao !== null && variacao < 0 ? "vermelho" : "laranja"}
          dica={p.periodo === "hoje" ? "Diferença entre o que entrou hoje até agora e o dia de ontem inteiro." : "Diferença entre o período escolhido e o mesmo número de dias logo antes dele."}
        />
        <Numero
          rotulo={p.periodo === "hoje" ? "Pix e boletos de hoje esperando" : "Pix e boletos esperando"}
          valor={formatarPreco(soma(pendentes))}
          detalhe={`${pendentes.length} gerados ${p.nome} e ainda não pagos`}
          href="/admin/financeiro/devedores"
          cor="cinza"
          dica="Pessoas que geraram Pix ou boleto no período e ainda não pagaram (e ainda estão no prazo). Se passar do prazo, aparecem em Recuperar vendas."
        />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Caixa titulo={p.periodo === "hoje" ? "Vendas de hoje" : p.periodo === "ontem" ? "Vendas de ontem" : "Vendas do período"} className="lg:col-span-2" acao={<Link href="/admin/financeiro/recebimentos" className="text-sm font-semibold text-marca-700 hover:underline">Extrato completo →</Link>}>
          {!vendas.length ? (
            <Vazio>{p.periodo === "hoje" ? "Nenhuma venda hoje ainda. Assim que entrar uma, ela aparece aqui (e o painel toca o aviso)." : `Nenhuma venda ${p.nome}.`}</Vazio>
          ) : (
            <Recolhivel total={vendas.length}><ul className="divide-y divide-slate-100"><Itens>
              {vendas.map((c, i) => {
                const r = registro.get(c.id);
                const f = fin[i];
                const hora = r ? new Date(r.em).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" }) : "—";
                return (
                  <li key={c.id} className="flex flex-wrap items-center gap-3 py-3 text-sm">
                    <span className={`${umDia ? "w-12" : "w-14"} shrink-0 font-mono text-xs leading-tight text-slate-500`}>
                      {!umDia && <span className="block font-semibold text-slate-700">{dataCurta(diaPago(c))}</span>}
                      {umDia || r ? hora : ""}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold text-marca-900">
                        {c.clienteEmail ? <Link href={`/admin/alunos/ficha?email=${encodeURIComponent(c.clienteEmail)}`} className="hover:underline">{(c.cliente ?? "").split(" · ")[0] || c.clienteEmail}</Link> : (c.cliente ?? "Cliente")}
                      </span>
                      <span className="block truncate text-xs text-slate-500">
                        {c.descricao} · {nomeForma[c.forma] ?? c.forma} · {detalheOrigem(r?.origem ?? null)}
                      </span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="block font-semibold text-marca-900">{formatarPreco(c.valorCentavos)}</span>
                      <span className="block text-xs text-emerald-700">fica {f.estimado ? "≈ " : ""}{formatarPreco(f.liquidoCentavos)}</span>
                    </span>
                  </li>
                );
              })}
            </Itens></ul></Recolhivel>
          )}
        </Caixa>

        <div className="space-y-6">
          <Caixa titulo={tituloGrafico}>
            <div className={`flex h-36 items-end ${barras.length > 14 ? "gap-0.5" : "gap-2"}`} role="img" aria-label={`Vendas: ${tituloGrafico}`}>
              {barras.map((s) => (
                <div key={s.chave} className="group relative flex h-full min-w-0 flex-1 flex-col justify-end">
                  <div className={`rounded-t-md ${s.destaque ? "bg-emerald-500" : "bg-marca-700/70 group-hover:bg-marca-700"}`} style={{ height: `${Math.max(s.centavos ? 4 : 1, (s.centavos / maxBarra) * 100)}%` }} />
                  <span className="pointer-events-none absolute -top-8 left-1/2 z-10 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-marca-900 px-2 py-1 text-xs text-white group-hover:block">
                    {formatarPreco(s.centavos)} · {s.qtd}
                  </span>
                </div>
              ))}
            </div>
            <div className={`mt-2 flex ${barras.length > 14 ? "gap-0.5" : "gap-2"}`}>
              {barras.map((s, i) => (
                <span key={s.chave} className="min-w-0 flex-1 text-center text-[10px] text-slate-500">
                  {barras.length > 16 && i % 3 !== 0 && i !== barras.length - 1 ? "" : s.rotulo}
                </span>
              ))}
            </div>
          </Caixa>

          <Caixa titulo="Vai cair na conta">
            {!proximos.length ? (
              <p className="text-sm text-slate-500">Nada pendente: o dinheiro das vendas já está disponível no Mercado Pago (ou ainda não houve vendas no cartão).</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {proximos.map(([d, v]) => (
                  <li key={d} className="flex justify-between gap-3">
                    <span className="text-slate-600">{new Date(`${d}T12:00:00-03:00`).toLocaleDateString("pt-BR", { day: "2-digit", month: "short", timeZone: "America/Sao_Paulo" })}</span>
                    <span className="font-semibold text-marca-900">{formatarPreco(v)}</span>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-3 text-xs text-slate-500">
              O prazo depende do plano escolhido no Mercado Pago. Ajuste em <Link href="/admin/financeiro/taxas" className="underline">Taxas e prazos</Link>.
            </p>
          </Caixa>
        </div>
      </div>
    </>
  );
}
