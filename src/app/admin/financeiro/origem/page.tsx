import type { Metadata } from "next";
import { exigirAdmin } from "@/lib/admin";
import { formatarPreco } from "@/lib/formatar";
import { getCursos } from "@/lib/cursos";
import { listarVendasRegistradas } from "@/lib/dados/avisos-venda";
import { listarCertificadosPagos } from "@/lib/dados";
import { CANAIS, nomeCampanha, nomeOrigem } from "@/lib/origem";
import { SITE_OFICIAL } from "@/lib/site";
import { Caixa, Numero, Titulo, Vazio } from "@/components/admin/Blocos";
import { GeradorLinks } from "@/components/admin/GeradorLinks";
import { diaBR, inicioUltimosDias } from "@/lib/dias";
import { Itens, Recolhivel } from "@/components/ListaRecolhida";
import { BotoesLinkSalvo } from "@/components/admin/BotoesLinkSalvo";
import { chaveDoLink, listarCadastrosGratis, listarLinksDivulgacao, type LinkDivulgacao } from "@/lib/dados/links-divulgacao";
import { resumoOrigens } from "@/lib/dados/online";
import { emailsDaEquipe } from "@/lib/equipe";
import { montarLink } from "@/lib/lugares-divulgacao";

export const metadata: Metadata = { title: "De onde vêm as vendas" };
export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ periodo?: string }> };

const PERIODOS = { hoje: "Hoje", sete: "Últimos 7 dias", trinta: "Últimos 30 dias", mes: "Este mês" } as const;
type Periodo = keyof typeof PERIODOS;

function inicioDoPeriodo(p: Periodo): string {
  const hojeBR = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
  if (p === "hoje") return new Date(`${hojeBR}T00:00:00-03:00`).toISOString();
  if (p === "mes") return new Date(`${hojeBR.slice(0, 7)}-01T00:00:00-03:00`).toISOString();
  return inicioUltimosDias(p === "sete" ? 7 : 30);
}

