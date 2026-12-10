"use client";

import { useEffect, useState } from "react";
import { IconeMedalha } from "@/components/Icones";

/**
 * Faixa de comemoração que aparece na aula seguinte depois que o aluno conclui uma aula.
 * Mostra a medalha nova quando ele passa de um marco (1ª aula, 25%, metade, 75%).
 * Some sozinha depois de alguns segundos (ou no "x"). Tira o ?feita= do endereço para não repetir ao recarregar.
 */
export function CelebracaoAula({ numero, faltam, medalha }: { numero: number; faltam: number; medalha: string | null }) {
  const [aberta, setAberta] = useState(true);
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.has("feita")) {
      url.searchParams.delete("feita");
      window.history.replaceState(window.history.state, "", url.toString());
    }
    const t = setTimeout(() => setAberta(false), medalha ? 9000 : 6000);
    return () => clearTimeout(t);
  }, [medalha]);
  if (!aberta) return null;
  return (
    <div role="status" className="celebrar mt-4 flex items-center gap-4 rounded-2xl bg-marca-900 p-4 text-white shadow-xl shadow-marca-900/20">
      <span className="medalha-pula flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-laranja-500 text-marca-900 shadow-lg shadow-laranja-500/40">
        <IconeMedalha className="h-7 w-7" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-display font-bold">Aula {numero} concluída!</p>
        <p className="text-sm text-slate-300">
          {medalha ? <>Medalha nova: <strong className="text-laranja-500">{medalha}</strong></> : faltam === 1 ? "Falta só 1 aula. Continue assim!" : `Faltam ${faltam} aulas. Continue assim!`}
        </p>
      </div>
      <button type="button" onClick={() => setAberta(false)} className="shrink-0 rounded-full p-2 text-slate-400 hover:bg-white/10 hover:text-white" aria-label="Fechar">
        ✕
      </button>
    </div>
  );
}
