"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { removerLink } from "@/app/admin/financeiro/origem/acoes";

/** Copiar o link salvo de novo, ou tirá-lo da lista (os números continuam contando). */
export function BotoesLinkSalvo({ id, url }: { id: string; url: string }) {
  const router = useRouter();
  const [copiado, setCopiado] = useState(false);
  const [certeza, setCerteza] = useState(false);
  const [tirando, iniciar] = useTransition();

  async function copiar() {
    try {
      await navigator.clipboard.writeText(url);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2500);
    } catch {
      /* sem permissão */
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      <button type="button" onClick={copiar} className="rounded-full bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-700">
        {copiado ? "Copiado!" : "Copiar link"}
      </button>
      {certeza ? (
        <>
          <button
            type="button"
            disabled={tirando}
            onClick={() => iniciar(async () => { await removerLink(id); router.refresh(); })}
            className="rounded-full bg-red-600 px-3 py-1.5 font-semibold text-white hover:bg-red-700 disabled:opacity-60"
          >
            {tirando ? "Tirando..." : "Sim, tirar"}
          </button>
          <button type="button" onClick={() => setCerteza(false)} className="px-1 font-semibold text-slate-500 hover:text-marca-900">
            Cancelar
          </button>
        </>
      ) : (
        <button type="button" onClick={() => setCerteza(true)} className="rounded-full border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-600 hover:border-red-400 hover:text-red-600">
          Tirar da lista
        </button>
      )}
    </div>
  );
}
