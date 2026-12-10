import { IconeCadeado, IconeMedalha } from "@/components/Icones";

/**
 * Medalhas do curso, calculadas só pelo progresso (nada novo no banco).
 * 1ª aula, 25%, metade, 75% e curso concluído.
 */
export const MEDALHAS = [
  { nome: "Primeira aula", ganhou: (feitas: number) => feitas >= 1, pct: 0 },
  { nome: "25% do curso", ganhou: (_: number, pct: number) => pct >= 25, pct: 25 },
  { nome: "Metade do caminho", ganhou: (_: number, pct: number) => pct >= 50, pct: 50 },
  { nome: "Reta final", ganhou: (_: number, pct: number) => pct >= 75, pct: 75 },
  { nome: "Curso concluído", ganhou: (_: number, pct: number) => pct >= 100, pct: 100 },
] as const;

export function medalhasGanhas(feitas: number, pct: number): number {
  return MEDALHAS.filter((m) => m.ganhou(feitas, pct)).length;
}

/** A medalha que o aluno acabou de ganhar ao passar de `antes` para `depois` aulas (ou null). */
export function medalhaNova(antes: number, depois: number, total: number): string | null {
  const pct = (n: number) => (total ? Math.round((n / total) * 100) : 0);
  const nova = MEDALHAS.find((m) => !m.ganhou(antes, pct(antes)) && m.ganhou(depois, pct(depois)));
  return nova ? nova.nome : null;
}

export function Conquistas({ feitas, pct, claro = false }: { feitas: number; pct: number; claro?: boolean }) {
  return (
    <div>
      <p className={`text-sm font-semibold ${claro ? "text-slate-300" : "text-slate-500"}`}>
        Suas medalhas: <strong className={claro ? "text-white" : "text-marca-900"}>{medalhasGanhas(feitas, pct)} de {MEDALHAS.length}</strong>
      </p>
      <ol className="mt-3 flex gap-2 sm:gap-3">
        {MEDALHAS.map((m) => {
          const ok = m.ganhou(feitas, pct);
          return (
            <li key={m.nome} className="flex w-14 flex-col items-center text-center sm:w-16" title={m.nome}>
              <span
                className={`flex h-11 w-11 items-center justify-center rounded-full sm:h-12 sm:w-12 ${
                  ok
                    ? "bg-laranja-500 text-marca-900 shadow-lg shadow-laranja-500/30"
                    : claro ? "bg-white/10 text-white/40" : "bg-slate-100 text-slate-300"
                }`}
              >
                {ok ? <IconeMedalha className="h-6 w-6" /> : <IconeCadeado className="h-5 w-5" />}
              </span>
              <span className={`mt-1.5 text-[11px] leading-tight ${ok ? (claro ? "font-semibold text-white" : "font-semibold text-marca-900") : claro ? "text-white/50" : "text-slate-400"}`}>
                {m.nome}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
