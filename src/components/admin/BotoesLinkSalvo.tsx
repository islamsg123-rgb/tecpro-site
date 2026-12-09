"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { removerLink } from "@/app/admin/financeiro/origem/acoes";
import { Dica } from "./Dica";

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
    <div className="flex shrink-0 items-center justify-end gap-1.5 whitespace-nowrap text-xs">
      {certeza ? (
        <>
          <button
            type="button"
            disabled={tirando}
            onClick={() => iniciar(async () => { await removerLink(id); router.refresh(); })}
            className="rounded-full bg-red-600 px-2.5 py-1 font-semibold text-white hover:bg-red-700 disabled:opacity-60"
          >
            {tirando ? "Tirando..." : "Sim, tirar"}
          </button>
          <button type="button" onClick={() => setCerteza(false)} className="px-1 font-semibold text-slate-500 hover:text-marca-900">
            Cancelar
          </button>
        </>
      ) : (
        <>
          <Dica texto={url}>
            <button type="button" onClick={copiar} className="inline-flex items-center gap-1 rounded-full border border-emerald-600 bg-white px-2.5 py-1 font-semibold text-emerald-700 hover:bg-emerald-50">
              <svg viewBox="0 0 20 20" fill="currentColor" className="h-3.5 w-3.5" aria-hidden><path d="M7 3a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2H7Zm-4 4v9a2 2 0 0 0 2 2h7v-1.5H5a.5.5 0 0 1-.5-.5V7H3Z" /></svg>
              {copiado ? "Copiado!" : "Copiar"}
            </button>
          </Dica>
          <Dica texto="Tirar da lista (os números continuam contando)">
            <button type="button" onClick={() => setCerteza(true)} aria-label="Tirar da lista" className="inline-flex h-6 w-6 items-center justify-center rounded-full text-slate-400 hover:bg-red-50 hover:text-red-600">
              <svg viewBox="0 0 20 20" fill="currentColor" className="h-3.5 w-3.5" aria-hidden><path d="M8 2h4a1 1 0 0 1 1 1v1h3.5v1.5h-13V4H7V3a1 1 0 0 1 1-1Zm-3.5 5h11l-.8 9.1A2 2 0 0 1 12.7 18H7.3a2 2 0 0 1-2-1.9L4.5 7Z" /></svg>
            </button>
          </Dica>
        </>
      )}
    </div>
  );
}
