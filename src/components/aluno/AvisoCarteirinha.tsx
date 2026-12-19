"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { IconeCheck } from "@/components/Icones";

const CHAVE = "tecpro:aviso-carteirinha";
const DIAS_ESCONDIDO = 3;

// Google Analytics: quantas vezes o aviso foi visto, clicado (Saiba mais) e fechado.
type Janela = Window & { gtag?: (...a: unknown[]) => void };
const evento = (nome: string) => {
  try {
    (window as Janela).gtag?.("event", nome);
  } catch {}
};

/**
 * Faixa "Em breve: carteirinha de estudante" no topo de Meus cursos.
 * Mostra os 2 requisitos com o que o aluno já cumpriu. "Fechar" esconde por 3 dias neste aparelho.
 */
export function AvisoCarteirinha({ temCertificado, estudando }: { temCertificado: boolean; estudando: boolean }) {
  const [visivel, setVisivel] = useState(false);

  useEffect(() => {
    const ate = Number(localStorage.getItem(CHAVE) || 0);
    const mostrar = !ate || Date.now() > ate;
    setVisivel(mostrar);
    if (mostrar) evento("aviso_carteirinha_visto");
  }, []);

  if (!visivel) return null;

  const fechar = () => {
    localStorage.setItem(CHAVE, String(Date.now() + DIAS_ESCONDIDO * 86_400_000));
    setVisivel(false);
    evento("aviso_carteirinha_fechou");
  };

  const requisitos = [
    { ok: temCertificado, texto: "Concluir um curso e emitir pelo menos 1 certificado" },
    { ok: estudando, texto: "Estar estudando um curso" },
  ];

  return (
    <section className="relative mt-6 overflow-hidden rounded-3xl bg-gradient-to-br from-laranja-500 to-laranja-400 p-5 text-marca-900 shadow-lg shadow-laranja-500/20 sm:p-7">
      <button type="button" onClick={fechar} aria-label="Fechar aviso" className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full text-xl font-bold text-marca-900/70 hover:bg-white/30">
        ×
      </button>
      <span className="inline-block rounded-full bg-marca-900 px-3 py-1 text-xs font-bold uppercase tracking-wider text-laranja-400">Em breve</span>
      <h2 className="mt-3 pr-8 font-display text-xl font-extrabold leading-tight sm:text-3xl">Carteirinha de estudante: pague meia-entrada</h2>
      <p className="mt-2 max-w-2xl text-sm font-medium sm:text-base">
        Vem aí a carteirinha estudantil da FESN para alunos Tecpro: meia-entrada em cinemas, shows e eventos, carteirinha digital no celular e clube de descontos.
      </p>
      <div className="mt-4 rounded-2xl bg-white/40 p-4">
        <p className="text-sm font-bold">Para poder pedir, você vai precisar:</p>
        <ul className="mt-2 space-y-1.5 text-sm">
          {requisitos.map((r) => (
            <li key={r.texto} className="flex items-start gap-2">
              <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${r.ok ? "bg-green-600 text-white" : "border-2 border-marca-900/40"}`}>
                {r.ok && <IconeCheck className="h-3.5 w-3.5" />}
              </span>
              <span className={r.ok ? "font-semibold" : ""}>{r.texto}{r.ok && <span className="ml-1 font-bold text-green-800">· feito</span>}</span>
            </li>
          ))}
        </ul>
      </div>
      <Link href="/carteirinha" onClick={() => evento("aviso_carteirinha_clicou")} className="mt-4 inline-flex items-center rounded-full bg-marca-900 px-6 py-3 text-sm font-bold text-white hover:bg-marca-800">
        Saiba mais
      </Link>
    </section>
  );
}
