import Link from "next/link";

/**
 * Lista longa do painel, cortada NO SERVIDOR: só os 10 primeiros vão para a tela (página leve e rápida).
 * "Ver todos" abre a mesma página com ?lista=todos, aí sim com a lista inteira.
 * (O <Recolhivel> esconde no navegador, mas manda a lista toda; para listas de milhares de alunos, use esta.)
 */

export const MOSTRAR_NA_LISTA = 10;

type Busca = Record<string, string | string[] | undefined>;

export const listaAberta = (q: Busca) => q.lista === "todos";

/** Os itens que vão para a tela. */
export function cortarLista<T>(lista: T[], aberta: boolean, mostrar = MOSTRAR_NA_LISTA): T[] {
  return aberta || lista.length <= mostrar + 2 ? lista : lista.slice(0, mostrar);
}

/** Botão "Ver todos (N)" / "Mostrar menos", mantendo os filtros da página. */
export function VerTodos({ total, caminho, q, ancora, mostrar = MOSTRAR_NA_LISTA }: {
  total: number; caminho: string; q: Busca; ancora: string; mostrar?: number;
}) {
  if (total <= mostrar + 2) return null;
  const aberta = listaAberta(q);
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(q)) {
    if (k === "lista" || v === undefined) continue;
    for (const x of Array.isArray(v) ? v : [v]) p.append(k, x);
  }
  if (!aberta) p.set("lista", "todos");
  const qs = p.toString();
  const href = `${caminho}${qs ? `?${qs}` : ""}${aberta ? `#${ancora}` : ""}`;
  return (
    <div className="mt-3 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-sm">
      {!aberta && <span className="text-slate-500">Mostrando {mostrar} de {total}</span>}
      <Link
        href={href}
        scroll={aberta}
        className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-4 py-2 font-semibold text-marca-900 hover:border-marca-900"
      >
        {aberta ? "Mostrar menos" : `Ver todos (${total})`}
        <span aria-hidden className={`inline-block ${aberta ? "rotate-180" : ""}`}>▾</span>
      </Link>
    </div>
  );
}
