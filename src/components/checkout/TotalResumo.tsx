"use client";

import { useEffect, useState } from "react";
import { formatarPreco } from "@/lib/formatar";

/** Nome do aviso que o formulário de pagamento dispara quando o total muda (ex.: cupom aplicado). */
export const EVENTO_TOTAL = "tecpro:total";
/** Aviso de que o "+1 certificado" foi marcado (detail = valor do extra em centavos, 0 = desmarcado). */
export const EVENTO_EXTRA = "tecpro:extra";

/** Pedido do resumo ao formulário para marcar/desmarcar o "+1 certificado" (detail = true/false). */
export const EVENTO_MARCAR_EXTRA = "tecpro:marcar-extra";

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
      <p className="font-extrabold text-marca-900">Seu pedido: 2 certificados</p>
      <p className="flex justify-between gap-3 text-slate-600"><span>1. {rotulo}</span><span>{formatarPreco(valorCentavos)}</span></p>
      <p className="flex justify-between gap-3 font-semibold text-green-700"><span>2. Certificado extra (outro curso)</span><span>{formatarPreco(extra)}</span></p>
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

/** Oferta do "+1 certificado" no resumo do pedido: é o primeiro quadro que o aluno vê (no celular fica no topo). */
export function OfertaExtra({ extraCentavos, precoCheioCentavos }: { extraCentavos: number; precoCheioCentavos: number }) {
  const marcado = useExtra() > 0;
  const trocar = () => window.dispatchEvent(new CustomEvent(EVENTO_MARCAR_EXTRA, { detail: !marcado }));
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={marcado}
      onClick={trocar}
      className={`mt-5 block w-full overflow-hidden rounded-2xl border-2 text-left transition ${marcado ? "border-green-600 bg-green-50" : "border-laranja-500 bg-laranja-300/15 hover:bg-laranja-300/25"}`}
    >
      <span className={`block px-4 py-1.5 text-center text-xs font-extrabold uppercase tracking-widest ${marcado ? "bg-green-600 text-white" : "bg-laranja-500 text-marca-900"}`}>
        {marcado ? "Você vai levar 2 certificados" : "Oferta especial"}
      </span>
      <span className="flex items-start gap-3 p-4">
        <span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-2 ${marcado ? "border-green-600 bg-green-600 text-white" : "border-laranja-500 bg-white"}`}>
          {marcado && <svg viewBox="0 0 20 20" fill="currentColor" className="h-4 w-4"><path d="M7.6 14.2 3.4 10l1.4-1.4 2.8 2.8 7.6-7.6 1.4 1.4z" /></svg>}
        </span>
        <span>
          <span className="block font-extrabold leading-snug text-marca-900">
            Leve +1 certificado por <span className={marcado ? "text-green-700" : "text-laranja-600"}>{formatarPreco(extraCentavos)}</span>
          </span>
          {precoCheioCentavos > extraCentavos && <span className="block text-xs text-slate-400 line-through">De {formatarPreco(precoCheioCentavos)}</span>}
          <span className="mt-1 block text-sm text-slate-600">
            {marcado ? "1 para este curso + 1 para outro curso que você concluir. Não vence." : "Use em outro curso que você concluir. Não vence."}
          </span>
        </span>
      </span>
    </button>
  );
}
