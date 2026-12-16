import type { Metadata } from "next";
import { exigirAdmin } from "@/lib/admin";
import { formatarPreco } from "@/lib/formatar";
import { getCursos, quantasAulas } from "@/lib/cursos";
import { listarVendasRegistradas } from "@/lib/dados/avisos-venda";
import { listarCertificadosPagos, progressoPorAlunoCurso } from "@/lib/dados";
import { CANAIS, nomeCampanha, nomeOrigem } from "@/lib/origem";
import { SITE_OFICIAL } from "@/lib/site";
import { Caixa, Numero, Titulo, Vazio } from "@/components/admin/Blocos";
import { GeradorLinks } from "@/components/admin/GeradorLinks";
import { diaBR, inicioUltimosDias } from "@/lib/dias";
import { Dica } from "@/components/admin/Dica";
import { LinksTabela, VendasPorOrigem, type LinhaLink, type LinhaOrigem } from "@/components/admin/OrigemVendas";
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
  const sp = await searchParams;
  const pedido = sp.periodo;
  const periodo: Periodo = pedido && pedido in PERIODOS ? (pedido as Periodo) : "trinta";
  const inicio = inicioDoPeriodo(periodo);
  const [vendas, cursos, cadastros, links, equipe, certPagos, progresso] = await Promise.all([
    listarVendasRegistradas(inicio).catch(() => []),
    getCursos(),
    listarCadastrosGratis(inicio).catch(() => []),
    listarLinksDivulgacao().catch(() => [] as LinkDivulgacao[]),
    emailsDaEquipe(),
    listarCertificadosPagos().catch(() => []),
    progressoPorAlunoCurso().catch(() => new Map()),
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

  // Progresso nos estudos de quem se matriculou por cada link salvo (matrículas grátis do período).
  const idsCursos = [...new Set(cadastros.map((c) => c.cursoId))];
  const totalAulas = new Map<string, number>();
  for (let i = 0; i < idsCursos.length; i += 8) {
    await Promise.all(idsCursos.slice(i, i + 8).map(async (id) => totalAulas.set(id, await quantasAulas(id).catch(() => 0))));
  }
  const certPago = new Set(certPagos.map((p) => `${p.email.trim().toLowerCase()}|${p.cursoId}`));
  const seteDiasAtras = new Date(Date.now() - 7 * 86400000).toISOString();
  type Estudo = { total: number; naoComecou: number; estudando: number; parou: number; metade: number; concluiu: number; certificado: number };
  const estudos = new Map<string, Estudo>();
  const vistos = new Set<string>();
  for (const c of cadastros) {
    const par = `${c.email.trim().toLowerCase()}|${c.cursoId}`;
    if (vistos.has(par)) continue;
    vistos.add(par);
    let k = !c.origem || c.origem.canal === "direto" ? "nenhuma" : chaveDoLink(c.origem);
    if (c.origem?.campanha && !chavesSalvas.has(k)) {
      const donos = links.filter((l) => l.campanha === c.origem?.campanha);
      if (donos.length === 1) k = chaveDoLink(donos[0]);
    }
    let e = estudos.get(k);
    if (!e) estudos.set(k, (e = { total: 0, naoComecou: 0, estudando: 0, parou: 0, metade: 0, concluiu: 0, certificado: 0 }));
    e.total++;
    const p = progresso.get(par);
    const feitas = p?.aulas.size ?? 0;
    const total = totalAulas.get(c.cursoId) ?? 0;
    if (certPago.has(par)) e.certificado++;
    if (total > 0 && feitas >= total) e.concluiu++;
    else if (!feitas) e.naoComecou++;
    else {
      if (p && p.ultima >= seteDiasAtras) {
        e.estudando++;
        if (total > 0 && feitas / total >= 0.5) e.metade++;
      } else e.parou++;
    }
  }
  const linhasEstudo = [
    ...links.map((l) => ({ nome: l.nome, e: estudos.get(chaveDoLink(l)) })),
    { nome: "Direto ou não identificado", e: estudos.get("nenhuma") },
  ].filter((x): x is { nome: string; e: Estudo } => !!x.e && x.e.total > 0).sort((a, b) => b.e.total - a.e.total);
  const pct = (n: number, t: number) => (t ? `${Math.round((n / t) * 100)}%` : "—");

  // Agrupa por canal (+ anúncio ou não).
  const grupos = new Map<string, LinhaOrigem>();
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

  const linhasLinks: LinhaLink[] = links.map((l) => ({
    chave: l.id, titulo: l.nome, subtitulo: `${l.lugar} · ${l.paginaNome}`, c: contas.get(chaveDoLink(l)),
    acoes: <BotoesLinkSalvo id={l.id} url={montarLink(SITE_OFICIAL, l.caminho, l.canal, l.anuncio, l.campanha)} />,
  }));
  const linhasSemLink: LinhaLink[] = semLink.map((c) => ({ chave: c.nome, titulo: c.nome, c, semLink: true }));
  const paginasUnicas = paginas.filter((p, i, a) => a.findIndex((x) => x.caminho === p.caminho) === i);

  const ajudaGerador = (
    <Dica texto={<>Escolha onde vai postar, dê um nome e salve. Quem clicar, se cadastrar ou comprar aparece na lista de links. Use um link diferente para cada lugar ({Object.values(CANAIS).slice(0, 4).join(", ")}...).</>}>
      <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-500">?</span>
    </Dica>
  );
  const ajudaLinks = (
    <Dica texto="Para cada link salvo: quantas pessoas entraram no site por ele, quantas se cadastraram num curso grátis e quantas compraram (curso pago ou certificado). Passe o mouse nos números para ver mais.">
      <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-500">?</span>
    </Dica>
  );
  const vazioLinks = <Vazio>Nenhum link salvo ainda. Crie um em &quot;Criar link de divulgação&quot;.</Vazio>;
  const avisoSql = visitas?.tabelaFaltando && (
    <p className="mt-4 text-xs text-slate-500">As visitas aparecem depois que o arquivo origens-publico.sql for rodado no Supabase.</p>
  );
  const caixaVendas = (
    <Caixa titulo="Vendas por origem" className="min-w-0">
      {!linhas.length ? <Vazio>Nenhuma venda no período ainda.</Vazio> : <VendasPorOrigem linhas={linhas} total={total} />}
    </Caixa>
  );
  const caixaLinks = (
    <Caixa titulo={`Seus links de divulgação${links.length ? ` (${links.length})` : ""}`} acao={ajudaLinks}>
      {!links.length && !semLink.length ? vazioLinks : <LinksTabela links={linhasLinks} semLink={linhasSemLink} />}
      {avisoSql}
    </Caixa>
  );

  const caixaEstudos = (
    <Caixa titulo="Como estão estudando (por link)">
      {!linhasEstudo.length ? <Vazio>Nenhuma matrícula grátis no período.</Vazio> : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="text-xs text-slate-500">
              <tr>
                <th className="py-2 pr-3 font-medium">Link</th>
                <th className="py-2 pr-3 text-right font-medium">Matrículas</th>
                <th className="py-2 pr-3 text-right font-medium" title="Nenhuma aula concluída ainda">Não começou</th>
                <th className="py-2 pr-3 text-right font-medium" title="Concluiu alguma aula nos últimos 7 dias">Estudando</th>
                <th className="py-2 pr-3 text-right font-medium" title="Estudando e já passou da metade do curso">Passou da metade</th>
                <th className="py-2 pr-3 text-right font-medium" title="Começou, mas não estuda há mais de 7 dias">Parou</th>
                <th className="py-2 pr-3 text-right font-medium" title="Concluiu todas as aulas">Concluiu</th>
                <th className="py-2 text-right font-medium">Pagou certificado</th>
              </tr>
            </thead>
            <tbody>
              {linhasEstudo.map(({ nome, e }) => (
                <tr key={nome} className="border-t border-slate-100">
                  <td className="py-2 pr-3 font-medium text-marca-900">{nome}</td>
                  <td className="py-2 pr-3 text-right">{e.total}</td>
                  <td className="py-2 pr-3 text-right">{e.naoComecou} <span className="text-xs text-slate-400">{pct(e.naoComecou, e.total)}</span></td>
                  <td className="py-2 pr-3 text-right">{e.estudando} <span className="text-xs text-slate-400">{pct(e.estudando, e.total)}</span></td>
                  <td className="py-2 pr-3 text-right">{e.metade} <span className="text-xs text-slate-400">{pct(e.metade, e.total)}</span></td>
                  <td className="py-2 pr-3 text-right">{e.parou} <span className="text-xs text-slate-400">{pct(e.parou, e.total)}</span></td>
                  <td className="py-2 pr-3 text-right">{e.concluiu} <span className="text-xs text-slate-400">{pct(e.concluiu, e.total)}</span></td>
                  <td className="py-2 text-right">{e.certificado} <span className="text-xs text-slate-400">{pct(e.certificado, e.total)}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-3 text-sm"><a href="/admin/exportar/anuncios" className="font-semibold text-marca-700 underline">Baixar planilha dos alunos que vieram dos anúncios (últimos 7 dias até ontem)</a></p>
          <p className="mt-3 text-xs text-slate-500">Cada linha conta matrículas grátis feitas no período (uma por aluno e curso). &quot;Estudando&quot; = concluiu alguma aula nos últimos 7 dias.</p>
        </div>
      )}
    </Caixa>
  );

  return (
    <>
      <Titulo>De onde vêm as vendas</Titulo>

      <form className="mb-6 inline-flex max-w-full flex-wrap items-center gap-0.5 rounded-xl border border-slate-200 bg-white p-1 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        {(Object.keys(PERIODOS) as Periodo[]).map((p) => (
          <button key={p} name="periodo" value={p} className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-[13px] transition-colors ${p === periodo ? "bg-slate-100 font-semibold text-marca-900 shadow-[inset_0_0_0_1px_rgba(15,23,42,0.06)]" : "font-medium text-slate-500 hover:text-marca-900"}`}>
            {PERIODOS[p]}
          </button>
        ))}
      </form>

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Numero rotulo="Vendas no período" valor={String(vendas.length)} detalhe={formatarPreco(total)} cor="verde" dica="Pagamentos confirmados no período escolhido." />
        <Numero rotulo="Com origem conhecida" valor={vendas.length ? `${Math.round((identificadas / vendas.length) * 100)}%` : "—"} detalhe={`${identificadas} de ${vendas.length}`} dica="Quantas vendas têm o lugar de onde a pessoa veio. O resto entrou digitando o endereço ou por um link sem marca. Conta a partir do dia em que esta função foi publicada." />
        <Numero rotulo="Cadastros grátis" valor={String(pessoasCadastradas)} detalhe={`${cadastros.length} ${cadastros.length === 1 ? "matrícula" : "matrículas"} em cursos grátis`} cor="laranja" dica="Pessoas que se matricularam num curso gratuito no período. Conta a partir do dia em que esta função foi publicada." />
        <Numero rotulo="O que mais vende" valor={melhor?.nome ?? "—"} detalhe={melhor ? `${melhor.qtd} ${melhor.qtd === 1 ? "venda" : "vendas"} · ${formatarPreco(melhor.total)}` : "ainda sem dados"} cor="laranja" dica="O lugar que trouxe mais dinheiro no período." />
      </div>

      <div className="space-y-6">
        <Caixa titulo="Criar link de divulgação" acao={ajudaGerador}>
          <GeradorLinks site={SITE_OFICIAL} paginas={paginasUnicas} />
        </Caixa>
        {caixaLinks}
        {caixaEstudos}
        {caixaVendas}
      </div>
    </>
  );
}
