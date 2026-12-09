import { formatarPreco } from "@/lib/formatar";
import { nomeCampanha } from "@/lib/origem";
import { Dica } from "./Dica";
import { Itens, Recolhivel } from "@/components/ListaRecolhida";
import { CLASSE_CABECALHO_TABELA } from "./Visual";

/** Peças da página Financeiro > De onde vêm as vendas. */

export type ContaLink = { visitas: number; pessoas: Set<string>; matriculas: number; compras: number; certificados: number; cursosPagos: number; total: number; certMatricula: number };

export type LinhaLink = {
  chave: string;
  titulo: string;
  /** Onde foi postado · página */
  subtitulo?: string;
  c?: ContaLink;
  /** Botões Copiar / Tirar (só para link salvo) */
  acoes?: React.ReactNode;
  /** Chegou sem link salvo (Google, direto...) */
  semLink?: boolean;
};

export type LinhaOrigem = { nome: string; email: boolean; qtd: number; total: number; campanhas: Map<string, { qtd: number; total: number }> };

const pct = (n: number, de: number) => (de > 0 ? Math.round((n / de) * 100) : null);

function numeros(c?: ContaLink) {
  const visitas = c?.visitas ?? 0;
  const cadastros = c?.pessoas.size ?? 0;
  const compras = c?.compras ?? 0;
  const partes = [
    c?.certificados ? `${c.certificados} ${c.certificados === 1 ? "certificado" : "certificados"}` : "",
    c?.cursosPagos ? `${c.cursosPagos} ${c.cursosPagos === 1 ? "curso pago" : "cursos pagos"}` : "",
  ].filter(Boolean);
  const pagaram = c && cadastros > 0 ? (c.certMatricula / cadastros) * 100 : null;
  return { visitas, cadastros, compras, total: c?.total ?? 0, matriculas: c?.matriculas ?? 0, partes, pagaram };
}

const fmtPct = (v: number | null) => (v === null ? "—" : `${v.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`);

/** Dicas (ao passar o mouse) com o que antes ficava escrito embaixo de cada link. */
function dicaCadastros(n: ReturnType<typeof numeros>) {
  return (
    <>
      Pessoas que se matricularam num curso grátis por este link.
      {n.matriculas > n.cadastros && <> Foram {n.matriculas} matrículas (algumas pessoas em mais de um curso).</>}
      {n.visitas >= 10 && <> De cada 100 que entraram, {pct(n.cadastros, n.visitas)} se cadastraram.</>}
    </>
  );
}
function dicaCompras(n: ReturnType<typeof numeros>) {
  return (
    <>
      Compras de curso pago ou certificado.
      {n.partes.length > 0 && <> Comprou: {n.partes.join(" e ")}.</>}
      {n.visitas >= 10 && <> De cada 100 que entraram, {pct(n.compras, n.visitas)} compraram.</>}
    </>
  );
}
const DICA_PAGARAM = "A cada 100 pessoas cadastradas por aqui, quantas já pagaram um certificado (de qualquer curso), mesmo pagando por outro navegador.";

/* ================= Opção 1: tabela compacta ================= */

export function LinksTabela({ links, semLink }: { links: LinhaLink[]; semLink: LinhaLink[] }) {
  return (
    <>
      <TabelaLinks lista={links} />
      {semLink.length > 0 && (
        <>
          <p className="mb-2 mt-5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            <Dica texto="Pessoas que vieram por links antigos, por busca no Google, por outros sites ou digitando o endereço.">Chegaram sem link salvo</Dica>
          </p>
          <TabelaLinks lista={semLink} semLink />
        </>
      )}
    </>
  );
}

