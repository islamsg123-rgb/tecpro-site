import type { Metadata } from "next";
import Link from "next/link";
import { exigirAdmin } from "@/lib/admin";
import { formatarPreco } from "@/lib/formatar";
import { cobrancasParaRelatorio } from "@/lib/painel-resumo";
import { financasDaVenda, obterTaxas } from "@/lib/taxas";
import { listarRetiradas, obterConfigRetiradas, SUGESTOES, TIPOS, type Retirada, type TipoRetirada } from "@/lib/dados/retiradas";
import { Caixa, Numero, Titulo, Vazio } from "@/components/admin/Blocos";
import { Dica } from "@/components/admin/Dica";
import { Itens, Recolhivel } from "@/components/ListaRecolhida";
import type { Cobranca } from "@/lib/pagamentos/tipos";
import { apagarRetiradaAcao } from "./acoes";
import { FormularioRetirada } from "./FormularioRetirada";

export const metadata: Metadata = { title: "Retiradas" };
export const dynamic = "force-dynamic";

const diaBR = (d: Date) => d.toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
const dataCurta = (dia: string) => new Date(`${dia}T12:00:00-03:00`).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" });
const nomeDoMes = (mes: string) => {
  const n = new Date(`${mes}-15T12:00:00-03:00`).toLocaleDateString("pt-BR", { month: "long", year: "numeric", timeZone: "America/Sao_Paulo" });
  return n.charAt(0).toUpperCase() + n.slice(1);
};
const ultimoDia = (mes: string) => {
  const [a, m] = mes.split("-").map(Number);
  return `${mes}-${String(new Date(Date.UTC(a, m, 0)).getUTCDate()).padStart(2, "0")}`;
};
const ehDia = (v?: string) => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T12:00:00Z`));

type Periodo = "mes" | "mespassado" | "ano" | "personalizado";
type Busca = { periodo?: string; de?: string; ate?: string; salvo?: string; apagado?: string; erro?: string };

const OPCOES: { id: Periodo; rotulo: string }[] = [
  { id: "mes", rotulo: "Este mês" },
  { id: "mespassado", rotulo: "Mês passado" },
  { id: "ano", rotulo: "Este ano" },
];

const ERROS: Record<string, string> = {
  dados: "Confira o valor e o dia: o valor precisa ser maior que zero.",
  socio: "Escolha qual sócio fez a retirada.",
  arquivo: "O comprovante precisa ser uma foto (JPG, PNG) ou um PDF.",
  grande: "O comprovante passou de 4 MB. Tire um print menor ou envie o PDF.",
  envio: "Não foi possível guardar o comprovante agora. Nada foi lançado: tente de novo em instantes.",
};

function lerPeriodo(q: Busca, hoje: string) {
  const mes = hoje.slice(0, 7);
  if (q.periodo === "mespassado") {
    const d = new Date(`${mes}-15T12:00:00-03:00`);
    d.setMonth(d.getMonth() - 1);
    const mp = diaBR(d).slice(0, 7);
    return { periodo: "mespassado" as Periodo, de: `${mp}-01`, ate: ultimoDia(mp), titulo: nomeDoMes(mp), nome: `em ${nomeDoMes(mp).toLowerCase()}` };
  }
  if (q.periodo === "ano") return { periodo: "ano" as Periodo, de: `${hoje.slice(0, 4)}-01-01`, ate: hoje, titulo: `Ano de ${hoje.slice(0, 4)}`, nome: "neste ano" };
  if (q.periodo === "personalizado" && (ehDia(q.de) || ehDia(q.ate))) {
    let de = ehDia(q.de) ? q.de! : q.ate!;
    let ate = ehDia(q.ate) ? q.ate! : q.de!;
    if (de > ate) [de, ate] = [ate, de];
    const titulo = de === ate ? dataCurta(de) : `${dataCurta(de)} a ${dataCurta(ate)}`;
    return { periodo: "personalizado" as Periodo, de, ate, titulo, nome: de === ate ? `em ${titulo}` : `de ${titulo}` };
  }
  return { periodo: "mes" as Periodo, de: `${mes}-01`, ate: ultimoDia(mes), titulo: nomeDoMes(mes), nome: "neste mês" };
}

const ORDEM: TipoRetirada[] = ["socio", "anuncio", "despesa", "reserva"];
const COR_BARRA: Record<TipoRetirada, string> = { socio: "bg-marca-700", anuncio: "bg-laranja-500", despesa: "bg-red-500", reserva: "bg-emerald-500" };

/**
 * Financeiro > Retiradas: cada saída de dinheiro da conta da escola (sócios, anúncios, despesas, reserva),
 * lançada à mão, com o resumo do período e a divisão combinada entre os sócios e a escola.
 */
export default async function Retiradas({ searchParams }: { searchParams: Promise<Busca> }) {
  await exigirAdmin("financeiro");
  const q = await searchParams;
  const hoje = diaBR(new Date());
  const p = lerPeriodo(q, hoje);
  const voltar = new URLSearchParams(
    p.periodo === "mes" ? {} : p.periodo === "personalizado" ? { periodo: p.periodo, de: p.de, ate: p.ate } : { periodo: p.periodo },
  ).toString();

  const [retiradas, config, cobrancas, taxas] = await Promise.all([
    listarRetiradas(p.de, p.ate),
    obterConfigRetiradas(),
    cobrancasParaRelatorio().catch(() => [] as Cobranca[]),
    obterTaxas(),
  ]);

  // Quanto entrou: o líquido (depois das taxas) das vendas pagas no período.
  const vendas = cobrancas.filter((c) => c.situacao === "pago" && (c.pagoEm ?? "").slice(0, 10) >= p.de && (c.pagoEm ?? "").slice(0, 10) <= p.ate);
  const entrou = vendas.reduce((s, c) => s + financasDaVenda(c, taxas).liquidoCentavos, 0);

  const soma = (l: Retirada[]) => l.reduce((s, r) => s + r.valorCentavos, 0);
  const porTipo = Object.fromEntries(ORDEM.map((t) => [t, soma(retiradas.filter((r) => r.tipo === t))])) as Record<TipoRetirada, number>;
  const saiu = soma(retiradas);
  const nomesSocios = [...new Set([...config.socios.map((s) => s.nome), ...retiradas.filter((r) => r.tipo === "socio").map((r) => r.destino)])];
  const porSocio = nomesSocios.map((nome) => ({ nome, retirou: soma(retiradas.filter((r) => r.tipo === "socio" && r.destino === nome)) }));
  // Lucro = o que entrou menos o que a escola gastou (anúncios e despesas). É sobre ele que a divisão é feita.
  const lucro = entrou - porTipo.anuncio - porTipo.despesa;
  const ficaEscola = lucro - porTipo.socio;
  const noMercadoPago = entrou - saiu;
  const maxTipo = Math.max(1, ...ORDEM.map((t) => porTipo[t]));

  return (
    <>
      <Titulo
        acao={<Link href="/admin/financeiro/retiradas/divisao" className="rounded-full border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-marca-900 hover:border-marca-900">Divisão entre sócios</Link>}
        descricao="Lance aqui cada dinheiro que sair da conta: retirada de sócio, anúncios, despesas da escola ou reserva. O painel soma tudo e mostra quanto entrou, quanto saiu, quanto cada sócio já tirou e quanto fica com a escola."
      >
        Retiradas · {p.titulo}
      </Titulo>

      <div className="mb-6 flex flex-wrap items-start gap-2 text-sm">
        {OPCOES.map((o) => (
          <Link
            key={o.id}
            href={o.id === "mes" ? "/admin/financeiro/retiradas" : `/admin/financeiro/retiradas?periodo=${o.id}`}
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
          <form action="/admin/financeiro/retiradas" className="mt-2 flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-4">
            <input type="hidden" name="periodo" value="personalizado" />
            <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600">
              De
              <input type="date" name="de" required defaultValue={p.de} className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-marca-900" />
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600">
              Até
              <input type="date" name="ate" required defaultValue={p.ate} className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-marca-900" />
            </label>
            <button className="rounded-full bg-laranja-500 px-5 py-2 text-sm font-semibold text-white hover:bg-laranja-600">Ver período</button>
          </form>
        </details>
      </div>

      {q.salvo && <p className="mb-4 rounded-2xl border border-emerald-300 bg-emerald-50 p-4 text-sm font-semibold text-emerald-800">Retirada lançada!</p>}
      {q.apagado && <p className="mb-4 rounded-2xl border border-slate-300 bg-slate-50 p-4 text-sm font-semibold text-slate-700">Lançamento apagado.</p>}
      {q.erro && <p className="mb-4 rounded-2xl border border-red-300 bg-red-50 p-4 text-sm font-semibold text-red-800">{ERROS[q.erro] ?? "Não deu para lançar. Confira os campos e tente de novo."}</p>}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Numero
          rotulo={`Entrou ${p.nome}`}
          valor={formatarPreco(entrou)}
          detalhe={`${vendas.length} ${vendas.length === 1 ? "venda" : "vendas"}, já sem as taxas`}
          cor="verde"
          dica="Soma das vendas pagas no período, depois das taxas do Mercado Pago. Vendas no cartão podem levar alguns dias para ficar disponíveis (veja Vendas por período > Vai cair na conta)."
        />
        <Numero rotulo={`Saiu ${p.nome}`} valor={formatarPreco(saiu)} detalhe={`${retiradas.length} ${retiradas.length === 1 ? "lançamento" : "lançamentos"}`} cor="vermelho" dica="Tudo o que foi lançado aqui no período: sócios, anúncios, despesas e reserva." />
        <Numero
          rotulo="Sócios retiraram"
          valor={formatarPreco(porTipo.socio)}
          detalhe={porSocio.map((s) => `${s.nome} ${formatarPreco(s.retirou)}`).join(" · ")}
          dica="Quanto cada sócio tirou para si no período."
        />
        <Numero
          rotulo="Fica com a escola"
          valor={formatarPreco(ficaEscola)}
          detalhe={`${formatarPreco(porTipo.reserva)} na reserva · ${formatarPreco(noMercadoPago)} no Mercado Pago`}
          cor={ficaEscola < 0 ? "vermelho" : "laranja"}
          dica="O que entrou, menos anúncios, despesas e retiradas dos sócios. Inclui o que foi guardado na reserva e o que ainda está no Mercado Pago. Negativo quer dizer que saiu mais do que entrou no período."
        />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Caixa titulo="Lançar retirada">
            <FormularioRetirada
              hoje={hoje}
              socios={config.socios.map((s) => s.nome)}
              sugestoes={{ anuncio: SUGESTOES.anuncio, despesa: SUGESTOES.despesa, reserva: SUGESTOES.reserva }}
              voltar={voltar}
            />
          </Caixa>

          <Caixa titulo={`Lançamentos ${p.nome}`}>
            {!retiradas.length ? (
              <Vazio>Nenhuma retirada lançada {p.nome}.</Vazio>
            ) : (
              <Recolhivel total={retiradas.length}><ul className="divide-y divide-slate-100"><Itens>
                {retiradas.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-center gap-3 py-3 text-sm">
                    <span className="w-12 shrink-0 font-mono text-xs font-semibold text-slate-600">{dataCurta(r.dia)}</span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${TIPOS[r.tipo].cor}`}>{TIPOS[r.tipo].curto}</span>
                        <span className="truncate font-semibold text-marca-900">{r.destino}</span>
                      </span>
                      <span className="mt-0.5 block truncate text-xs text-slate-500">
                        {r.obs || "Sem observação"}
                        {" · "}
                        <Dica texto={`Lançado em ${new Date(r.criadoEm).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" })}`}>
                          <span>por {r.lancadoPor.split("@")[0]}</span>
                        </Dica>
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-3">
                      {r.comprovante ? (
                        <a href={`/admin/financeiro/retiradas/comprovante?c=${encodeURIComponent(r.comprovante.caminho)}`} target="_blank" rel="noopener" className="text-xs font-semibold text-marca-700 underline hover:text-laranja-600">
                          Comprovante
                        </a>
                      ) : (
                        <span className="text-xs text-slate-400">sem comprovante</span>
                      )}
                      <span className="w-24 text-right font-semibold text-marca-900">{formatarPreco(r.valorCentavos)}</span>
                      <details className="relative">
                        <summary className="cursor-pointer list-none rounded-full px-2 py-1 text-xs font-semibold text-slate-400 hover:bg-red-50 hover:text-red-700 [&::-webkit-details-marker]:hidden" aria-label="Apagar lançamento">
                          Apagar
                        </summary>
                        <form action={apagarRetiradaAcao} className="absolute right-0 z-10 mt-1 w-56 rounded-xl border border-slate-200 bg-white p-3 text-xs shadow-lg">
                          <input type="hidden" name="dia" value={r.dia} />
                          <input type="hidden" name="id" value={r.id} />
                          <input type="hidden" name="voltar" value={voltar} />
                          <p className="mb-2 text-slate-600">Apagar este lançamento de {formatarPreco(r.valorCentavos)}? O comprovante também é apagado.</p>
                          <button className="w-full rounded-full bg-red-600 px-3 py-1.5 font-semibold text-white hover:bg-red-700">Sim, apagar</button>
                        </form>
                      </details>
                    </span>
                  </li>
                ))}
              </Itens></ul></Recolhivel>
            )}
          </Caixa>
        </div>

        <div className="space-y-6">
          <Caixa titulo="Divisão entre sócios" acao={<Link href="/admin/financeiro/retiradas/divisao" className="text-sm font-semibold text-marca-700 hover:underline">{config.definida ? "Mudar" : "Combinar"} →</Link>}>
            {!config.definida ? (
              <>
                <p className="mb-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
                  A divisão ainda não foi combinada. Quando vocês definirem a porcentagem de cada um (ex.: 40% / 40% / 20% para a escola),
                  o painel mostra quanto cada sócio ainda pode retirar.
                </p>
                <ul className="space-y-2 text-sm">
                  {porSocio.map((s) => (
                    <li key={s.nome} className="flex justify-between gap-3"><span className="text-slate-600">{s.nome} retirou</span><span className="font-semibold text-marca-900">{formatarPreco(s.retirou)}</span></li>
                  ))}
                </ul>
              </>
            ) : (
              <>
                <Dica texto="O lucro é o que entrou no período menos anúncios e despesas. A parte de cada um é a porcentagem combinada sobre esse lucro.">
                  <p className="mb-3 text-sm text-slate-600">Lucro {p.nome}: <strong className="text-marca-900">{formatarPreco(lucro)}</strong></p>
                </Dica>
                <ul className="space-y-4 text-sm">
                  {config.socios.map((s) => {
                    const parte = Math.round((Math.max(0, lucro) * s.pct) / 100);
                    const retirou = porSocio.find((x) => x.nome === s.nome)?.retirou ?? 0;
                    const falta = parte - retirou;
                    return (
                      <li key={s.nome}>
                        <div className="flex justify-between gap-3">
                          <span className="font-semibold text-marca-900">{s.nome} <span className="font-normal text-slate-500">({s.pct.toLocaleString("pt-BR")}%)</span></span>
                          <span className="text-slate-600">parte: {formatarPreco(parte)}</span>
                        </div>
                        <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100">
                          <div className={`h-full rounded-full ${falta < 0 ? "bg-red-500" : "bg-marca-700"}`} style={{ width: `${parte ? Math.min(100, (retirou / parte) * 100) : retirou ? 100 : 0}%` }} />
                        </div>
                        <div className="mt-1 flex justify-between gap-3 text-xs">
                          <span className="text-slate-500">retirou {formatarPreco(retirou)}</span>
                          {falta >= 0 ? (
                            <span className="font-semibold text-emerald-700">pode retirar {formatarPreco(falta)}</span>
                          ) : (
                            <span className="font-semibold text-red-700">passou {formatarPreco(-falta)}</span>
                          )}
                        </div>
                      </li>
                    );
                  })}
                  <li className="border-t border-slate-100 pt-3">
                    <div className="flex justify-between gap-3">
                      <span className="font-semibold text-marca-900">Escola <span className="font-normal text-slate-500">({config.escolaPct.toLocaleString("pt-BR")}%)</span></span>
                      <span className="font-semibold text-emerald-700">{formatarPreco(Math.round((Math.max(0, lucro) * config.escolaPct) / 100))}</span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">Parte que deve ficar com a escola (na reserva ou no Mercado Pago).</p>
                  </li>
                </ul>
              </>
            )}
          </Caixa>

          <Caixa titulo="Para onde foi o dinheiro">
            {!saiu ? (
              <p className="text-sm text-slate-500">Nada lançado {p.nome}.</p>
            ) : (
              <ul className="space-y-3 text-sm">
                {ORDEM.map((t) => (
                  <li key={t}>
                    <Dica texto={TIPOS[t].ajuda} bloco>
                      <div className="flex justify-between gap-3">
                        <span className="text-slate-600">{TIPOS[t].nome}</span>
                        <span className="font-semibold text-marca-900">{formatarPreco(porTipo[t])}</span>
                      </div>
                      <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100">
                        <div className={`h-full rounded-full ${COR_BARRA[t]}`} style={{ width: `${(porTipo[t] / maxTipo) * 100}%` }} />
                      </div>
                    </Dica>
                  </li>
                ))}
              </ul>
            )}
          </Caixa>
        </div>
      </div>
    </>
  );
}
