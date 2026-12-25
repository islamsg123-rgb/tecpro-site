"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { IconeCheck } from "@/components/Icones";
import { quererCarteirinha } from "@/app/minha-conta/acoes";

const CHAVE = "tecpro:aviso-carteirinha";
const DIAS_ESCONDIDO = 3;

// Google Analytics: quantas vezes o aviso foi visto, clicado (Saiba mais / Quero a minha) e fechado.
type Janela = Window & { gtag?: (...a: unknown[]) => void };
const evento = (nome: string) => {
  try {
    (window as Janela).gtag?.("event", nome);
  } catch {}
};

/**
 * Faixa "Em breve: carteirinha de estudante" no topo de Meus cursos.
 * Botão "Quero a minha" coloca o aluno na pré-lista e mostra os 2 requisitos com o que ele já cumpre.
 * "Fechar" esconde por 3 dias neste aparelho.
 */
export function AvisoCarteirinha({ temCertificado, estudando, naPreLista, venda = false }: { venda?: boolean; temCertificado: boolean; estudando: boolean; naPreLista: boolean }) {
  const [visivel, setVisivel] = useState(false);
  const [naLista, setNaLista] = useState(naPreLista);
  const [erro, setErro] = useState(false);
  const [salvando, iniciar] = useTransition();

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

  const quero = () => {
    setErro(false);
    evento("aviso_carteirinha_quero");
    iniciar(async () => {
      const ok = await quererCarteirinha().catch(() => false);
      if (ok) setNaLista(true);
      else setErro(true);
    });
  };

  const requisitos = [
    { ok: temCertificado, texto: "Concluir um curso e emitir pelo menos 1 certificado" },
    { ok: estudando, texto: "Estar estudando um curso" },
  ];
  const cumpreTudo = requisitos.every((r) => r.ok);

  return (
    <section className="relative mt-6 overflow-hidden rounded-3xl bg-gradient-to-br from-laranja-500 to-laranja-400 p-5 text-marca-900 shadow-lg shadow-laranja-500/20 sm:p-7">
      <button type="button" onClick={fechar} aria-label="Fechar aviso" className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full text-xl font-bold text-marca-900/70 hover:bg-white/30">
        ×
      </button>
      <span className="inline-block rounded-full bg-marca-900 px-3 py-1 text-xs font-bold uppercase tracking-wider text-laranja-400">
        {venda ? "Novidade" : naLista ? "Pré-cadastro feito" : "Em breve · pré-cadastro"}
      </span>
      <h2 className="mt-3 pr-8 font-display text-xl font-extrabold leading-tight sm:text-3xl">{venda ? "Peça sua carteirinha de estudante" : "Carteirinha de estudante: pague meia-entrada"}</h2>

      {venda ? (
        <>
          <p className="mt-2 max-w-2xl text-sm font-medium sm:text-base">
            Emitida pela FESN, nas versões física e digital. A partir de R$ 39,90.
          </p>
          <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3">
            <Link prefetch={false} href="/minha-conta/carteirinha" onClick={() => evento("aviso_carteirinha_pedir")} className="inline-flex w-full items-center justify-center rounded-full bg-marca-900 px-7 py-3.5 text-base font-bold text-white shadow-lg shadow-marca-900/20 hover:bg-marca-800 sm:w-auto">
              Pedir minha carteirinha
            </Link>
            <Link prefetch={false} href="/carteirinha" onClick={() => evento("aviso_carteirinha_clicou")} className="text-sm font-bold underline underline-offset-4">
              Saiba mais
            </Link>
          </div>
        </>
      ) : !naLista ? (
        <>
          <p className="mt-2 max-w-2xl text-sm font-medium sm:text-base">
            Vem aí a carteirinha estudantil da FESN para alunos Tecpro: meia-entrada em cinemas, shows e eventos, carteirinha digital no celular e clube de descontos.
          </p>
          <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3">
            <button
              type="button"
              onClick={quero}
              disabled={salvando}
              className="inline-flex w-full items-center justify-center rounded-full bg-marca-900 px-7 py-3.5 text-base font-bold text-white shadow-lg shadow-marca-900/20 hover:bg-marca-800 disabled:opacity-70 sm:w-auto"
            >
              {salvando ? "Salvando..." : "Quero a minha carteirinha"}
            </button>
            <Link prefetch={false} href="/carteirinha" onClick={() => evento("aviso_carteirinha_clicou")} className="text-sm font-bold underline underline-offset-4">
              Saiba mais
            </Link>
          </div>
          {erro && <p className="mt-3 text-sm font-semibold text-red-800">Não deu para salvar agora. Tente de novo em instantes.</p>}
        </>
      ) : (
        <>
          <p className="mt-2 flex max-w-2xl items-start gap-2 text-sm font-semibold sm:text-base">
            <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-green-600 text-white"><IconeCheck className="h-3.5 w-3.5" /></span>
            Você está na pré-lista! Avisamos você assim que a carteirinha for lançada.
          </p>
          <div className="mt-4 rounded-2xl bg-white/40 p-4">
            <p className="text-sm font-bold">{cumpreTudo ? "Você já cumpre tudo para pedir:" : "Para receber, você vai precisar:"}</p>
            <ul className="mt-2 space-y-1.5 text-sm">
              {requisitos.map((r) => (
                <li key={r.texto} className="flex items-start gap-2">
                  <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${r.ok ? "bg-green-600 text-white" : "border-2 border-marca-900/40"}`}>
                    {r.ok && <IconeCheck className="h-3.5 w-3.5" />}
                  </span>
                  <span className={r.ok ? "font-semibold" : ""}>{r.texto}{r.ok ? <span className="ml-1 font-bold text-green-800">· feito</span> : <span className="ml-1 font-bold text-marca-900/60">· falta</span>}</span>
                </li>
              ))}
            </ul>
          </div>
          <Link prefetch={false} href="/carteirinha" onClick={() => evento("aviso_carteirinha_clicou")} className="mt-4 inline-block text-sm font-bold underline underline-offset-4">
            Saiba mais
          </Link>
        </>
      )}
    </section>
  );
}