function TabelaLinks({ lista, semLink = false }: { lista: LinhaLink[]; semLink?: boolean }) {
  const th = "px-3 py-2.5 text-right font-semibold";
  return (
    <Recolhivel total={lista.length}>
      <div className="overflow-hidden rounded-xl border border-slate-200">
        {/* Computador: tabela */}
        <table className="hidden w-full table-fixed text-sm md:table">
          <colgroup><col /><col className="w-24" /><col className="w-32" /><col className="w-36" /><col className="w-32" /><col className="w-32" /></colgroup>
          <thead className={CLASSE_CABECALHO_TABELA}>
            <tr>
              <th className="px-4 py-2.5 text-left font-semibold">{semLink ? "Origem" : "Link"}</th>
              <th className={th}><Dica texto="Pessoas que entraram no site por este link.">Entraram</Dica></th>
              <th className={th}><Dica texto="Pessoas que se matricularam num curso grátis.">Cadastraram</Dica></th>
              <th className={th}><Dica texto="Compras de curso pago ou certificado.">Compraram</Dica></th>
              <th className={th}><Dica texto={DICA_PAGARAM}>Pagaram certificado</Dica></th>
              <th className="w-px px-4 py-2.5" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            <Itens>{lista.map((l) => <LinhaTabela key={l.chave} l={l} />)}</Itens>
          </tbody>
        </table>
        {/* Celular: uma linha por link, números lado a lado */}
        <div className="divide-y divide-slate-100 md:hidden">
          <Itens>{lista.map((l) => <LinhaCelular key={l.chave} l={l} />)}</Itens>
        </div>
      </div>
    </Recolhivel>
  );
}

function LinhaTabela({ l }: { l: LinhaLink }) {
  const n = numeros(l.c);
  const num = "px-3 py-3 text-right tabular-nums";
  return (
    <tr className={`${l.semLink ? "bg-slate-50/40" : ""} hover:bg-slate-50/60`}>
      <td className="px-4 py-3">
        <p className={`font-semibold ${l.semLink ? "text-slate-700" : "text-marca-900"}`}>{l.titulo}</p>
        {l.subtitulo && <p className="text-xs text-slate-500">{l.subtitulo}</p>}
      </td>
      <td className={num}><span className="font-semibold text-marca-900">{n.visitas}</span></td>
      <td className={num}>
        <Dica texto={dicaCadastros(n)}>
          <span className="font-semibold text-orange-600">{n.cadastros}</span>
          {n.visitas >= 10 && <span className="ml-1.5 text-xs text-slate-400">{pct(n.cadastros, n.visitas)}%</span>}
        </Dica>
      </td>
      <td className={num}>
        <Dica texto={dicaCompras(n)}>
          <span className="font-semibold text-emerald-700">{n.compras}</span>
          {n.compras > 0 && <span className="ml-1.5 text-xs text-slate-500">{formatarPreco(n.total)}</span>}
        </Dica>
      </td>
      <td className={num}><span className="text-slate-600">{fmtPct(n.pagaram)}</span></td>
      <td className="px-4 py-3 text-right">{l.acoes}</td>
    </tr>
  );
}

