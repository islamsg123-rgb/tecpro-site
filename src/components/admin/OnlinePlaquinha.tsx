"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BotaoAtualizar, useOnlineGA } from "./OnlineAgora";

/**
 * Plaquinha no canto do painel, em todas as telas: "Online agora · 8 na loja · 4 no portal" (Google Analytics).
 * Atualiza a cada 1 minuto só com a aba do painel na tela; botão Atualizar busca na hora; "Detalhes" abre a página completa.
 */
export function OnlinePlaquinha() {
  const pathname = usePathname();
  if (pathname === "/admin/online") return null;
  return <Plaquinha />;
}

function Plaquinha() {
  const { dados, buscando, atualizar } = useOnlineGA();
  if (dados?.configurado === false) return null;
  const a = dados?.agora;
  const total = a?.total ?? 0;
  return (
    <div className="fixed bottom-4 right-4 z-40 flex items-center gap-2 rounded-full bg-neutral-950 py-1.5 pl-3.5 pr-1.5 text-xs text-white shadow-2xl ring-1 ring-white/15 print:hidden">
      <span className="relative flex h-2.5 w-2.5 shrink-0" aria-hidden>
        {total > 0 && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />}
        <span className={`relative inline-flex h-2.5 w-2.5 rounded-full ${total > 0 ? "bg-emerald-400" : "bg-white/30"}`} />
      </span>
      <span className="hidden font-semibold sm:inline">Online agora</span>
      <span className="text-white/80">
        <strong className="text-white">{a ? a.loja : "–"}</strong> na loja · <strong className="text-white">{a ? a.portal : "–"}</strong> no portal
      </span>
      <BotaoAtualizar buscando={buscando} onClick={atualizar} escuro compacto />
      <Link href="/admin/online" className="rounded-full bg-laranja-500 px-3 py-1.5 font-bold text-marca-900 hover:bg-laranja-400">
        Detalhes
      </Link>
    </div>
  );
}
