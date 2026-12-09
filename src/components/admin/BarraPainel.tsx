"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { ChavePaineis } from "./ChavePaineis";
import { EVENTO_ABRIR_MENU, NOME_AREA, areaDoCaminho, temDuasAreas, type Contadores, type Secao } from "./MenuLateral";
import { definirModoAluno } from "../VoltarAoPainel";
import { CHAVE_EQUIPE } from "../SinalOnline";

/**
 * Barra clara no topo do painel (ao lado do menu lateral): chave Gestão | Financeiro e o botão "Ver como aluno".
 * No celular, também tem o botão que abre o menu.
 */
export function BarraPainel({ secoes, contadores }: { secoes: Secao[]; contadores: Contadores }) {
  const pathname = usePathname();
  const router = useRouter();
  const area = areaDoCaminho(pathname);
  const duas = temDuasAreas(secoes);
  // Voltou ao painel: sai do modo "ver como aluno".
  useEffect(() => {
    definirModoAluno(false);
    // Este navegador é da equipe: não entra na contagem de "De onde vem o público".
    try {
      localStorage.setItem(CHAVE_EQUIPE, "1");
    } catch {
      /* sem armazenamento */
    }
  }, []);

  function verComoAluno() {
    definirModoAluno(true);
    router.push("/");
  }

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-[#f3f5f8]/90 backdrop-blur print:hidden">
      <div className="flex h-16 items-center gap-3 px-4 sm:px-6">
        {/* Celular: botão do menu e a marca */}
        <button
          type="button"
          onClick={() => window.dispatchEvent(new Event(EVENTO_ABRIR_MENU))}
          className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-slate-200 bg-white text-marca-900 md:hidden"
          aria-label="Abrir o menu"
        >
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden><path d="M4 7h16M4 12h16M4 17h16" /></svg>
        </button>
        <Link href="/admin" className="shrink-0 md:hidden" aria-label="Painel, início">
          <span className="flex items-center rounded-lg bg-marca-900 px-2 py-1">
            <Image src="/logo-tecpro.png" alt="Tecpro" width={80} height={29} className="h-6 w-auto" priority />
          </span>
        </Link>

        <div className="flex min-w-0 flex-1 justify-center md:justify-start">
          {duas ? (
            <ChavePaineis secoes={secoes} contadores={contadores} />
          ) : (
            <span className="truncate text-sm font-bold uppercase tracking-wider text-marca-900">{NOME_AREA[area]}</span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={verComoAluno}
            title="Abre o site como um aluno vê, sem nada do painel. Um botão no canto traz você de volta."
            className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-marca-900 shadow-sm hover:border-marca-900"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} className="h-5 w-5" aria-hidden>
              <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
              <circle cx="12" cy="12" r="3" />
            </svg>
            <span className="hidden md:inline">Ver como aluno</span>
          </button>
        </div>
      </div>
    </header>
  );
}
