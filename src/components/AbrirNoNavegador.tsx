"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

/**
 * Aviso "Abra no seu navegador" para quem abre o site pelo navegador de dentro do Instagram ou do Facebook
 * (link da bio, do direct, de anúncio). Lá dentro o login, o vídeo e o pagamento costumam falhar.
 * - Android: botão abre direto no Chrome (link intent://).
 * - iPhone: botão tenta abrir no Safari (x-safari-https://, iOS 17+) e o passo a passo ensina pelo menu "...".
 * Aparece 1 vez por aba (sessionStorage); "Continuar aqui mesmo" fecha. Nunca aparece no painel (/admin).
 * Teste no computador: ?simular-app=android ou ?simular-app=iphone no fim do endereço.
 */
const CHAVE = "tecpro:abrir-navegador";

type Sistema = "android" | "iphone";
type Janela = Window & { gtag?: (...a: unknown[]) => void };

const evento = (nome: string) => {
  try {
    (window as Janela).gtag?.("event", nome);
  } catch {
    /* sem Analytics: segue */
  }
};

function detectar(): { app: string; sistema: Sistema } | null {
  const simular = new URLSearchParams(window.location.search).get("simular-app");
  if (simular === "android" || simular === "iphone") return { app: "Instagram", sistema: simular };
  const ua = navigator.userAgent || "";
  const app = /Instagram/i.test(ua) ? "Instagram" : /FBAN|FBAV|FB_IAB|FBIOS|FB4A/i.test(ua) ? "Facebook" : null;
  if (!app) return null;
  return { app, sistema: /iPhone|iPad|iPod/i.test(ua) ? "iphone" : "android" };
}

/** Endereço atual sem o parâmetro de teste (mantém utm_*: a origem da visita continua contando). */
function enderecoAtual() {
  const u = new URL(window.location.href);
  u.searchParams.delete("simular-app");
  return u;
}

function linkAbrirFora(sistema: Sistema) {
  const u = enderecoAtual();
  if (sistema === "iphone") return `x-safari-${u.href}`;
  const resto = `${u.host}${u.pathname}${u.search}${u.hash}`;
  return `intent://${resto}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(u.href)};end`;
}

export function AbrirNoNavegador() {
  const pathname = usePathname();
  const [dados, setDados] = useState<{ app: string; sistema: Sistema } | null>(null);
  const [copiado, setCopiado] = useState(false);

  useEffect(() => {
    if (pathname.startsWith("/admin")) return;
    const d = detectar();
    if (!d) return;
    try {
      if (sessionStorage.getItem(CHAVE) && !window.location.search.includes("simular-app")) return;
    } catch {
      /* sem sessionStorage: mostra */
    }
    setDados(d);
    evento("aviso_navegador_app_visto");
    // Só na chegada: trocar de página dentro do site não abre de novo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!dados) return null;
  const { app, sistema } = dados;
  const iphone = sistema === "iphone";
  const navegador = iphone ? "Safari" : "Chrome";

  const fechar = () => {
    try {
      sessionStorage.setItem(CHAVE, "1");
    } catch {
      /* segue */
    }
    evento("aviso_navegador_app_continuou");
    setDados(null);
  };

  const copiar = async () => {
    const href = enderecoAtual().href;
    try {
      await navigator.clipboard.writeText(href);
    } catch {
      const t = document.createElement("textarea");
      t.value = href;
      document.body.appendChild(t);
      t.select();
      document.execCommand("copy");
      t.remove();
    }
    setCopiado(true);
    evento("aviso_navegador_app_copiou");
    setTimeout(() => setCopiado(false), 3000);
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-marca-900/70 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="abrir-navegador-titulo">
      {/* Seta apontando para o menu do app (canto de cima, à direita) */}
      <div className="pointer-events-none absolute right-3 top-2 flex flex-col items-end text-white">
        <svg viewBox="0 0 64 64" className="h-14 w-14 animate-bounce text-laranja-500" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M14 54 C 22 30, 34 18, 52 12" />
          <path d="M36 10 L 52 12 L 46 27" />
        </svg>
        <span className="mr-8 -mt-1 rounded-full bg-laranja-500 px-3 py-1 text-sm font-bold text-marca-900 shadow-lg">
          Toque em {iphone ? "•••" : "⋮"} aqui
        </span>
      </div>

      <div className="max-h-[85vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-5 pb-6 shadow-2xl">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-laranja-500/15 text-laranja-600">
            <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M14 4h6v6" /><path d="M20 4 11 13" /><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
            </svg>
          </div>
          <div>
            <h2 id="abrir-navegador-titulo" className="font-display text-xl font-bold leading-tight text-marca-900">
              Abra no {navegador} para continuar
            </h2>
            <p className="text-sm text-slate-500">Você está no navegador do {app}</p>
          </div>
        </div>

        <p className="mt-4 text-[15px] leading-snug text-slate-700">
          Aqui dentro do {app}, o login, as aulas em vídeo e o pagamento podem não funcionar direito. No {navegador} fica tudo mais rápido e seguro.
        </p>

        <a
          href={linkAbrirFora(sistema)}
          onClick={() => evento("aviso_navegador_app_abriu")}
          className="mt-5 block rounded-full bg-laranja-500 py-4 text-center text-lg font-bold text-marca-900 shadow-lg shadow-laranja-500/30 hover:bg-laranja-400"
        >
          Abrir no {navegador}
        </a>

        <div className="mt-5 rounded-2xl bg-slate-50 p-4">
          <p className="text-sm font-bold text-marca-900">Se não abrir, faça assim:</p>
          <ol className="mt-3 space-y-3 text-sm text-slate-700">
            <li className="flex items-start gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-marca-900 text-xs font-bold text-white">1</span>
              <span>
                Toque nos <strong className="rounded bg-white px-1.5 py-0.5 font-bold text-marca-900 shadow-sm">{iphone ? "•••" : "⋮"}</strong> no canto de cima, à direita
              </span>
            </li>
            <li className="flex items-start gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-marca-900 text-xs font-bold text-white">2</span>
              <span>
                Escolha <strong className="text-marca-900">{iphone ? "“Abrir no navegador externo”" : "“Abrir no Chrome”"}</strong>
                {iphone ? " (ou “Abrir no Safari”)" : " (ou “Abrir no navegador externo”)"}
              </span>
            </li>
          </ol>
          <button type="button" onClick={copiar} className="mt-4 w-full rounded-full border-2 border-marca-900/15 bg-white py-2.5 text-sm font-semibold text-marca-900 hover:border-marca-900/40">
            {copiado ? "Link copiado! Cole no seu navegador" : "Copiar o link do site"}
          </button>
        </div>

        <button type="button" onClick={fechar} className="mt-3 w-full rounded-full py-3 text-sm font-semibold text-slate-500 hover:text-marca-900">
          Continuar aqui mesmo
        </button>
      </div>
    </div>
  );
}
