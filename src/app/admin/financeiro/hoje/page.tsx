import type { Metadata } from "next";
import Link from "next/link";
import { exigirAdmin } from "@/lib/admin";
import { formatarPreco } from "@/lib/formatar";
import { cobrancasParaRelatorio, nomeMes } from "@/lib/painel-resumo";
import { listarVendasRegistradas } from "@/lib/dados/avisos-venda";
import { listarRetiradas, type Retirada } from "@/lib/dados/retiradas";
import { detalheOrigem } from "@/lib/origem";
import { financasDaVenda, obterTaxas } from "@/lib/taxas";
import { nomeForma } from "@/components/admin/EtiquetaSituacao";
import { Caixa, Numero, PorForma, Titulo, Vazio } from "@/components/admin/Blocos";
import { BotaoExportar } from "@/components/admin/BotaoExportar";
import { EscolhaPeriodo } from "@/components/admin/EscolhaPeriodo";
import { GraficoTempo } from "@/components/admin/GraficoTempo";
import type { Cobranca } from "@/lib/pagamentos/tipos";
import { Itens, Recolhivel } from "@/components/ListaRecolhida";
import { dataCurtaDia as dataCurta, diaBR, diasEntre, lerPeriodo, nomeDia, OPCOES_FINANCEIRO, somaDias } from "@/lib/periodo-painel";

export const metadata: Metadata = { title: "Vendas por período" };
export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ periodo?: string; de?: string; ate?: string }> };

/** Quantos certificados uma venda representa (pacote de 3 = 3). */
const qtdCertificados = (c: Cobranca) => (c.produto?.tipo === "certificado" ? c.produto.quantidade ?? 1 : 0);

/**
 * Financeiro > Vendas por período: a tela principal do dinheiro. Quanto vendeu, quanto fica para a Tecpro,
 * o lucro (depois de anúncios e despesas lançados em Retiradas), a comparação com o período anterior,
 * cada venda (com horário e de onde veio), o gráfico, as formas de pagamento e o mês a mês.
 * Períodos: Hoje, Ontem, Últimos 7 dias, Este mês, Mês passado ou datas escolhidas (de/até).
 * (Esta tela também substitui o antigo "Resumo do mês".)
 */
