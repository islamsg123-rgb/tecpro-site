"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { areaDoCaminho } from "./MenuLateral";

const brl = (c: number) => (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/**
 * Cantinho do menu, só no Financeiro: "Vendas do mês: R$ X de R$ META · 56% da meta" com a barra de progresso.
 * O dono define a meta ali mesmo (botão "Definir meta" / "Mudar").
 */
export function MetaDoMes() {
  const pathname = usePathname();
  const noFinanceiro = areaDoCaminho(pathname) === "financeiro";
  const [d, setD] = useState<{ meta: number; vendido: number } | null>(null);
  const [editando, setEditando] = useState(false);
  const [valor, setValor] = useState("");
  const [salvando, setSalvando] = useState(false);

  const buscar = () => fetch("/api/admin/meta", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((j) => j && setD(j)).catch(() => {});
  useEffect(() => {
    if (noFinanceiro && !d) buscar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [noFinanceiro]);
  if (!noFinanceiro || !d) return null;

  const pct = d.meta ? Math.round((d.vendido / d.meta) * 100) : 0;
  const falta = Math.max(0, d.meta - d.vendido);

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    setSalvando(true);
    await fetch("/api/admin/meta", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reais: valor }) }).catch(() => {});
    setSalvando(false);
    setEditando(false);
    buscar();
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xs font-semibold text-slate-500">Vendas do mês</p>
          <p className="mt-0.5 text-lg font-bold text-marca-900">{brl(d.vendido)}</p>
          {d.meta > 0 && <p className="text-[11px] text-slate-500">de {brl(d.meta)}</p>}
        </div>
        {d.meta > 0 && (
          <p className="text-right">
            <span className="block text-lg font-bold text-emerald-600">{pct}%</span>
            <span className="block text-[11px] text-slate-500">da meta</span>
          </p>
        )}
      </div>
      {d.meta > 0 && (
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100">
          <div className="h-2 rounded-full bg-gradient-to-r from-laranja-400 to-emerald-500" style={{ width: `${Math.min(100, pct)}%` }} />
        </div>
      )}
      {editando ? (
        <form onSubmit={salvar} className="mt-3 flex items-center gap-2">
          <label className="sr-only" htmlFor="meta-valor">Meta do mês em reais</label>
          <input id="meta-valor" inputMode="decimal" autoFocus value={valor} onChange={(e) => setValor(e.target.value)} placeholder="Ex.: 10000" className="w-full min-w-0 rounded-lg border border-slate-300 px-2 py-1.5 text-sm" />
          <button disabled={salvando} className="shrink-0 rounded-lg bg-marca-900 px-3 py-1.5 text-xs font-semibold text-white">{salvando ? "..." : "Salvar"}</button>
        </form>
      ) : (
        <div className="mt-2 flex items-center justify-between gap-2 border-t border-slate-100 pt-2 text-[11px] text-slate-500">
          <span>{d.meta > 0 ? (falta ? <>Faltam <strong className="text-emerald-700">{brl(falta)}</strong></> : <strong className="text-emerald-700">Meta batida!</strong>) : "Sem meta definida"}</span>
          <button type="button" onClick={() => { setValor(d.meta ? String(d.meta / 100) : ""); setEditando(true); }} className="font-semibold text-marca-700 hover:underline">
            {d.meta > 0 ? "Mudar" : "Definir meta"}
          </button>
        </div>
      )}
    </div>
  );
}
