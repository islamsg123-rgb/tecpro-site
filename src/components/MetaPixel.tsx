"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

/**
 * Pixel da Meta (Facebook/Instagram Ads). Mede visitas e matrículas vindas dos anúncios.
 * Mesmas regras do Google Analytics: não roda no painel (/admin) nem nos aparelhos da equipe.
 */
export const META_PIXEL_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID || "1715715619993960";

type Fbq = ((...a: unknown[]) => void) & { callMethod?: (...a: unknown[]) => void; queue?: unknown[]; push?: unknown; loaded?: boolean; version?: string };
type Janela = Window & { fbq?: Fbq; _fbq?: Fbq };

function equipe(): boolean {
  try {
    return localStorage.getItem("tecpro:equipe") === "1";
  } catch {
    return false;
  }
}

/** Dispara um evento padrão do pixel (ex.: "CompleteRegistration"). Não faz nada se o pixel não carregou. */
export function eventoMeta(nome: string, dados?: Record<string, unknown>) {
  (window as Janela).fbq?.("track", nome, dados);
}

export function MetaPixel() {
  const pathname = usePathname();

  useEffect(() => {
    if (!META_PIXEL_ID || pathname.startsWith("/admin") || equipe()) return;
    const w = window as Janela;
    if (!w.fbq) {
      const f: Fbq = function fbq(...a: unknown[]) {
        if (f.callMethod) f.callMethod(...a);
        else f.queue!.push(a);
      };
      f.push = f;
      f.loaded = true;
      f.version = "2.0";
      f.queue = [];
      w.fbq = f;
      if (!w._fbq) w._fbq = f;
      const s = document.createElement("script");
      s.async = true;
      s.src = "https://connect.facebook.net/en_US/fbevents.js";
      document.head.appendChild(s);
      w.fbq("init", META_PIXEL_ID);
    }
    // Cada troca de página conta como uma visualização.
    w.fbq("track", "PageView");
  }, [pathname]);

  return null;
}
