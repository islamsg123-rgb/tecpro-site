"use client";

import { useEffect, useState } from "react";
import { formatarPreco } from "@/lib/formatar";

/** Nome do aviso que o formulário de pagamento dispara quando o total muda (ex.: cupom aplicado). */
export const EVENTO_TOTAL = "tecpro:total";
/** Aviso de que o "+1 certificado" foi marcado (detail = valor do extra em centavos, 0 = desmarcado). */
export const EVENTO_EXTRA = "tecpro:extra";

function useExtra(): number {
  const [extra, setExtra] = useState(0);
  useEffect(() => {
    const ouvir = (ev: Event) => setExtra(Number((ev as CustomEvent<number>).detail) || 0);
    window.addEventListener(EVENTO_EXTRA, ouvir);
    return () => window.removeEventListener(EVENTO_EXTRA, ouvir);
  }, []);
  return extra;
}

/** Duas linhas no resumo quando o aluno marca o "+1 certificado" no pagamento. */
export function LinhasExtra({ rotulo, valorCentavos }: { rotulo: string; valorCentavos: number }) {
  const extra = useExtra();
  if (!extra) return null;
  return (
    <div className="mt-4 space-y-1.5 border-t border-slate-100 pt-4 text-sm">
      <p className="flex justify-between gap-3 text-slate-600"><span>{rotulo}</span><span>{formatarPreco(valorCentavos)}</span></p>
      <p className="flex justify-between gap-3 font-semibold text-laranja-600"><span>+1 certificado extra</span><span>{formatarPreco(extra)}</span></p>
    </div>
  );
}

/** Valor do "Total" no resumo ao lado do checkout. Acompanha o cupom aplicado no formulário. */
export function TotalResumo({ valorCentavos, riscadoCentavos }: { valorCentavos: number; riscadoCentavos?: number }) {
  const [valor, setValor] = useState(valorCentavos);
  const extra = useExtra();
  useEffect(() => {
    const ouvir = (ev: Event) => {
      const v = Number((ev as CustomEvent<number>).detail);
      if (Number.isFinite(v)) setValor(v);
    };
    window.addEventListener(EVENTO_TOTAL, ouvir);
    return () => window.removeEventListener(EVENTO_TOTAL, ouvir);
  }, []);
  const base = valorCentavos + extra;
  const riscado = valor < base ? base : riscadoCentavos;
  return (
    <span className="text-right">
      {riscado !== undefined && riscado > valor && (
        <span className="block text-xs text-slate-400 line-through">{formatarPreco(riscado)}</span>
      )}
      <span className="font-display text-2xl font-extrabold text-marca-900">{formatarPreco(valor)}</span>
    </span>
  );
}