export default async function OrigemDasVendas({ searchParams }: Props) {
  await exigirAdmin("financeiro");
  const pedido = (await searchParams).periodo;
  const periodo: Periodo = pedido && pedido in PERIODOS ? (pedido as Periodo) : "trinta";
  const inicio = inicioDoPeriodo(periodo);
  const [vendas, cursos, cadastros, links, equipe, certPagos] = await Promise.all([
    listarVendasRegistradas(inicio).catch(() => []),
    getCursos(),
    listarCadastrosGratis(inicio).catch(() => []),
    listarLinksDivulgacao().catch(() => [] as LinkDivulgacao[]),
    emailsDaEquipe(),
    listarCertificadosPagos().catch(() => []),
  ]);
  const visitas = await resumoOrigens(diaBR(inicio), [...equipe]).catch(() => null);

  // Números de cada link (lugar + anúncio + nome da campanha): visitas, cadastros grátis e compras.
  const chavesSalvas = new Set(links.map((l) => chaveDoLink(l)));
  type Conta = { visitas: number; pessoas: Set<string>; matriculas: number; compras: number; certificados: number; cursosPagos: number; total: number; certMatricula: number; nome: string };
  const contas = new Map<string, Conta>();
  const nomeDaChave = (canal: string, anuncio: boolean, campanha?: string) =>
    canal === "direto" ? "Direto ou não identificado" : `${nomeOrigem({ canal: canal as never, anuncio })}${campanha ? ` · ${nomeCampanha(campanha)}` : ""}`;
  const conta = (o: { canal: string; anuncio: boolean; campanha?: string | null } | null | undefined) => {
    let k = !o || o.canal === "direto" ? "nenhuma" : chaveDoLink(o);
    // Mesmo nome de campanha com outra marca de lugar (ex.: o anúncio da Meta acrescenta utm_source=ig):
    // conta para o link salvo, quando só um link salvo tem esse nome.
    if (o?.campanha && !chavesSalvas.has(k)) {
      const donos = links.filter((l) => l.campanha === o.campanha);
      if (donos.length === 1) k = chaveDoLink(donos[0]);
    }
    let c = contas.get(k);
    if (!c) {
      c = { visitas: 0, pessoas: new Set(), matriculas: 0, compras: 0, certificados: 0, cursosPagos: 0, total: 0, certMatricula: 0, nome: o && k !== "nenhuma" ? nomeDaChave(o.canal, o.anuncio, o.campanha ?? undefined) : "Direto ou não identificado" };
      contas.set(k, c);
    }
    return c;
  };
  for (const g of visitas?.grupos ?? []) conta(g).visitas += g.pessoas;
  for (const c of cadastros) {
    const x = conta(c.origem);
    x.matriculas++;
    x.pessoas.add(c.email);
  }
  // Certificado pago ligado à matrícula grátis do mesmo aluno e curso: conta para o lugar de onde a pessoa veio
  // quando se MATRICULOU, mesmo que tenha pago depois por outro navegador (ex.: matriculou no Instagram, pagou no Chrome).
  // Se o certificado é de outro curso (ex.: entrou pelo anúncio no curso A e depois pagou o certificado do curso B),
  // conta para o lugar da PRIMEIRA matrícula grátis dessa pessoa no período.
  const origemDaMatricula = new Map(cadastros.map((c) => [`${c.email.trim().toLowerCase()}|${c.cursoId}`, c.origem]));
  const primeiraMatricula = new Map<string, (typeof cadastros)[number]>();
  for (const c of cadastros) {
    const e = c.email.trim().toLowerCase();
    const atual = primeiraMatricula.get(e);
    if (!atual || c.em < atual.em) primeiraMatricula.set(e, c);
  }
  const origemDaCobranca = new Map<string, (typeof cadastros)[number]["origem"]>();
  for (const p of certPagos) {
    if (p.pagoEm < inicio) continue;
    const e = p.email.trim().toLowerCase();
    const k = `${e}|${p.cursoId}`;
    const origem = origemDaMatricula.has(k) ? origemDaMatricula.get(k) : primeiraMatricula.get(e)?.origem;
    if (!origemDaMatricula.has(k) && !primeiraMatricula.has(e)) continue;
    conta(origem).certMatricula++;
    if (p.cobrancaId) origemDaCobranca.set(p.cobrancaId, origem ?? null);
  }
  const origemDaVenda = (v: (typeof vendas)[number]) => (origemDaCobranca.has(v.cobrancaId) ? origemDaCobranca.get(v.cobrancaId) ?? null : v.origem ?? null);
  // Compras: um certificado conta para o lugar da matrícula grátis da pessoa (acima), mesmo que ela tenha pago
  // por outro navegador. O resto (cursos pagos, quem não fez matrícula grátis) conta pelo lugar de onde veio ao pagar.
  for (const v of vendas) {
    const x = conta(origemDaVenda(v));
    x.compras++;
    x.total += v.valorCentavos ?? 0;
    if (v.item.startsWith("Certificado")) x.certificados++;
    else x.cursosPagos++;
  }
  // Certificado pago sem aviso de venda guardado (pago fora do fluxo normal): conta a compra, sem valor.
  const cobrancasComVenda = new Set(vendas.map((v) => v.cobrancaId));
  for (const [cobranca, origem] of origemDaCobranca) {
    if (cobrancasComVenda.has(cobranca)) continue;
    const x = conta(origem);
    x.compras++;
    x.certificados++;
  }
  const semLink = [...contas.entries()]
    .filter(([k, c]) => !chavesSalvas.has(k) && (c.visitas || c.matriculas || c.compras))
    .map(([, c]) => c)
    .sort((a, b) => b.total - a.total || b.pessoas.size - a.pessoas.size || b.visitas - a.visitas);
  const pessoasCadastradas = new Set(cadastros.map((c) => c.email)).size;

  // Agrupa por canal (+ anúncio ou não).
  const grupos = new Map<string, { nome: string; email: boolean; qtd: number; total: number; campanhas: Map<string, { qtd: number; total: number }> }>();
  for (const v0 of vendas) {
    const v = { ...v0, origem: origemDaVenda(v0) };
    const chave = v.origem ? `${v.origem.canal}|${v.origem.anuncio ? 1 : 0}` : "nenhuma";
    const g = grupos.get(chave) ?? { nome: v.origem ? nomeOrigem(v.origem) : "Direto ou não identificado", email: v.origem?.canal === "email", qtd: 0, total: 0, campanhas: new Map() };
    g.qtd++;
    g.total += v.valorCentavos ?? 0;
    // E-mail sem nome de campanha: link antigo ou e-mail de fora do site.
    const camp = v.origem?.campanha ?? (g.email ? "(e-mail sem identificação)" : null);
    if (camp) {
      const c = g.campanhas.get(camp) ?? { qtd: 0, total: 0 };
      c.qtd++;
      c.total += v.valorCentavos ?? 0;
      g.campanhas.set(camp, c);
    }
    grupos.set(chave, g);
  }
  const linhas = [...grupos.values()].sort((a, b) => b.total - a.total || b.qtd - a.qtd);
  const total = vendas.reduce((s, v) => s + (v.valorCentavos ?? 0), 0);
  const identificadas = vendas.filter((v) => origemDaVenda(v)).length;
  const melhor = linhas.find((l) => !l.nome.startsWith("Direto"));

  const paginas = [
    { rotulo: "Página inicial", caminho: "/" },
    { rotulo: "Todos os cursos", caminho: "/cursos" },
    { rotulo: "Cursos gratuitos", caminho: "/cursos?tipo=gratuitos" },
    ...cursos.filter((c) => c.visivel).map((c) => ({ rotulo: `Curso: ${c.nome}`, caminho: `/cursos/${c.slug}` })),
  ];

  return (
    <>
      <Titulo descricao="Por onde chegou quem comprou: Instagram, Facebook, Google, WhatsApp, e-mails do site... Conta a partir do dia em que esta função foi publicada. Para saber com certeza, divulgue sempre com os links do gerador abaixo.">
        De onde vêm as vendas
      </Titulo>

      <form className="mb-6 inline-flex max-w-full flex-wrap items-center gap-0.5 rounded-xl border border-slate-200 bg-white p-1 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        {(Object.keys(PERIODOS) as Periodo[]).map((p) => (
          <button key={p} name="periodo" value={p} className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-[13px] transition-colors ${p === periodo ? "bg-slate-100 font-semibold text-marca-900 shadow-[inset_0_0_0_1px_rgba(15,23,42,0.06)]" : "font-medium text-slate-500 hover:text-marca-900"}`}>
            {PERIODOS[p]}
          </button>
        ))}
      </form>

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Numero rotulo="Vendas no período" valor={String(vendas.length)} detalhe={formatarPreco(total)} cor="verde" dica="Pagamentos confirmados no período escolhido." />
        <Numero rotulo="Com origem conhecida" valor={vendas.length ? `${Math.round((identificadas / vendas.length) * 100)}%` : "—"} detalhe={`${identificadas} de ${vendas.length}`} dica="Quantas vendas têm o lugar de onde a pessoa veio. O resto entrou digitando o endereço ou por um link sem marca." />
        <Numero rotulo="Cadastros grátis" valor={String(pessoasCadastradas)} detalhe={`${cadastros.length} ${cadastros.length === 1 ? "matrícula" : "matrículas"} em cursos grátis`} cor="laranja" dica="Pessoas que se matricularam num curso gratuito no período. Conta a partir do dia em que esta função foi publicada." />
        <Numero rotulo="O que mais vende" valor={melhor?.nome ?? "—"} detalhe={melhor ? `${melhor.qtd} ${melhor.qtd === 1 ? "venda" : "vendas"} · ${formatarPreco(melhor.total)}` : "ainda sem dados"} cor="laranja" dica="O lugar que trouxe mais dinheiro no período." />
      </div>

      <Caixa titulo="Seus links de divulgação">
        <p className="mb-4 text-sm text-slate-600">
          Para cada link salvo: quantas pessoas <strong>entraram no site</strong> por ele, quantas <strong>se cadastraram</strong> num curso grátis e quantas{" "}
          <strong>compraram</strong> (curso pago ou certificado). Para salvar um link novo, use o gerador lá embaixo.
        </p>
        {!links.length ? (
          <Vazio>Nenhum link salvo ainda. Crie um no gerador abaixo, dê um nome (ex.: &quot;Bio do Instagram&quot;) e clique em &quot;Salvar na minha lista&quot;.</Vazio>
        ) : (
          <Recolhivel total={links.length}>
            <ul className="space-y-3">
              <Itens>
                {links.map((l) => (
                  <CartaoLink key={l.id} titulo={l.nome} subtitulo={`${l.lugar} · ${l.paginaNome}`} c={contas.get(chaveDoLink(l))}
                    acoes={<BotoesLinkSalvo id={l.id} url={montarLink(SITE_OFICIAL, l.caminho, l.canal, l.anuncio, l.campanha)} />} />
                ))}
              </Itens>
            </ul>
          </Recolhivel>
        )}
        {semLink.length > 0 && (
          <div className="mt-6">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Chegaram sem um link salvo</p>
            <p className="mb-3 text-xs text-slate-500">Pessoas que vieram por links antigos, por busca no Google, por outros sites ou digitando o endereço.</p>
            <Recolhivel total={semLink.length}>
              <ul className="space-y-3">
                <Itens>
                  {semLink.map((c) => <CartaoLink key={c.nome} titulo={c.nome} c={c} discreto />)}
                </Itens>
              </ul>
            </Recolhivel>
          </div>
        )}
        {visitas?.tabelaFaltando && (
          <p className="mt-4 text-xs text-slate-500">As visitas aparecem depois que o arquivo origens-publico.sql for rodado no Supabase.</p>
        )}
      </Caixa>

      <Caixa titulo="Vendas por origem" className="mt-6">
        {!linhas.length ? (
          <Vazio>Nenhuma venda no período ainda. Assim que entrar a primeira, ela aparece aqui com o lugar de onde a pessoa veio.</Vazio>
        ) : (
          <ul className="space-y-4">
            {linhas.map((l) => (
              <li key={l.nome}>
                <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                  <span className="font-semibold text-marca-900">{l.nome}</span>
                  <span className="text-slate-600">
                    {l.qtd} {l.qtd === 1 ? "venda" : "vendas"} · <strong className="text-marca-900">{formatarPreco(l.total)}</strong>
                  </span>
                </div>
                <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-slate-100">
                  <div className="h-full rounded-full bg-emerald-500" style={{ width: `${total ? Math.max(2, (l.total / total) * 100) : 0}%` }} />
                </div>
                {l.email && l.campanhas.size > 0 ? (
                  <div className="mt-2 rounded-xl bg-slate-50 p-3">
                    <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">Qual e-mail trouxe a venda</p>
                    <ul className="space-y-1 text-sm">
                      {[...l.campanhas].sort((a, b) => b[1].total - a[1].total || b[1].qtd - a[1].qtd).map(([c, n]) => (
                        <li key={c} className="flex flex-wrap items-baseline justify-between gap-2">
                          <span className="text-marca-900">{nomeCampanha(c)}</span>
                          <span className="text-slate-600">
                            {n.qtd} {n.qtd === 1 ? "venda" : "vendas"} · <strong className="text-marca-900">{formatarPreco(n.total)}</strong>
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : l.campanhas.size > 0 ? (
                  <p className="mt-1 text-xs text-slate-500">
                    Campanhas: {[...l.campanhas].map(([c, n]) => `${nomeCampanha(c)} (${n.qtd})`).join(", ")}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </Caixa>

      <Caixa titulo="Gerador de links para divulgar" className="mt-6">
        <p className="mb-4 text-sm text-slate-600">
          Escolha onde vai postar, dê um nome e salve. Quem clicar, se cadastrar ou comprar aparece em &quot;Seus links de divulgação&quot;. Use um link
          diferente para cada lugar ({Object.values(CANAIS).slice(0, 4).join(", ")}...).
        </p>
        <GeradorLinks site={SITE_OFICIAL} paginas={paginas.filter((p, i, a) => a.findIndex((x) => x.caminho === p.caminho) === i)} />
      </Caixa>
    </>
  );
}

type ContaLink = { visitas: number; pessoas: Set<string>; matriculas: number; compras: number; certificados: number; cursosPagos: number; total: number; certMatricula: number };

/** Um link com os três números: entraram, se cadastraram, compraram. */
function CartaoLink({ titulo, subtitulo, c, acoes, discreto }: { titulo: string; subtitulo?: string; c?: ContaLink; acoes?: React.ReactNode; discreto?: boolean }) {
  const visitas = c?.visitas ?? 0;
  const cadastros = c?.pessoas.size ?? 0;
  const compras = c?.compras ?? 0;
  const partes = [
    c?.certificados ? `${c.certificados} ${c.certificados === 1 ? "certificado" : "certificados"}` : "",
    c?.cursosPagos ? `${c.cursosPagos} ${c.cursosPagos === 1 ? "curso pago" : "cursos pagos"}` : "",
  ].filter(Boolean);
  const porCem = (n: number) => Math.round((n / visitas) * 100);
  return (
    <li className={`rounded-2xl border p-4 ${discreto ? "border-slate-200 bg-slate-50" : "border-slate-200 bg-white"}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-semibold text-marca-900">{titulo}</p>
          {subtitulo && <p className="text-xs text-slate-500">{subtitulo}</p>}
        </div>
        {acoes}
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-xl bg-slate-100 px-2 py-2">
          <p className="text-xl font-bold text-marca-900">{visitas}</p>
          <p className="text-xs text-slate-600">{visitas === 1 ? "entrou no site" : "entraram no site"}</p>
        </div>
        <div className="rounded-xl bg-orange-50 px-2 py-2">
          <p className="text-xl font-bold text-orange-600">{cadastros}</p>
          <p className="text-xs text-slate-600">{cadastros === 1 ? "se cadastrou" : "se cadastraram"}</p>
          {c && c.matriculas > cadastros && <p className="text-[11px] text-slate-500">{c.matriculas} matrículas</p>}
        </div>
        <div className="rounded-xl bg-emerald-50 px-2 py-2">
          <p className="text-xl font-bold text-emerald-700">{compras}</p>
          <p className="text-xs text-slate-600">{compras === 1 ? "compra" : "compras"}</p>
          {compras > 0 && <p className="text-[11px] font-semibold text-emerald-800">{formatarPreco(c?.total ?? 0)}</p>}
        </div>
      </div>
      {c && c.matriculas > 0 && cadastros > 0 && (
        <p className="mt-2 rounded-lg bg-emerald-50 px-3 py-1.5 text-xs text-emerald-900">
          {((c.certMatricula / cadastros) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} a cada 100 pessoas cadastradas por aqui já pagaram um certificado (de qualquer curso), mesmo pagando por outro navegador.
        </p>
      )}
      {(partes.length > 0 || visitas >= 10) && (
        <p className="mt-2 text-xs text-slate-500">
          {partes.length > 0 && <>Comprou: {partes.join(" e ")}. </>}
          {visitas >= 10 && <>De cada 100 que entraram, {porCem(cadastros)} se cadastraram e {porCem(compras)} compraram.</>}
        </p>
      )}
    </li>
  );
}
