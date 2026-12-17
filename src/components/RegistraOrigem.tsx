"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import {
  COOKIE_ORIGEM, COOKIE_ORIGEM_PRIMEIRA, DIAS_ORIGEM, DIAS_ORIGEM_PRIMEIRA, PARAM_PRIMEIRA, PARAM_VISITANTE,
  descobrirOrigem, origemDoCookie, origemParaCookie,
} from "@/lib/origem";
import { CHAVE_VISITANTE } from "@/lib/visitante";

const lerCookie = (nome: string) => document.cookie.split("; ").find((c) => c.startsWith(nome + "="))?.slice(nome.length + 1);
const gravarCookie = (nome: string, valor: string, dias: number) => {
  document.cookie = `${nome}=${valor}; path=/; max-age=${dias * 86400}; samesite=lax`;
};

/**
 * Chegou pelo botão "Abrir no Chrome/Safari" do aviso do Instagram: adota o mesmo código de visitante
 * e a mesma "primeira origem" do navegador do Instagram, e tira essas marcas do endereço.
 */
function receberPassagem() {
  const u = new URL(window.location.href);
  const v = u.searchParams.get(PARAM_VISITANTE);
  const o1 = u.searchParams.get(PARAM_PRIMEIRA);
  if (!v && !o1) return;
  try {
    if (v && /^[a-z0-9-]{8,64}$/i.test(v)) localStorage.setItem(CHAVE_VISITANTE, v);
  } catch {
    /* sem armazenamento */
  }
  // o1 já vem no formato do cookie (codificado), igual ao que estava no navegador do Instagram.
  if (o1 && /^[A-Za-z0-9%._~-]{1,200}$/.test(o1) && origemDoCookie(o1) && !lerCookie(COOKIE_ORIGEM_PRIMEIRA)) gravarCookie(COOKIE_ORIGEM_PRIMEIRA, o1, DIAS_ORIGEM_PRIMEIRA);
  u.searchParams.delete(PARAM_VISITANTE);
  u.searchParams.delete(PARAM_PRIMEIRA);
  window.history.replaceState(window.history.state, "", u.pathname + u.search + u.hash);
}

/** Guarda por onde a pessoa chegou ao site (Instagram, Google...), para o painel saber de onde veio cada venda. */
export function RegistraOrigem() {
  const pathname = usePathname();
  useEffect(() => {
    if (pathname.startsWith("/admin")) return;
    try {
      receberPassagem();
    } catch {
      /* segue */
    }
    try {
      const o = descobrirOrigem(new URL(window.location.href), document.referrer, window.location.hostname, navigator.userAgent);
      if (o) gravarCookie(COOKIE_ORIGEM, origemParaCookie(o), DIAS_ORIGEM);
      // Primeira chegada: grava uma vez só. Quem já tinha origem guardada (de antes desta função) começa por ela.
      if (!lerCookie(COOKIE_ORIGEM_PRIMEIRA)) {
        const primeira = lerCookie(COOKIE_ORIGEM) ?? (o ? origemParaCookie(o) : null);
        if (primeira) gravarCookie(COOKIE_ORIGEM_PRIMEIRA, primeira, DIAS_ORIGEM_PRIMEIRA);
      }
    } catch {
      /* sem cookie: a venda só fica sem origem */
    }
    // Só na chegada: a página anterior (referrer) não muda nas trocas de página internas.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}
