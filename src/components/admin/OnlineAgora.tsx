"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { OnlineGA, ItemGA } from "@/lib/ga-tempo-real";

/**
 * "Online agora", com os números do Google Analytics (tempo real).
 * Atualiza sozinho a cada 1 minuto SÓ enquanto a aba do painel está na tela; com a aba escondida, para.
 * O botão "Atualizar" busca na hora.
 */

export type RespostaOnlineGA = (Partial<OnlineGA> & { configurado: boolean; erro?: string }) | null;

const INTERVALO = 60_000;

export function useOnlineGA() {
  const [dados, setDados] = useState<RespostaOnlineGA>(null);
  const [buscando, setBuscando] = useState(false);
  const ultimo = useRef(0);

  const buscar = useCallback(async (agora = false) => {
    setBuscando(true);
    ultimo.current = Date.now();
    try {
      const r = await fetch(`/api/admin/online${agora ? "?agora=1" : ""}`, { cache: "no-store" });
      const j = (await r.json()) as RespostaOnlineGA;
      setDados((antes) => (j && j.erro && antes?.agora ? { ...antes, erro: j.erro } : j));
    } catch {
      setDados((antes) => (antes ? { ...antes, erro: "Sem conexão." } : { configurado: true, erro: "Sem conexão." }));
    }
    setBuscando(false);
  }, []);

  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const agendar = () => {
      clearTimeout(t);
      if (document.visibilityState === "visible") t = setTimeout(() => buscar().then(agendar), INTERVALO);
    };
    buscar().then(agendar);
    const aoMudar = () => {
      if (document.visibilityState !== "visible") return clearTimeout(t);
      if (Date.now() - ultimo.current > INTERVALO) buscar().then(agendar);
      else agendar();
    };
    document.addEventListener("visibilitychange", aoMudar);
    return () => {
      clearTimeout(t);
      document.removeEventListener("visibilitychange", aoMudar);
    };
  }, [buscar]);

  return { dados, buscando, atualizar: () => buscar(true) };
}

const hora = (iso?: string) =>
  iso ? new Date(iso).toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" }) : "";

export function OnlineAgora({ podeConfigurar }: { podeConfigurar: boolean }) {
  const { dados, buscando, atualizar } = useOnlineGA();
  const a = dados?.agora;
  const m = dados?.meiaHora;

  return (
    <section className="mb-6 min-w-0 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2.5 text-base font-bold text-marca-900">
          <span className="relative flex h-3 w-3" aria-hidden>
            {!!a?.total && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />}
            <span className={`relative inline-flex h-3 w-3 rounded-full ${a?.total ? "bg-emerald-500" : "bg-slate-300"}`} />
          </span>
          Online agora
          {a && <span className="font-display text-2xl font-bold text-marca-900">{a.total}</span>}
          {a && <span className="text-sm font-normal text-slate-500">{a.total === 1 ? "pessoa nos últimos 5 min" : "pessoas nos últimos 5 min"}</span>}
        </h2>
        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-400">
            {dados?.erro ? dados.erro : dados?.atualizadoEm ? `Visto às ${hora(dados.atualizadoEm)} · atualiza a cada 1 min` : dados ? "" : "Carregando..."}
          </span>
          {dados?.configurado !== false && <BotaoAtualizar buscando={buscando} onClick={atualizar} />}
        </div>
      </div>

      {dados?.configurado === false && (
        <p className="mt-4 rounded-xl border border-laranja-500/40 bg-laranja-300/20 p-4 text-sm text-marca-900">
          Falta ligar o painel ao Google Analytics.{" "}
          {podeConfigurar ? "É preciso colocar GA_PROPRIEDADE_ID e GA_CREDENCIAIS na Vercel (passo a passo com o suporte do site)." : "Peça ao responsável pelo site."}
        </p>
      )}

      {a && m && (
        <>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <Bloco titulo="Na loja" agora={a.loja} meia={m.loja} explica="Página inicial, catálogo, páginas dos cursos, cadastro e pagamento." />
            <Bloco titulo="No portal do aluno" agora={a.portal} meia={m.portal} explica="Área do aluno: meus cursos, aulas, provas e certificado." />
          </div>
          <p className="mt-2 text-xs text-slate-500">
            Nos últimos 30 minutos: <strong className="text-marca-900">{m.total}</strong> {m.total === 1 ? "pessoa" : "pessoas"} no site. Quem passou pela loja e pelo portal aparece nos dois.
          </p>
          <div className="mt-4 grid gap-3 md:grid-cols-3">
            <Lista titulo="Páginas sendo vistas (30 min)" itens={dados?.paginas ?? []} />
            <Lista titulo="Aparelho" itens={dados?.aparelhos ?? []} />
            <Lista titulo="Cidades" itens={dados?.cidades ?? []} />
          </div>
          <p className="mt-3 text-xs text-slate-400">
            Números do Google Analytics (tempo real). Quem bloqueia o Analytics no navegador não aparece.{" "}
            <a href="https://analytics.google.com/analytics/web/#/realtime" target="_blank" rel="noreferrer" className="font-semibold text-marca-700 underline hover:text-laranja-600">
              Abrir no Google Analytics
            </a>
          </p>
        </>
      )}
    </section>
  );
}

function Bloco({ titulo, agora, meia, explica }: { titulo: string; agora: number; meia: number; explica: string }) {
  return (
    <div className="rounded-xl bg-slate-50 p-4" title={explica}>
      <div className="flex items-baseline justify-between gap-2">
        <span className="font-bold text-marca-900">{titulo}</span>
        <span className="text-sm text-slate-500">
          <strong className="text-2xl text-marca-900">{agora}</strong> agora
        </span>
      </div>
      <p className="mt-1 text-xs text-slate-500">{meia} nos últimos 30 min</p>
    </div>
  );
}

function Lista({ titulo, itens }: { titulo: string; itens: ItemGA[] }) {
  return (
    <div className="min-w-0 rounded-xl bg-slate-50 p-4">
      <p className="text-sm font-bold text-marca-900">{titulo}</p>
      {itens.length ? (
        <ul className="mt-2 space-y-1 text-sm text-slate-600">
          {itens.slice(0, 8).map((x) => (
            <li key={x.nome} className="flex justify-between gap-3">
              <span className="truncate">{x.nome}</span>
              <span className="shrink-0 font-semibold text-marca-900">{x.n}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-sm text-slate-400">Ninguém agora.</p>
      )}
    </div>
  );
}

/** Botão "Atualizar" (redondo com setas). */
export function BotaoAtualizar({ buscando, onClick, escuro = false, compacto = false }: { buscando: boolean; onClick: () => void; escuro?: boolean; compacto?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={buscando}
      title="Buscar agora no Google Analytics"
      className={`flex items-center gap-1.5 rounded-full border font-semibold disabled:opacity-60 ${compacto ? "px-2.5 py-1.5 text-xs" : "px-3 py-1.5 text-sm"} ${
        escuro ? "border-white/25 text-white hover:border-white hover:bg-white/10" : "border-slate-300 text-marca-900 hover:border-marca-700 hover:bg-slate-50"
      }`}
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className={`h-4 w-4 ${buscando ? "animate-spin" : ""}`} aria-hidden>
        <path d="M21 12a9 9 0 1 1-2.64-6.36" />
        <path d="M21 3v6h-6" />
      </svg>
      <span className={compacto ? "sr-only sm:not-sr-only" : ""}>{buscando ? "Atualizando..." : "Atualizar"}</span>
    </button>
  );
}