export default async function Hoje({ searchParams }: Props) {
  await exigirAdmin("financeiro");
  const hoje = diaBR();
  const p = lerPeriodo(await searchParams, hoje);
  const umDia = p.de === p.ate;
  const qtdDias = diasEntre(p.de, p.ate);
  const { antDe, antAte, nomeAnterior } = p;

  const [cobrancas, taxas, registros, retiradas] = await Promise.all([
    cobrancasParaRelatorio().catch(() => [] as Cobranca[]),
    obterTaxas(),
    listarVendasRegistradas(new Date(`${somaDias(p.de, -1)}T00:00:00-03:00`).toISOString()).catch(() => []),
    listarRetiradas(p.de, p.ate).catch(() => [] as Retirada[]),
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
    return c.situacao === "aguardando" && d >= p.de && d <= p.ate && c.vencimento >= hoje;
  });

  // Lucro = o que fica depois das taxas, menos anúncios e despesas da escola lançados em Retiradas.
  const somaRet = (t: Retirada["tipo"]) => retiradas.filter((r) => r.tipo === t).reduce((s, r) => s + r.valorCentavos, 0);
  const anuncios = somaRet("anuncio");
  const despesas = somaRet("despesa");
  const lucro = liquido - anuncios - despesas;

  // O que foi vendido no período.
  const certificados = vendas.reduce((s, c) => s + qtdCertificados(c), 0);
  const vendasCert = vendas.filter((c) => c.produto?.tipo === "certificado").length;
  const cursosPagos = vendas.filter((c) => c.produto?.tipo === "curso").length;
  const porForma: Record<string, { centavos: number; quantidade: number }> = {};
  for (const c of vendas) {
    const f = (porForma[c.forma] ??= { centavos: 0, quantidade: 0 });
    f.centavos += c.valorCentavos;
    f.quantidade += 1;
  }

  // Gráfico dia a dia: num dia só, mostra a semana que termina nele; num período, cada dia do período
  // (até 31 dias; acima disso, junta por mês).
  const porMes = qtdDias > 31;
  const pontos = umDia
    ? Array.from({ length: 7 }, (_, i) => somaDias(p.ate, i - 6)).map((d) => ({ chave: d, rotulo: nomeDia(d), centavos: soma(doDia(d)), qtd: doDia(d).length, destaque: d === p.ate }))
    : porMes
      ? [...new Set(Array.from({ length: qtdDias }, (_, i) => somaDias(p.de, i).slice(0, 7)))].map((m) => {
          const l = vendas.filter((c) => diaPago(c).startsWith(m));
          return { chave: m, rotulo: nomeMes(m), centavos: soma(l), qtd: l.length, destaque: false };
        })
      : Array.from({ length: qtdDias }, (_, i) => somaDias(p.de, i)).map((d) => ({ chave: d, rotulo: qtdDias > 7 ? d.slice(8) : nomeDia(d), centavos: soma(doDia(d)), qtd: doDia(d).length, destaque: d === hoje }));
  const tituloGrafico = umDia ? (p.ate === hoje ? "Últimos 7 dias" : `7 dias até ${dataCurta(p.ate)}`) : porMes ? "Mês a mês no período" : "Dia a dia no período";
  const qtdVendas = (n: number) => `${n} ${n === 1 ? "venda" : "vendas"}`;

  // Mês a mês: do primeiro mês com venda até o mês atual (no máximo 12 meses).
  const mesAtual = hoje.slice(0, 7);
  const primeiroMes = pagas.reduce((m, c) => (diaPago(c) && diaPago(c).slice(0, 7) < m ? diaPago(c).slice(0, 7) : m), mesAtual);
  const meses: string[] = [];
  for (let m = mesAtual; meses.length < 12; ) {
    meses.unshift(m);
    if (m <= primeiroMes) break;
    const [a, mm] = m.split("-").map(Number);
    m = new Date(Date.UTC(a, mm - 2, 15)).toISOString().slice(0, 7);
  }
  const mensal = meses.map((m) => {
    const l = pagas.filter((c) => diaPago(c).startsWith(m));
    return { chave: m, rotulo: nomeMes(m), valor: soma(l), balao: `${formatarPreco(soma(l))} · ${qtdVendas(l.length)}`, destaque: m === mesAtual };
  });

  // Dinheiro que ainda vai ficar disponível (cartão segura alguns dias, conforme o plano do Mercado Pago).
  const aCair = new Map<string, number>();
  for (const c of pagas) {
    const f = financasDaVenda(c, taxas);
    if (f.liberaEm && f.liberaEm > hoje) aCair.set(f.liberaEm, (aCair.get(f.liberaEm) ?? 0) + f.liquidoCentavos);
  }
  const proximos = [...aCair].sort(([a], [b]) => a.localeCompare(b)).slice(0, 8);

  return (
    <>
      <Titulo
        acao={<BotaoExportar tipo="vendas" />}
        descricao="Quanto entrou, quanto fica para a Tecpro, o lucro e cada venda com o horário e de onde a pessoa veio. Escolha o período logo abaixo. O aviso com som avisa quando entrar venda nova."
      >
        {p.titulo}
      </Titulo>

      <EscolhaPeriodo caminho="/admin/financeiro/hoje" p={p} opcoes={OPCOES_FINANCEIRO} hoje={hoje} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Numero rotulo={`Vendido ${p.nome}`} valor={formatarPreco(total)} detalhe={qtdVendas(vendas.length)} cor="verde" dica={`Soma dos pagamentos confirmados ${p.nome} (cartão aprovado, Pix e boletos pagos).`} />
        <Numero
          rotulo="Fica para a Tecpro"
          valor={formatarPreco(liquido)}
          detalhe={`taxas: ${formatarPreco(total - liquido)}${algumEstimado ? " (estimadas)" : ""}`}
          dica="O que sobra depois das taxas do Mercado Pago. Quando o Mercado Pago ainda não informou a taxa exata, usamos a estimativa de Financeiro > Taxas e prazos."
        />
        <Numero
          rotulo={`Lucro ${p.nome}`}
          valor={formatarPreco(lucro)}
          detalhe={anuncios || despesas ? `anúncios ${formatarPreco(anuncios)} · despesas ${formatarPreco(despesas)}` : "sem anúncios e despesas lançados"}
          href="/admin/financeiro/retiradas"
          cor={lucro < 0 ? "vermelho" : "verde"}
          dica="O que fica para a Tecpro, menos o que foi gasto em anúncios e despesas da escola no mesmo período. Anúncios e despesas entram quando são lançados em Financeiro > Retiradas."
        />
        <Numero
          rotulo={`Comparado a ${nomeAnterior}`}
          valor={variacao === null ? "—" : `${variacao >= 0 ? "+" : ""}${variacao}%`}
          detalhe={`${nomeAnterior}: ${formatarPreco(totalAnterior)}`}
          cor={variacao !== null && variacao < 0 ? "vermelho" : "laranja"}
          dica={p.periodo === "hoje" ? "Diferença entre o que entrou hoje até agora e o dia de ontem inteiro." : p.periodo === "mes" ? "Diferença entre este mês até hoje e os mesmos dias do mês passado." : "Diferença entre o período escolhido e o período de mesmo tamanho logo antes dele."}
        />
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Numero
          rotulo="Certificados vendidos"
          valor={String(certificados)}
          detalhe={`${qtdVendas(vendasCert)} (avulsos e pacotes)`}
          href="/admin/financeiro/produtos"
          dica="Quantos certificados foram pagos no período. Um pacote de 3 conta como 3. Toque para ver o que mais vende."
        />
        <Numero rotulo="Cursos pagos vendidos" valor={String(cursosPagos)} detalhe="matrículas em cursos pagos" href="/admin/financeiro/produtos" dica="Quantas matrículas em cursos pagos foram pagas no período." />
        <Numero rotulo="Ticket médio" valor={formatarPreco(vendas.length ? Math.round(total / vendas.length) : 0)} detalhe="valor médio por venda" cor="cinza" dica="O valor médio de cada venda no período (total dividido pela quantidade de vendas)." />
        <Numero
          rotulo="Pix e boletos esperando"
          valor={formatarPreco(soma(pendentes))}
          detalhe={`${pendentes.length} gerados ${p.nome}, ainda no prazo`}
          href="/admin/financeiro/recebimentos?situacao=aguardando"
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
            <GraficoTempo
              rotulo={`Vendas: ${tituloGrafico}`}
              cor="verde"
              corDestaque="verde"
              pontos={pontos.map((s) => ({ chave: s.chave, rotulo: s.rotulo, valor: s.centavos, balao: `${formatarPreco(s.centavos)} · ${qtdVendas(s.qtd)}`, destaque: s.destaque }))}
            />
          </Caixa>

          <Caixa titulo={`Formas de pagamento (${p.titulo.toLowerCase() === "hoje" ? "hoje" : p.titulo})`}>
            <PorForma porForma={porForma} />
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

      <Caixa titulo="Mês a mês" className="mt-6" acao={<span className="text-xs text-slate-500">mês atual em destaque</span>}>
        <GraficoTempo rotulo="Vendas mês a mês" cor="verde" corDestaque="verde" altura="h-40" pontos={mensal} />
      </Caixa>
    </>
  );
}
