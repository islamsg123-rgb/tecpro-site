import Link from "next/link";
import type { PeriodoLido, Periodo } from "@/lib/periodo-painel";

/** Botões de período (Hoje, Ontem, ... e "Escolher datas") usados nas telas do Financeiro. */
export function EscolhaPeriodo({ caminho, p, opcoes, hoje, padrao = "hoje" }: {
  caminho: string; p: PeriodoLido; opcoes: { id: Periodo; rotulo: string }[]; hoje: string;
  /** O período que a tela abre sem nada no endereço */
  padrao?: Periodo;
}) {
  const chip = (ativo: boolean) =>
    `rounded-full border px-4 py-2 font-semibold ${ativo ? "border-marca-900 bg-marca-900 text-white" : "border-slate-300 bg-white text-marca-900 hover:border-marca-900"}`;
  return (
    <div className="mb-6 flex flex-wrap items-start gap-2 text-sm">
      {opcoes.map((o) => (
        <Link key={o.id} href={o.id === padrao ? caminho : `${caminho}?periodo=${o.id}`} aria-current={p.periodo === o.id ? "page" : undefined} className={chip(p.periodo === o.id)}>
          {o.rotulo}
        </Link>
      ))}
      <details open={p.periodo === "personalizado"} className="group basis-full sm:basis-auto">
        <summary className={`inline-flex cursor-pointer list-none items-center gap-1.5 [&::-webkit-details-marker]:hidden ${chip(p.periodo === "personalizado")}`}>
          Escolher datas
          <span aria-hidden className="inline-block transition-transform group-open:rotate-180">▾</span>
        </summary>
        <form action={caminho} className="mt-2 flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-4">
          <input type="hidden" name="periodo" value="personalizado" />
          <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600">
            De
            <input type="date" name="de" required max={hoje} defaultValue={p.de} className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-marca-900" />
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600">
            Até
            <input type="date" name="ate" required max={hoje} defaultValue={p.ate} className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-marca-900" />
          </label>
          <button className="rounded-full bg-laranja-500 px-5 py-2 text-sm font-semibold text-white hover:bg-laranja-600">Ver período</button>
        </form>
      </details>
    </div>
  );
}
