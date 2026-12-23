import Link from "next/link";
import { TIPOS_AJUDA, type TipoAjuda } from "@/lib/suporte";

/**
 * Topo de Suporte aos alunos e de Problemas relatados: em cima, qual lista ver (ex.: Prioritários | Outros | Resolvidas);
 * embaixo, as categorias com a quantidade. Só aparecem as categorias que têm mensagem.
 */
export function FiltrosMensagens({ caminho, ver, tipo, listas, mensagens }: {
  caminho: string; ver: string; tipo: string;
  /** Sem `n` = não mostra quantidade. */
  listas: { id: string; rotulo: string; n?: number }[];
  /** Mensagens da lista aberta, para contar as categorias. */
  mensagens: { tipo: TipoAjuda }[];
}) {
  const categorias = Object.entries(TIPOS_AJUDA)
    .map(([id, rotulo]) => ({ id, rotulo, n: mensagens.filter((m) => m.tipo === id).length }))
    .filter((c) => c.n > 0 || c.id === tipo);
  return (
    <>
      <nav aria-label="Listas" className="inline-flex max-w-full gap-1 overflow-x-auto rounded-full border border-slate-200 bg-white p-1">
        {listas.map((l) => (
          <Link key={l.id} href={`${caminho}?ver=${l.id}`} aria-current={ver === l.id ? "true" : undefined}
            className={`flex items-center gap-2 whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold ${ver === l.id ? "bg-marca-900 text-white" : "text-slate-600 hover:text-marca-900"}`}>
            {l.rotulo} {l.n !== undefined && <span className={`text-xs ${ver === l.id ? "text-white/70" : "text-slate-400"}`}>{l.n}</span>}
          </Link>
        ))}
      </nav>
      <nav aria-label="Categorias" className="mt-4 flex gap-2 overflow-x-auto pb-1 sm:flex-wrap">
        {[{ id: "", rotulo: "Todas", n: mensagens.length }, ...categorias].map((c) => {
          const atual = tipo === c.id;
          return (
            <Link key={c.id || "todas"} href={`${caminho}?ver=${ver}${c.id ? `&tipo=${c.id}` : ""}`} scroll={false} aria-current={atual ? "true" : undefined}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold ${atual ? "bg-laranja-500 text-marca-900" : "text-slate-500 hover:bg-white hover:text-marca-900"}`}>
              {c.rotulo} <span className={`text-xs ${atual ? "text-marca-900/70" : "text-slate-400"}`}>{c.n}</span>
            </Link>
          );
        })}
      </nav>
    </>
  );
}
