import { ESTADOS } from "@/lib/estados";

/**
 * Mapa do Brasil em "quadradinhos" (um por estado, na posição aproximada do mapa), pintado do mais claro
 * (pouco) ao azul-marinho (muito), com a lista dos estados que mais aparecem ao lado.
 * Funciona sem internet e sem arquivo de mapa: cada estado é só um quadrado numa grade.
 */

// [coluna, linha] de cada estado na grade (8 x 8).
const POSICAO: Record<string, [number, number]> = {
  RR: [2, 0], AP: [4, 0],
  AM: [2, 1], PA: [3, 1], MA: [4, 1], CE: [5, 1], RN: [6, 1],
  AC: [0, 2], RO: [1, 2], MT: [2, 2], TO: [3, 2], PI: [4, 2], PE: [5, 2], PB: [6, 2],
  MS: [2, 3], GO: [3, 3], DF: [4, 3], BA: [5, 3], AL: [6, 3],
  SP: [3, 4], MG: [4, 4], ES: [5, 4], SE: [6, 4],
  PR: [3, 5], RJ: [4, 5],
  SC: [3, 6],
  RS: [3, 7],
};
const NOME = Object.fromEntries(ESTADOS);

export function MapaBrasil({ valores, formatar = (n) => n.toLocaleString("pt-BR"), unidade, semEstado = 0, rotuloSemEstado = "sem estado informado" }: {
  valores: Record<string, number>;
  formatar?: (n: number) => string;
  /** Palavra depois do número na lista (ex.: "alunos", "vendas") */
  unidade?: string;
  /** Quantos ficaram de fora por não ter estado no cadastro */
  semEstado?: number;
  rotuloSemEstado?: string;
}) {
  const max = Math.max(1, ...Object.values(valores));
  const total = Object.values(valores).reduce((a, b) => a + b, 0);
  const ranking = Object.entries(valores).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  // Intensidade: raiz quadrada, para estados pequenos não sumirem perto de SP.
  const cor = (v: number) => {
    if (!v) return { background: "#eef2f7", color: "#94a3b8" };
    const t = Math.sqrt(v / max);
    const a = 0.12 + t * 0.88;
    return { background: `rgba(11, 50, 131, ${a.toFixed(2)})`, color: a > 0.5 ? "#fff" : "#011749" };
  };

  return (
    <div className="grid gap-6 md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      <div>
        <div className="mx-auto grid max-w-[340px] grid-cols-8 gap-1.5" role="img" aria-label="Mapa do Brasil por estado">
          {Object.entries(POSICAO).map(([uf, [c, l]]) => {
            const v = valores[uf] ?? 0;
            return (
              <div
                key={uf}
                title={`${NOME[uf] ?? uf}: ${formatar(v)}${unidade ? ` ${unidade}` : ""}`}
                className="grid aspect-square place-items-center rounded-lg text-[10px] font-bold sm:text-[11px]"
                style={{ gridColumn: c + 1, gridRow: l + 1, ...cor(v) }}
              >
                {uf}
              </div>
            );
          })}
        </div>
        <div className="mx-auto mt-3 flex max-w-[340px] items-center gap-2 text-[11px] text-slate-500">
          <span>menos</span>
          <span className="h-2 flex-1 rounded-full" style={{ background: "linear-gradient(90deg, rgba(11,50,131,0.12), rgba(11,50,131,1))" }} />
          <span>mais</span>
        </div>
      </div>

      <div>
        {!ranking.length ? (
          <p className="text-sm text-slate-500">Ainda não há estado informado no período.</p>
        ) : (
          <ul className="space-y-2.5">
            {ranking.slice(0, 7).map(([uf, v], i) => (
              <li key={uf}>
                <div className="flex items-baseline justify-between gap-2 text-sm">
                  <span className="min-w-0 truncate text-marca-900">
                    <span className="mr-2 inline-block w-4 text-xs text-slate-400">{i + 1}</span>
                    {NOME[uf] ?? uf}
                  </span>
                  <span className="shrink-0 font-semibold text-marca-900">
                    {formatar(v)} <span className="text-xs font-normal text-slate-400">{total ? `${Math.round((v / total) * 100)}%` : ""}</span>
                  </span>
                </div>
                <div className="mt-1 h-1.5 rounded-full bg-slate-100">
                  <div className="h-1.5 rounded-full bg-marca-700" style={{ width: `${(v / max) * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        )}
        {semEstado > 0 && <p className="mt-4 text-xs text-slate-400">+ {formatar(semEstado)} {rotuloSemEstado}</p>}
      </div>
    </div>
  );
}
