"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { lugarDoCaminho } from "@/lib/online";
import { origemDaVisita, type OrigemVisita } from "@/lib/origem";
import { CHAVE_VISITANTE } from "@/lib/visitante";

/**
 * Conta de onde vem o público (Google, Instagram, direto...) para o painel "De onde vem o público"
 * e para os links de divulgação. Manda 1 aviso por visita. A equipe do painel não conta.
 */
export const CHAVE_EQUIPE = "tecpro:equipe";

function visitante(): string | null {
  try {
    let v = localStorage.getItem(CHAVE_VISITANTE);
    if (!v) {
      v = typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
      localStorage.setItem(CHAVE_VISITANTE, v);
    }
    return v;
  } catch {
    return null; // sem armazenamento (aba anônima bloqueada): não conta
  }
}

/**
 * De onde veio ESTA visita (Google, Instagram, direto...). Descoberta uma vez por aba, na página de chegada,
 * e mandada só no 1º sinal (do dia) para o painel "De onde vem o público".
 */
const CHAVE_VISITA = "tecpro:visita";
type Visita = { dia: string; o: OrigemVisita | null; enviado: boolean };
const hojeBR = () => new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });

function lerVisita(): Visita | null {
  try {
    return JSON.parse(sessionStorage.getItem(CHAVE_VISITA) ?? "null") as Visita | null;
  } catch {
    return null;
  }
}
function guardarVisita(v: Visita) {
  try {
    sessionStorage.setItem(CHAVE_VISITA, JSON.stringify(v));
  } catch {
    /* sem armazenamento: só não conta a origem */
  }
}
/** Na 1ª página da aba: descobre a origem. Se a aba ficou aberta e virou o dia, conta de novo com a mesma origem. */
function prepararVisita() {
  const salvo = lerVisita();
  const hoje = hojeBR();
  if (salvo?.dia === hoje) return;
  let o: OrigemVisita | null = salvo ? salvo.o : null;
  if (!salvo) {
    try {
      o = origemDaVisita(new URL(window.location.href), document.referrer, window.location.hostname, navigator.userAgent);
    } catch {
      o = null;
    }
  }
  guardarVisita({ dia: hoje, o, enviado: false });
}

function eEquipe(): boolean {
  try {
    if (localStorage.getItem(CHAVE_EQUIPE) === "1") return true;
  } catch {
    /* segue */
  }
  return document.cookie.split("; ").includes("tecpro_modo_aluno=1");
}

export function SinalOnline() {
  const pathname = usePathname();

  useEffect(() => {
    if (!lugarDoCaminho(pathname)) return;
    if ((navigator as Navigator & { webdriver?: boolean }).webdriver) return;
    prepararVisita();
    // Um único aviso por visita (por aba, por dia), só para contar de onde a pessoa veio.
    // O sinal de 1 por minuto do antigo "Online agora" foi retirado para gastar menos na Vercel.
    const visita = lerVisita();
    if (!visita || visita.enviado || !visita.o || eEquipe()) return;
    const v = visitante();
    if (!v) return;
    guardarVisita({ ...visita, enviado: true });
    fetch("/api/online", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ v, c: window.location.pathname, o: visita.o }),
      keepalive: true,
    }).catch(() => undefined);
  }, [pathname]);

  return null;
}
