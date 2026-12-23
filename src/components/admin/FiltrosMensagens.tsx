import Link from "next/link";
import { TIPOS_AJUDA, type TipoAjuda } from "@/lib/suporte";

/**
 * Filtros no topo de Suporte aos alunos e de Problemas relatados: Novas | Resolvidas e, embaixo,
 * as categorias (assuntos) com a quantidade de cada uma. Só aparecem as categorias que têm mensagem.
 */
export function FiltrosMensagens({ caminho, status, tipo, fila = "", mensagens }: {
  caminho: string; status: string; tipo: string;
  /** Grupo da fila escolhido nos quadros de cima (só no suporte): continua valendo ao trocar de categoria. */
  fila?: string;
  mensagens: { tipo: TipoAjuda }[];
}) {
  const link = (s: string, t: string, f = fila) => {
    const q = new URLSearchParams({ status: s, ...(t ? { tipo: t } : {}), ...(f ? { fila: f } : {}) });
    return `${caminho}?${q}`;
  };
  const conta = (t: string) => mensagens.filter((m) => m.tipo === t).length;
  const categorias = Object.entries(TIPOS_AJUDA).map(([id, rotulo]) => ({ id, rotulo, n: conta(id) })).filter((c) => c.n > 0 || c.id === tipo);
  return (
    <div className="mt-6 space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {[["novas", "Novas"], ["resolvidas", "Resolvidas"]].map(([s, r]) => (
          <Link key={s} href={link(s, tipo, "")} className={`rounded-full px-4 py-2 text-sm font-semibold ${status === s ? "bg-marca-900 text-white" : "border border-slate-200 bg-white text-slate-600 hover:border-marca-900"}`}>{r}</Link>
        ))}
      </div>
      <nav aria-label="Categorias" className="flex flex-wrap gap-2">
        {[{ id: "", rotulo: "Todas", n: mensagens.length }, ...categorias].map((c) => {
          const atual = tipo === c.id;
          return (
            <Link key={c.id || "todas"} href={link(status, c.id)} scroll={false} aria-current={atual ? "true" : undefined}
              className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm font-semibold ${atual ? "border-laranja-500 bg-laranja-500 text-marca-900" : "border-slate-200 bg-white text-slate-600 hover:border-marca-900 hover:text-marca-900"}`}>
              {c.rotulo} <span className={`text-xs ${atual ? "text-marca-900/70" : "text-slate-400"}`}>{c.n}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
