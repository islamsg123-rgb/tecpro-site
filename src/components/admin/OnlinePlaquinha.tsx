"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { BotaoAtualizar } from "./OnlineAgora";

/**
 * Plaquinha no canto do painel, em todas as telas: "Online agora · 8 na loja · 4 no portal".
 * Bem por cima, sem detalhes; o botão "Ver no Analytics" abre a página com os detalhes.
 * Não atualiza sozinha (economiza na Vercel): busca ao entrar no painel e no botão "Atualizar".
 */

export function OnlinePlaquinha() {
  const pathname = usePathname();
  const [n, setN] = useState<{ loja: number; aluno: number } | null>(null);
  const [buscando, setBuscando] = useState(false);

  // Busca uma vez ao entrar no painel e depois só quando clicar em "Atualizar".
  const buscar = useCallback(async () => {
    setBuscando(true);
    try {
      const r = await fetch("/api/admin/online?resumo=1", { cache: "no-store" });
      if (r.ok) setN(await r.json());
    } catch {
      /* fica o último número */
    }
    setBuscando(false);
  }, []);

  useEffect(() => {
    buscar();
  }, [buscar]);

  if (pathname === "/admin/online") return null;
  const total = n ? n.loja + n.aluno : 0;

  return (
    <div className="fixed bottom-4 right-4 z-40 flex items-center gap-2 rounded-full bg-neutral-950 py-1.5 pl-3.5 pr-1.5 text-xs text-white shadow-2xl ring-1 ring-white/15 print:hidden">
      <span className="relative flex h-2.5 w-2.5 shrink-0" aria-hidden>
        {total > 0 && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />}
        <span className={`relative inline-flex h-2.5 w-2.5 rounded-full ${total > 0 ? "bg-emerald-400" : "bg-white/30"}`} />
      </span>
      <span className="hidden font-semibold sm:inline">Online agora</span>
      <span className="text-white/80">
        <strong className="text-white">{n ? n.loja : "–"}</strong> na loja · <strong className="text-white">{n ? n.aluno : "–"}</strong> no portal
      </span>
      <BotaoAtualizar buscando={buscando} onClick={buscar} escuro compacto />
      <Link href="/admin/online" className="rounded-full bg-laranja-500 px-3 py-1.5 font-bold text-marca-900 hover:bg-laranja-400">
        Detalhes
      </Link>
    </div>
  );
}
