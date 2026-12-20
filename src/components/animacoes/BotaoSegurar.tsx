"use client";

import { useEffect, useRef, useState } from "react";

/**
 * "Segurar para confirmar": botão de ação perigosa do painel que só envia o formulário
 * depois de ficar apertado por alguns instantes (o fundo vai se enchendo).
 * Soltar antes cancela. Funciona com dedo, mouse e teclado (segurar Enter ou Espaço).
 */
export function BotaoSegurar({ children, className = "", corEnchendo = "bg-black/25", tempo = 1200, ...resto }: {
  children: React.ReactNode;
  className?: string;
  /** Cor da parte que vai enchendo. */
  corEnchendo?: string;
  /** Quanto tempo segurar, em milésimos de segundo. */
  tempo?: number;
} & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "className" | "children" | "type">) {
  const botao = useRef<HTMLButtonElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const liberado = useRef(false);
  const [segurando, setSegurando] = useState(false);
  const [dica, setDica] = useState(false);

  useEffect(() => () => clearTimeout(timer.current), []);

  const comecar = () => {
    if (segurando) return;
    setDica(false);
    setSegurando(true);
    timer.current = setTimeout(() => {
      setSegurando(false);
      liberado.current = true;
      const b = botao.current;
      b?.form?.requestSubmit(b);
      liberado.current = false;
      navigator.vibrate?.(30);
    }, tempo);
  };
  const parar = () => {
    if (!segurando) return;
    clearTimeout(timer.current);
    setSegurando(false);
    setDica(true);
  };

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button
        {...resto}
        ref={botao}
        type="submit"
        // Um clique comum (ou Enter num campo do formulário) não envia: precisa segurar.
        onClick={(e) => { if (!liberado.current) { e.preventDefault(); if (!segurando) setDica(true); } }}
        onPointerDown={(e) => { if (e.button === 0) { e.currentTarget.setPointerCapture?.(e.pointerId); comecar(); } }}
        onPointerUp={parar}
        onPointerCancel={parar}
        onContextMenu={(e) => e.preventDefault()}
        onKeyDown={(e) => { if ((e.key === "Enter" || e.key === " ") && !e.repeat) { e.preventDefault(); comecar(); } }}
        onKeyUp={(e) => { if (e.key === "Enter" || e.key === " ") parar(); }}
        onBlur={parar}
        className={`relative isolate select-none overflow-hidden [-webkit-touch-callout:none] ${className}`}
      >
        <span
          aria-hidden
          className={`absolute inset-y-0 left-0 -z-10 ${corEnchendo}`}
          style={{ width: segurando ? "100%" : "0%", transition: segurando ? `width ${tempo}ms linear` : "width 200ms ease-out" }}
        />
        {children}
      </button>
      {dica && <span role="status" className="text-xs font-semibold opacity-80">Segure o botão apertado até encher.</span>}
    </span>
  );
}
