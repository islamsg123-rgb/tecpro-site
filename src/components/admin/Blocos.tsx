import Link from "next/link";
import { formatarPreco } from "@/lib/formatar";
import { nomeMes } from "@/lib/painel-resumo";
import { Dica } from "./Dica";

/** Peças visuais reaproveitadas nas páginas do painel. */

/** `descricao` não aparece mais na tela (pedido do usuário 2026-12-09: telas limpas, sem texto explicativo embaixo do título; as dicas ao passar o mouse continuam). */
export function Titulo({ children, acao }: { children: React.ReactNode; acao?: React.ReactNode; descricao?: React.ReactNode }) {
  return (
    <div className="mb-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight text-marca-900 sm:text-[28px]">{children}</h1>
        {acao}
      </div>
    </div>
  );
}

type Cor = "marca" | "verde" | "laranja" | "vermelho" | "cinza";
const COR_LINHA: Record<Cor, string> = { marca: "#0b3283", verde: "#10b981", laranja: "#ffa500", vermelho: "#ef4444", cinza: "#94a3b8" };
const COR_PONTO: Record<Cor, string> = { marca: "bg-marca-700", verde: "bg-emerald-500", laranja: "bg-laranja-500", vermelho: "bg-red-500", cinza: "bg-slate-400" };

/** Mini gráfico de linha dentro do cartão (tendência dos últimos dias). */
export function MiniGrafico({ serie, cor = "marca" }: { serie: number[]; cor?: Cor }) {
  if (serie.length < 2) return null;
  const max = Math.max(1, ...serie);
  const pts = serie.map((v, i) => `${((i / (serie.length - 1)) * 100).toFixed(1)},${(28 - (v / max) * 24).toFixed(1)}`);
  const id = `g${cor}`;
  return (
    <svg viewBox="0 0 100 30" preserveAspectRatio="none" className="h-8 w-20 shrink-0 sm:w-24" aria-hidden>
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={COR_LINHA[cor]} stopOpacity="0.25" />
          <stop offset="1" stopColor={COR_LINHA[cor]} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`M0,30 L${pts.join(" L")} L100,30 Z`} fill={`url(#${id})`} />
      <polyline points={pts.join(" ")} fill="none" stroke={COR_LINHA[cor]} strokeWidth={2} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** Etiqueta "▲ 12% vs anterior" (verde quando sobe, vermelho quando cai). */
export function Variacao({ pct, texto = "vs anterior", inverter = false }: { pct: number | null | undefined; texto?: string; inverter?: boolean }) {
  if (pct === null || pct === undefined) return <span className="text-xs text-slate-400">sem base no período anterior</span>;
  const bom = inverter ? pct <= 0 : pct >= 0;
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5 whitespace-nowrap text-xs">
      <span className={`inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 font-semibold ${bom ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-600"}`}>
        {pct >= 0 ? "▲" : "▼"} {Math.abs(pct)}%
      </span>
      <span className="text-slate-500">{texto}</span>
    </span>
  );
}

export function Numero({ rotulo, valor, detalhe, href, cor = "marca", dica, variacao, serie, textoVariacao }: {
  rotulo: string; valor: string; detalhe?: string; href?: string; cor?: Cor; dica?: React.ReactNode;
  /** % de mudança contra o período anterior (mostra a etiqueta ▲/▼) */
  variacao?: number | null;
  /** Valores dia a dia para o mini gráfico do cartão */
  serie?: number[];
  textoVariacao?: string;
}) {
  const temRodape = variacao !== undefined || (serie && serie.length > 1);
  const conteudo = (
    <>
      <p className="flex items-center gap-2 text-sm text-slate-500">
        <span className={`h-2 w-2 shrink-0 rounded-full ${COR_PONTO[cor]}`} aria-hidden />
        {rotulo}
      </p>
      <p className="mt-2 font-display text-2xl font-bold tracking-tight text-marca-900 sm:text-[28px]">{valor}</p>
      {detalhe && <p className="mt-1 text-xs text-slate-500">{detalhe}</p>}
      {temRodape && (
        <div className="mt-3 flex flex-wrap items-end justify-between gap-x-2 gap-y-2">
          {variacao !== undefined ? <Variacao pct={variacao} texto={textoVariacao} /> : <span />}
          {serie && <MiniGrafico serie={serie} cor={cor === "cinza" ? "marca" : cor} />}
        </div>
      )}
    </>
  );
  const cls = "relative block h-full rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]";
  const cartao = href ? <Link href={href} className={`${cls} transition-shadow hover:border-slate-300 hover:shadow-md`}>{conteudo}</Link> : <div className={cls}>{conteudo}</div>;
  if (!dica) return cartao;
  return (
    <Dica texto={<>{dica}{href && <span className="mt-1 block text-white/70">Clique para ver a lista.</span>}</>} bloco temLink={Boolean(href)}>
      {cartao}
    </Dica>
  );
}

