import Link from "next/link";

/**
 * Lista longa do painel, cortada NO SERVIDOR: só os 10 primeiros vão para a tela (página leve e rápida).
 * "Ver mais 10" abre a mesma página pedindo 10 a mais (ex.: ?lista=20), sem pular para o topo.
 * Cada lista da página usa a sua própria chave no endereço (ex.: "parados", "nunca").
 * (O <Recolhivel> corta no navegador, mas recebe a lista toda; para listas de milhares, use esta.)
 */

export const MOSTRAR_NA_LISTA = 10;

type Busca = Record<string, string | string[] | undefined>;

/** Quantos itens mostrar, lido do endereço (?lista=30). Mínimo 10. */
export function quantosMostrar(q: Busca, chave = "lista"): number {
  const v = Number(Array.isArray(q[chave]) ? q[chave]![0] : q[chave]);
  return Number.isFinite(v) && v > MOSTRAR_NA_LISTA ? Math.min(Math.floor(v), 100_000) : MOSTRAR_NA_LISTA;
}

/** Os itens que vão para a tela. Listas curtas (até 12) aparecem inteiras. */
export function cortarLista<T>(lista: T[], quantos: number): T[] {
  return lista.length <= quantos + 2 ? lista : lista.slice(0, quantos);
}

function montarLink(caminho: string, q: Busca, chave: string, valor: number | null, ancora: string) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(q)) {
    if (k === chave || v === undefined || v === "") continue;
    for (const x of Array.isArray(v) ? v : [v]) p.append(k, x);
  }
  if (valor) p.set(chave, String(valor));
  const qs = p.toString();
  return `${caminho}${qs ? `?${qs}` : ""}${valor ? "" : `#${ancora}`}`;
}

/** Botões "Ver mais 10" e "Mostrar menos", mantendo os filtros da página. */
export function VerMais({ total, caminho, q, chave = "lista", ancora }: {
  total: number; caminho: string; q: Busca; chave?: string; ancora: string;
}) {
  const quantos = quantosMostrar(q, chave);
  if (total <= MOSTRAR_NA_LISTA + 2) return null;
  const mostrando = Math.min(quantos, total);
  const falta = total - mostrando;
  const botao = "inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-4 py-2 font-semibold text-marca-900 hover:border-marca-900";
  return (
    <div className="mt-3 flex flex-wrap items-center justify-center gap-x-3 gap-y-2 text-sm">
      <span className="text-slate-500">Mostrando {mostrando} de {total}</span>
      {falta > 0 && (
        <Link href={montarLink(caminho, q, chave, quantos + MOSTRAR_NA_LISTA, ancora)} scroll={false} className={botao}>
          Ver mais {Math.min(MOSTRAR_NA_LISTA, falta)} <span aria-hidden>▾</span>
        </Link>
      )}
      {quantos > MOSTRAR_NA_LISTA && (
        <Link href={montarLink(caminho, q, chave, null, ancora)} className="font-semibold text-slate-500 underline underline-offset-4 hover:text-marca-900">
          Mostrar menos
        </Link>
      )}
    </div>
  );
}
