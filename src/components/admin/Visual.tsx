import Link from "next/link";
import { Dica } from "@/components/admin/Dica";

/**
 * Peças visuais do painel (estilo novo): abas de filtro com contagem, iniciais do nome e barra de progresso.
 */

export interface AbaFiltro {
  rotulo: string;
  href: string;
  ativo: boolean;
  conta?: number;
  dica?: string;
}

/** Filtros em "botões grudados", iguais ao seletor de datas, com o número de cada um. */
export function FiltroAbas({ abas, className = "" }: { abas: AbaFiltro[]; className?: string }) {
  return (
    <div className={`inline-flex max-w-full flex-wrap items-center gap-0.5 rounded-xl border border-slate-200 bg-white p-1 shadow-[0_1px_2px_rgba(15,23,42,0.04)] ${className}`}>
      {abas.map((a) => {
        const link = (
          <Link
            key={a.href}
            href={a.href}
            scroll={false}
            aria-current={a.ativo ? "page" : undefined}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-[13px] transition-colors ${a.ativo ? "bg-slate-100 font-semibold text-marca-900 shadow-[inset_0_0_0_1px_rgba(15,23,42,0.06)]" : "font-medium text-slate-500 hover:text-marca-900"}`}
          >
            {a.rotulo}
            {a.conta !== undefined && (
              <span className={`rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${a.ativo ? "bg-marca-900 text-white" : "bg-slate-100 text-slate-500"}`}>{a.conta.toLocaleString("pt-BR")}</span>
            )}
          </Link>
        );
        return a.dica ? <Dica key={a.href} texto={a.dica}>{link}</Dica> : link;
      })}
    </div>
  );
}

const CORES_INICIAIS = ["bg-marca-100 text-marca-900", "bg-laranja-300/40 text-marca-900", "bg-emerald-100 text-emerald-800", "bg-sky-100 text-sky-800", "bg-rose-100 text-rose-800", "bg-violet-100 text-violet-800"];

/** Bolinha com as iniciais da pessoa (a cor depende do nome, sempre a mesma para a mesma pessoa). */
export function Iniciais({ nome, className = "" }: { nome: string; className?: string }) {
  const partes = nome.replace(/@.*/, "").split(/[\s._-]+/).filter(Boolean);
  const ini = ((partes[0]?.[0] ?? "?") + (partes.length > 1 ? partes[partes.length - 1][0] : "")).toUpperCase();
  let h = 0;
  for (const c of nome) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return (
    <span aria-hidden className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold ${CORES_INICIAIS[h % CORES_INICIAIS.length]} ${className}`}>
      {ini}
    </span>
  );
}

/** Barra fina de progresso (0 a 100). */
export function BarraProgresso({ pct, cor = "marca", className = "" }: { pct: number; cor?: "marca" | "verde" | "laranja"; className?: string }) {
  const fundo = cor === "verde" ? "bg-emerald-500" : cor === "laranja" ? "bg-laranja-500" : "bg-marca-700";
  return (
    <span className={`block h-1.5 overflow-hidden rounded-full bg-slate-100 ${className}`}>
      <span className={`block h-full rounded-full ${fundo}`} style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
    </span>
  );
}

/** Caixa branca para tabelas e listas, no mesmo estilo dos cartões. */
export const CLASSE_CAIXA = "rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]";
export const CLASSE_CABECALHO_TABELA = "border-b border-slate-100 bg-slate-50/60 text-[11px] uppercase tracking-wider text-slate-500";