export function Caixa({ titulo, acao, children, className = "", subtitulo }: { titulo: string; acao?: React.ReactNode; children: React.ReactNode; className?: string; subtitulo?: string }) {
  return (
    <section className={`min-w-0 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-6 ${className}`}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-base font-bold text-marca-900">{titulo}</h2>
          {subtitulo && <p className="mt-0.5 text-xs text-slate-500">{subtitulo}</p>}
        </div>
        {acao}
      </div>
      {children}
    </section>
  );
}

export function LinkVerTudo({ href, children = "Ver tudo" }: { href: string; children?: React.ReactNode }) {
  return <Link href={href} className="text-sm font-semibold text-marca-700 hover:text-laranja-600">{children} →</Link>;
}

export function Vazio({ children }: { children: React.ReactNode }) {
  return <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">{children}</p>;
}

/** Aviso quando a tabela nova ainda não foi criada no Supabase. */
export function AvisoSql({ arquivo = "painel-completo.sql" }: { arquivo?: string }) {
  return (
    <p className="mb-6 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
      <strong>Falta um passo no banco:</strong> rode o arquivo <code>{arquivo}</code> no Supabase (SQL Editor &gt; New query &gt; colar &gt; Run).
      Até lá, esta parte não consegue salvar.
    </p>
  );
}

/** Faturamento dos últimos meses em barras. */
export function GraficoMensal({ meses }: { meses: { mes: string; centavos: number; quantidade: number }[] }) {
  const max = Math.max(1, ...meses.map((m) => m.centavos));
  return (
    <div>
      <div className="flex h-44 items-end gap-1.5 sm:gap-2" role="img" aria-label="Faturamento por mês">
        {meses.map((m, i) => {
          const ultimo = i === meses.length - 1;
          return (
            <div key={m.mes} className="group relative flex h-full flex-1 flex-col justify-end">
              <div
                className={`rounded-t-md ${ultimo ? "bg-laranja-500" : "bg-marca-700/80 group-hover:bg-marca-700"}`}
                style={{ height: `${Math.max(m.centavos ? 3 : 0.5, (m.centavos / max) * 100)}%` }}
              />
              <span className="pointer-events-none absolute -top-8 left-1/2 z-10 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-marca-900 px-2 py-1 text-xs text-white group-hover:block">
                {formatarPreco(m.centavos)} · {m.quantidade} pag.
              </span>
            </div>
          );
        })}
      </div>
      <div className="mt-2 flex gap-1.5 sm:gap-2">
        {meses.map((m) => (
          <span key={m.mes} className="flex-1 text-center text-[10px] text-slate-500 sm:text-xs">{nomeMes(m.mes)}</span>
        ))}
      </div>
    </div>
  );
}

/** Quanto entrou por Pix, cartão e boleto. */
export function PorForma({ porForma }: { porForma: Record<string, { centavos: number; quantidade: number }> }) {
  const linhas = [
    { k: "PIX", rotulo: "Pix", cor: "bg-emerald-500" },
    { k: "CREDIT_CARD", rotulo: "Cartão de crédito", cor: "bg-marca-700" },
    { k: "BOLETO", rotulo: "Boleto", cor: "bg-laranja-500" },
  ];
  const total = Math.max(1, linhas.reduce((s, l) => s + (porForma[l.k]?.centavos ?? 0), 0));
  return (
    <ul className="space-y-4">
      {linhas.map((l) => {
        const v = porForma[l.k] ?? { centavos: 0, quantidade: 0 };
        return (
          <li key={l.k}>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="font-semibold text-marca-900">{l.rotulo}</span>
              <span className="text-slate-500">
                <strong className="text-marca-900">{formatarPreco(v.centavos)}</strong> · {v.quantidade} {v.quantidade === 1 ? "pagamento" : "pagamentos"}
              </span>
            </div>
            <div className="mt-1.5 h-2.5 rounded-full bg-slate-100">
              <div className={`h-2.5 rounded-full ${l.cor}`} style={{ width: `${(v.centavos / total) * 100}%` }} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

const corSituacao = {
  ativo: "bg-green-100 text-green-800",
  inativo: "bg-red-100 text-red-700",
  interessado: "bg-blue-100 text-blue-800",
} as const;

const nomeSituacao: Record<keyof typeof corSituacao, string> = { ativo: "ativo", inativo: "parado", interessado: "nunca abriu aula" };

const dicaSituacao: Record<keyof typeof corSituacao, string> = {
  ativo: "Estudou alguma aula nos últimos 30 dias.",
  inativo: "Tem curso, mas não estuda há mais de 30 dias. Bom momento para chamar no WhatsApp.",
  interessado: "Fez cadastro, mas ainda não abriu nenhuma aula (ou não tem curso).",
};

export function EtiquetaAluno({ s }: { s: keyof typeof corSituacao }) {
  return (
    <Dica texto={dicaSituacao[s]}>
      <span className={`inline-block rounded-full px-2.5 py-1 text-xs font-semibold ${corSituacao[s]}`}>{nomeSituacao[s]}</span>
    </Dica>
  );
}

export const dataCurta = (iso: string | null | undefined) =>
  iso ? new Date(iso.length === 10 ? `${iso}T12:00:00` : iso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }) : "—";
