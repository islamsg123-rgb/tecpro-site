"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { formatarPreco } from "@/lib/formatar";
import type { DadosAvisoCertificado } from "@/lib/aviso-certificado";
import { IconeCertificado, IconeCheck } from "../Icones";

/** Guarda no navegador o dia em que o aviso apareceu: no máximo 1 vez por dia. */
const CHAVE = "tecpro:aviso-certificado";
const hoje = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });

type Janela = Window & { gtag?: (...a: unknown[]) => void };
const evento = (nome: string) => {
  try {
    (window as Janela).gtag?.("event", nome);
  } catch {
    /* sem Analytics: segue */
  }
};

/** Janela "Emita seu certificado" para quem concluiu curso gratuito e não emitiu. Ver lib/aviso-certificado.ts. */
export function AvisoCertificado({ d }: { d: DadosAvisoCertificado }) {
  const [aberto, setAberto] = useState(false);

  useEffect(() => {
    try {
      if (localStorage.getItem(CHAVE) === hoje()) return;
      localStorage.setItem(CHAVE, hoje());
    } catch {
      /* navegador sem localStorage: mostra (a pessoa fecha no "Agora não") */
    }
    const t = setTimeout(() => {
      setAberto(true);
      evento("aviso_certificado_visto");
    }, 600);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (!aberto) return;
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && setAberto(false);
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [aberto]);

  if (!aberto) return null;

  const n = d.cursos.length;
  const p = d.indicado;
  const link = `/minha-conta/cursos/${d.slug}/certificado`;
  const sobram = p.quantidade - n;

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-marca-900/60 p-0 backdrop-blur-sm sm:items-center sm:p-4" onClick={() => setAberto(false)}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="aviso-certificado-titulo"
        onClick={(e) => e.stopPropagation()}
        className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl"
      >
        <div className="relative overflow-hidden bg-marca-900 px-5 pb-5 pt-6 text-white sm:px-6 sm:pb-6 sm:pt-7">
          <div className="absolute -right-12 -top-12 h-40 w-40 rounded-full bg-laranja-500/30 blur-3xl" />
          <button type="button" onClick={() => setAberto(false)} aria-label="Fechar" className="absolute right-3 top-3 rounded-full p-2 text-slate-300 hover:bg-white/10 hover:text-white">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg>
          </button>
          <IconeCertificado className="relative h-8 w-8 text-laranja-500 sm:h-10 sm:w-10" />
          <p className="relative mt-3 text-xs font-bold uppercase tracking-widest text-laranja-500">
            {n === 1 ? "Você concluiu um curso" : `Você concluiu ${n} cursos`}
          </p>
          <h2 id="aviso-certificado-titulo" className="relative mt-1 font-display text-2xl font-bold leading-tight">
            {n === 1 ? "Emita seu certificado" : "Emita seus certificados"}
          </h2>
          {n === 1 ? (
            <p className="relative mt-1 text-slate-300">{d.cursos[0].nome}</p>
          ) : (
            <p className="relative mt-1 line-clamp-2 text-sm text-slate-300">
              {d.cursos.slice(0, 3).map((c) => c.nome).join(", ")}{n > 3 ? ` e mais ${n - 3}` : ""}
            </p>
          )}
        </div>

        <div className="p-5 sm:p-6">
          {d.prazo && (
            <p className="rounded-xl bg-laranja-500/10 px-4 py-3 text-sm text-marca-900">
              Emita até <strong>{d.prazo}</strong>{n > 1 && <> no curso {d.cursos[0].nome}</>}. Depois disso, o curso sai da sua conta.
            </p>
          )}

          {d.creditos > 0 ? (
            <div className="mt-4 rounded-2xl border-2 border-green-500 bg-green-50 p-4 text-marca-900">
              Você tem <strong>{d.creditos} {d.creditos === 1 ? "certificado guardado" : "certificados guardados"}</strong>. Use agora, sem pagar nada.
            </div>
          ) : (
            <div className={`relative mt-5 rounded-2xl border-2 p-5 ${p.precoCheioCentavos ? "border-green-600" : "border-laranja-500"}`}>
              <span className={`absolute -top-3 left-4 rounded-full px-3 py-0.5 text-xs font-bold uppercase tracking-wider ${p.precoCheioCentavos ? "bg-green-600 text-white" : "bg-laranja-500 text-marca-900"}`}>
                {p.descontoAte ? `Desconto só seu até ${p.descontoAte}` : "Indicado para você"}
              </span>
              <div className="flex items-end justify-between gap-3">
                <div>
                  <p className="font-bold text-marca-900">{p.nome}</p>
                  <p className="text-sm text-slate-500">{p.quantidade === 1 ? "1 certificado" : `${p.quantidade} certificados · ${formatarPreco(p.porCertificadoCentavos)} cada`}</p>
                </div>
                <div className="text-right">
                  {p.precoCheioCentavos && <p className="text-sm text-slate-400 line-through">{formatarPreco(p.precoCheioCentavos)}</p>}
                  <p className="font-display text-2xl font-extrabold text-marca-900">{formatarPreco(p.precoCentavos)}</p>
                </div>
              </div>
              {p.quantidade > 1 && (
                <ul className="mt-3 space-y-1.5 text-sm text-slate-700">
                  <li className="flex gap-2">
                    <IconeCheck className="h-5 w-5 shrink-0 text-green-600" />
                    {sobram > 0
                      ? `${n} para os cursos que você concluiu e ${sobram} para ${sobram === 1 ? "o próximo" : "os próximos"}`
                      : `Para ${p.quantidade} dos cursos que você concluiu`}
                  </li>
                  {p.economiaCentavos > 0 && (
                    <li className="flex gap-2"><IconeCheck className="h-5 w-5 shrink-0 text-green-600" /> Economia de {formatarPreco(p.economiaCentavos)} em relação a emitir um por um</li>
                  )}
                </ul>
              )}
            </div>
          )}

          {d.creditos === 0 && d.sugestao && (
            <p className="mt-3 text-sm text-slate-600">
              Vai fazer mais cursos? O <strong className="text-marca-900">{d.sugestao.nome}</strong> tem {d.sugestao.quantidade} certificados por{" "}
              {formatarPreco(d.sugestao.precoCentavos)} ({formatarPreco(d.sugestao.porCertificadoCentavos)} cada).
            </p>
          )}

          <Link
            href={link}
            onClick={() => evento("aviso_certificado_clicou")}
            className="mt-5 block rounded-full bg-laranja-500 py-4 text-center text-lg font-bold text-marca-900 shadow-lg shadow-laranja-500/30 hover:bg-laranja-400"
          >
            {d.creditos > 0 ? "Usar meu certificado" : n === 1 ? "Emitir meu certificado" : "Emitir meus certificados"}
          </Link>
          <button type="button" onClick={() => setAberto(false)} className="mt-2 w-full rounded-full py-3 text-sm font-semibold text-slate-500 hover:text-marca-900">
            Agora não
          </button>
        </div>
      </div>
    </div>
  );
}
