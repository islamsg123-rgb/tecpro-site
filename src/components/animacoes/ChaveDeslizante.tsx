"use client";

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

/**
 * "Aba deslizante": grupo de botões/links em pílula em que o fundo colorido da opção escolhida
 * escorrega até a nova opção, em vez de pular de uma para outra.
 *
 * Cada opção dentro de `children` precisa ter o atributo data-ativo="1" quando for a escolhida
 * (e NÃO deve pintar o próprio fundo: quem pinta é a barrinha deslizante).
 */
export function ChaveDeslizante({ children, className = "", corAtiva, ...resto }: {
  children: ReactNode;
  className?: string;
  /** Classes de cor da barrinha (ex.: "bg-laranja-500 shadow-sm"). */
  corAtiva: string;
} & Omit<React.HTMLAttributes<HTMLDivElement>, "className" | "children">) {
  const caixa = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ x: number; w: number; h: number; y: number } | null>(null);
  // Na primeira vez a barrinha aparece já no lugar, sem deslizar.
  const [animar, setAnimar] = useState(false);

  useLayoutEffect(() => {
    const el = caixa.current;
    if (!el) return;
    const medir = () => {
      const ativo = el.querySelector<HTMLElement>('[data-ativo="1"]');
      const novo = ativo ? { x: ativo.offsetLeft, y: ativo.offsetTop, w: ativo.offsetWidth, h: ativo.offsetHeight } : null;
      // Só atualiza se mudou (evita redesenhar sem parar).
      setPos((p) => (p && novo && p.x === novo.x && p.y === novo.y && p.w === novo.w && p.h === novo.h) || (!p && !novo) ? p : novo);
    };
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    const t = requestAnimationFrame(() => setAnimar(true));
    return () => { ro.disconnect(); cancelAnimationFrame(t); };
  });

  return (
    <div ref={caixa} className={`relative isolate ${className}`} {...resto}>
      {pos && (
        <span
          aria-hidden
          className={`chave-barrinha pointer-events-none absolute left-0 top-0 -z-10 rounded-full ${corAtiva} ${animar ? "chave-barrinha-anima" : ""}`}
          style={{ width: pos.w, height: pos.h, transform: `translate(${pos.x}px, ${pos.y}px)` }}
        />
      )}
      {children}
    </div>
  );
}
