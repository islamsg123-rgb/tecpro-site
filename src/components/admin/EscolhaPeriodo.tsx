import Link from "next/link";
import { dataCurtaDia, type PeriodoLido, type Periodo } from "@/lib/periodo-painel";

/**
 * Seletor de período em "botões grudados" (Hoje | 7 dias | Este mês | ...) com "Personalizado" e as datas ao lado,
 * no estilo dos painéis de vendas. Usado no Financeiro e no Painel rápido.
 */
export function EscolhaPeriodo({ caminho, p, opcoes, hoje, padrao = "hoje", ancora, className = "mb-6" }: {
  caminho: string; p: PeriodoLido; opcoes: { id: Periodo; rotulo: string }[]; hoje: string;
  /** O período que a tela abre sem nada no endereço */
  padrao?: Periodo;
  /** Parte da página para onde voltar depois de trocar (ex.: "matriculas") */
  ancora?: string;
  className?: string;
}) {
  const fim = ancora ? `#${ancora}` : "";
  const item = (ativo: boolean) =>
    `whitespace-nowrap rounded-lg px-3 py-1.5 text-[13px] transition-colors ${ativo ? "bg-slate-100 font-semibold text-marca-900 shadow-[inset_0_0_0_1px_rgba(15,23,42,0.06)]" : "font-medium text-slate-500 hover:text-marca-900"}`;
  const faixa = p.de === p.ate ? dataCurtaDia(p.de) : `${dataCurtaDia(p.de)} – ${dataCurtaDia(p.ate)}`;
  return (
    <div className={`flex flex-wrap items-center gap-x-3 gap-y-2 ${className}`}>
      <div className="relative flex max-w-full flex-wrap items-center gap-0.5 rounded-xl border border-slate-200 bg-white p-1 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        {opcoes.map((o) => (
          <Link
            key={o.id}
            href={`${o.id === padrao ? caminho : `${caminho}?periodo=${o.id}`}${fim}`}
            scroll={!ancora}
            aria-current={p.periodo === o.id ? "page" : undefined}
            className={item(p.periodo === o.id)}
          >
            {o.rotulo}
          </Link>
        ))}
        <details open={p.periodo === "personalizado"} className="group">
          <summary className={`list-none cursor-pointer [&::-webkit-details-marker]:hidden ${item(p.periodo === "personalizado")}`}>Personalizado</summary>
          <form action={`${caminho}${fim}`} className="absolute z-30 mt-2 flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xl">
            <input type="hidden" name="periodo" value="personalizado" />
            <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600">
              De
              <input type="date" name="de" required max={hoje} defaultValue={p.de} className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-marca-900" />
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600">
              Até
              <input type="date" name="ate" required max={hoje} defaultValue={p.ate} className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-marca-900" />
            </label>
            <button className="rounded-lg bg-marca-900 px-4 py-2 text-sm font-semibold text-white hover:bg-marca-800">Ver período</button>
          </form>
        </details>
      </div>
      <span className="inline-flex items-center gap-1.5 text-[13px] text-slate-500">
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" aria-hidden><rect x="3.5" y="5" width="17" height="15" rx="2" /><path d="M3.5 9.5h17M8 3v4M16 3v4" /></svg>
        {faixa}
      </span>
    </div>
  );
}