function LinhaCelular({ l }: { l: LinhaLink }) {
  const n = numeros(l.c);
  return (
    <div className={`px-4 py-3 ${l.semLink ? "bg-slate-50/40" : ""}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-marca-900">{l.titulo}</p>
          {l.subtitulo && <p className="truncate text-xs text-slate-500">{l.subtitulo}</p>}
        </div>
        {l.acoes}
      </div>
      <div className="mt-2 grid grid-cols-3 gap-2 text-center text-xs text-slate-500">
        <p><span className="block text-base font-bold text-marca-900">{n.visitas}</span>entraram</p>
        <Dica texto={dicaCadastros(n)} bloco><p><span className="block text-base font-bold text-orange-600">{n.cadastros}</span>cadastraram</p></Dica>
        <Dica texto={dicaCompras(n)} bloco><p><span className="block text-base font-bold text-emerald-700">{n.compras}</span>{n.compras > 0 ? formatarPreco(n.total) : "compraram"}</p></Dica>
      </div>
    </div>
  );
}

/* ================= Opção 2: cartões pequenos em grade ================= */

export function LinksCartoes({ links, semLink }: { links: LinhaLink[]; semLink: LinhaLink[] }) {
  return (
    <>
      <Recolhivel total={links.length}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Itens>{links.map((l) => <CartaoPequeno key={l.chave} l={l} />)}</Itens>
        </div>
      </Recolhivel>
      {semLink.length > 0 && (
        <>
          <p className="mb-2 mt-5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            <Dica texto="Pessoas que vieram por links antigos, por busca no Google, por outros sites ou digitando o endereço.">Chegaram sem link salvo</Dica>
          </p>
          <Recolhivel total={semLink.length}>
            <div className="grid gap-3 sm:grid-cols-2">
              <Itens>{semLink.map((l) => <CartaoPequeno key={l.chave} l={l} />)}</Itens>
            </div>
          </Recolhivel>
        </>
      )}
    </>
  );
}

function CartaoPequeno({ l }: { l: LinhaLink }) {
  const n = numeros(l.c);
  const max = Math.max(1, n.visitas, n.cadastros, n.compras);
  const barra = (v: number, cor: string) => <span className={`block h-1 rounded-full ${cor}`} style={{ width: `${v ? Math.max(4, (v / max) * 100) : 0}%` }} />;
  return (
    <div className={`rounded-xl border p-3.5 ${l.semLink ? "border-slate-200 bg-slate-50/60" : "border-slate-200 bg-white"}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-marca-900">{l.titulo}</p>
          {l.subtitulo && <p className="text-xs text-slate-500">{l.subtitulo}</p>}
        </div>
        {l.acoes}
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2 text-xs text-slate-500">
        <div>
          <p className="text-lg font-bold leading-none text-marca-900">{n.visitas}</p>
          <p className="mt-1">entraram</p>
          <div className="mt-1.5">{barra(n.visitas, "bg-marca-700")}</div>
        </div>
        <Dica texto={dicaCadastros(n)} bloco>
          <div>
            <p className="text-lg font-bold leading-none text-orange-600">{n.cadastros}</p>
            <p className="mt-1">cadastraram{n.visitas >= 10 && <span className="text-slate-400"> · {pct(n.cadastros, n.visitas)}%</span>}</p>
            <div className="mt-1.5">{barra(n.cadastros, "bg-laranja-500")}</div>
          </div>
        </Dica>
        <Dica texto={dicaCompras(n)} bloco>
          <div>
            <p className="text-lg font-bold leading-none text-emerald-700">{n.compras}</p>
            <p className="mt-1 truncate">{n.compras > 0 ? formatarPreco(n.total) : "compraram"}</p>
            <div className="mt-1.5">{barra(n.compras, "bg-emerald-500")}</div>
          </div>
        </Dica>
      </div>
      {n.pagaram !== null && (
        <Dica texto={DICA_PAGARAM}>
          <p className="mt-2.5 text-[11px] text-slate-500">Pagaram certificado: <strong className="text-emerald-700">{fmtPct(n.pagaram)}</strong> dos cadastrados</p>
        </Dica>
      )}
    </div>
  );
}

/* ================= Opção 3: funil em linha ================= */

export function LinksFunil({ links, semLink }: { links: LinhaLink[]; semLink: LinhaLink[] }) {
  return (
    <>
      <Recolhivel total={links.length}>
        <ul className="divide-y divide-slate-100">
          <Itens>{links.map((l) => <LinhaFunil key={l.chave} l={l} />)}</Itens>
        </ul>
      </Recolhivel>
      {semLink.length > 0 && (
        <>
          <p className="mt-4 border-t border-slate-200 pt-4 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            <Dica texto="Pessoas que vieram por links antigos, por busca no Google, por outros sites ou digitando o endereço.">Chegaram sem link salvo</Dica>
          </p>
          <Recolhivel total={semLink.length}>
            <ul className="divide-y divide-slate-100">
              <Itens>{semLink.map((l) => <LinhaFunil key={l.chave} l={l} />)}</Itens>
            </ul>
          </Recolhivel>
        </>
      )}
    </>
  );
}

function LinhaFunil({ l }: { l: LinhaLink }) {
  const n = numeros(l.c);
  const seta = (v: number | null) => (
    <span className="flex flex-col items-center px-1 text-[10px] leading-tight text-slate-400">
      <span aria-hidden>→</span>
      {v !== null && n.visitas >= 10 && <span>{v}%</span>}
    </span>
  );
  const bolha = (v: number, rot: string, cor: string) => (
    <span className={`inline-flex min-w-[78px] flex-col items-center rounded-lg px-2 py-1 ${cor}`}>
      <span className="text-base font-bold leading-tight">{v}</span>
      <span className="text-[10px] font-medium opacity-80">{rot}</span>
    </span>
  );
  return (
    <li className="flex flex-col gap-2 py-3 md:flex-row md:items-center md:gap-4">
      <div className="min-w-0 md:w-64 md:shrink-0">
        <p className={`truncate text-sm font-semibold ${l.semLink ? "text-slate-700" : "text-marca-900"}`}>{l.titulo}</p>
        {l.subtitulo && <p className="truncate text-xs text-slate-500">{l.subtitulo}</p>}
      </div>
      <div className="flex flex-1 items-center">
        {bolha(n.visitas, "entraram", "bg-slate-100 text-marca-900")}
        {seta(pct(n.cadastros, n.visitas))}
        <Dica texto={dicaCadastros(n)}>{bolha(n.cadastros, "cadastraram", "bg-orange-50 text-orange-700")}</Dica>
        {seta(pct(n.compras, n.visitas))}
        <Dica texto={dicaCompras(n)}>{bolha(n.compras, "compraram", "bg-emerald-50 text-emerald-700")}</Dica>
        <span className="ml-3 hidden text-sm font-semibold text-marca-900 sm:inline">{n.compras > 0 ? formatarPreco(n.total) : ""}</span>
      </div>
      {l.acoes && <div className="md:ml-auto">{l.acoes}</div>}
    </li>
  );
}

/* ================= Vendas por origem ================= */

const CORES = ["bg-marca-700", "bg-laranja-500", "bg-emerald-500", "bg-sky-500", "bg-violet-500", "bg-rose-500", "bg-slate-400"];

/** Cada origem numa linha igual; as que têm detalhe (qual e-mail, quais campanhas) abrem só ao clicar. */
export function VendasPorOrigem({ linhas, total }: { linhas: LinhaOrigem[]; total: number }) {
  return (
    <div>
      {/* Barra única com a fatia de cada origem */}
      <div className="mb-4 flex h-2.5 overflow-hidden rounded-full bg-slate-100">
        {linhas.map((l, i) => (
          <span key={l.nome} className={CORES[i % CORES.length]} style={{ width: `${total ? (l.total / total) * 100 : 0}%` }} title={l.nome} />
        ))}
      </div>
      <ul className="divide-y divide-slate-100">
        {linhas.map((l, i) => {
          const fatia = total ? Math.round((l.total / total) * 100) : 0;
          const cabeca = (
            <div className="flex items-center gap-3 py-2.5 text-sm">
              <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${CORES[i % CORES.length]}`} aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold text-marca-900">{l.nome}</span>
                <span className="block text-xs text-slate-500">{l.qtd} {l.qtd === 1 ? "venda" : "vendas"} · {fatia}% do total</span>
              </span>
              <span className="shrink-0 text-right font-semibold text-marca-900 tabular-nums">{formatarPreco(l.total)}</span>
              <span className={`w-4 shrink-0 text-center text-base text-slate-400 transition-transform group-open:rotate-90 ${l.campanhas.size ? "" : "invisible"}`} aria-hidden>›</span>
            </div>
          );
          if (!l.campanhas.size) return <li key={l.nome}>{cabeca}</li>;
          return (
            <li key={l.nome}>
              <details className="group">
                <summary className="cursor-pointer list-none hover:bg-slate-50/60 [&::-webkit-details-marker]:hidden">{cabeca}</summary>
                <div className="mb-3 ml-5 rounded-xl bg-slate-50 p-3">
                  <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">{l.email ? "Qual e-mail trouxe a venda" : "Campanhas"}</p>
                  <ul className="space-y-1 text-sm">
                    {[...l.campanhas].sort((a, b) => b[1].total - a[1].total || b[1].qtd - a[1].qtd).map(([c, n]) => (
                      <li key={c} className="flex items-baseline justify-between gap-2">
                        <span className="min-w-0 truncate text-marca-900">{nomeCampanha(c)}</span>
                        <span className="shrink-0 text-slate-600">{n.qtd} {n.qtd === 1 ? "venda" : "vendas"} · <strong className="text-marca-900">{formatarPreco(n.total)}</strong></span>
                      </li>
                    ))}
                  </ul>
                </div>
              </details>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
