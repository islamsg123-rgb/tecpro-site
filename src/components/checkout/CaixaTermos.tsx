"use client";

import { useEffect, useRef, useState } from "react";
import { SECOES_PRIVACIDADE, SECOES_TERMOS, VERSAO_TERMOS, versaoPorExtenso, type SecaoTexto } from "@/lib/termos";

type Aba = "termos" | "privacidade";

/**
 * Caixinha obrigatória da inscrição ("Li e concordo...") + botão "Ler os termos",
 * que abre os Termos e a Política de privacidade numa janela, sem sair da inscrição.
 * O formulário envia "termos=on" e a versão aceita; o servidor confere e registra o aceite.
 *
 * resumo: linha curta em letra pequena com o principal da regra dos cursos grátis.
 */
export function CaixaTermos({ erro, resumo }: { erro?: string; resumo?: string }) {
  const [marcado, setMarcado] = useState(false);
  const [aba, setAba] = useState<Aba | null>(null);

  return (
    <div className="mt-6">
      <input type="hidden" name="termosVersao" value={VERSAO_TERMOS} />
      <label className="flex cursor-pointer items-start gap-2.5 text-sm text-slate-600">
        <input
          type="checkbox"
          name="termos"
          checked={marcado}
          onChange={(e) => setMarcado(e.currentTarget.checked)}
          aria-invalid={Boolean(erro)}
          className="mt-0.5 h-4 w-4 shrink-0 accent-[#011749]"
        />
        <span>
          Li e concordo com os <strong className="font-semibold text-slate-700">Termos de uso</strong> e a{" "}
          <strong className="font-semibold text-slate-700">Política de privacidade</strong>.
          {resumo && <span className="mt-1 block text-xs leading-relaxed text-slate-500">{resumo}</span>}
        </span>
      </label>
      <button
        type="button"
        onClick={() => setAba("termos")}
        className="ml-6.5 mt-2 inline-flex items-center gap-1.5 rounded-full border border-slate-300 px-3.5 py-1.5 text-xs font-semibold text-marca-700 transition hover:border-marca-500 hover:bg-marca-50"
      >
        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5M9 13h6M9 17h6" />
        </svg>
        Ler os termos
      </button>
      {erro && <p className="mt-2 text-xs font-medium text-red-600">{erro}</p>}

      {aba && (
        <JanelaTermos
          aba={aba}
          trocarAba={setAba}
          fechar={() => setAba(null)}
          concordar={() => { setMarcado(true); setAba(null); }}
        />
      )}
    </div>
  );
}

function JanelaTermos({ aba, trocarAba, fechar, concordar }: {
  aba: Aba; trocarAba: (a: Aba) => void; fechar: () => void; concordar: () => void;
}) {
  const rolagem = useRef<HTMLDivElement>(null);

  // Trava a rolagem da página por trás e fecha com a tecla Esc.
  useEffect(() => {
    const antes = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && fechar();
    window.addEventListener("keydown", tecla);
    return () => { document.body.style.overflow = antes; window.removeEventListener("keydown", tecla); };
  }, [fechar]);

  useEffect(() => { rolagem.current?.scrollTo({ top: 0 }); }, [aba]);

  const secoes = aba === "termos" ? SECOES_TERMOS : SECOES_PRIVACIDADE;
  const abaBotao = (a: Aba, rotulo: string) => (
    <button
      type="button"
      onClick={() => trocarAba(a)}
      aria-pressed={aba === a}
      className={`rounded-full px-4 py-2 text-sm font-bold transition ${aba === a ? "bg-marca-900 text-white" : "text-slate-600 hover:bg-slate-100"}`}
    >
      {rotulo}
    </button>
  );

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-marca-950/60 p-0 sm:items-center sm:p-6" onClick={fechar}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={aba === "termos" ? "Termos de uso" : "Política de privacidade"}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 sm:px-6">
          <div className="flex gap-1">
            {abaBotao("termos", "Termos de uso")}
            {abaBotao("privacidade", "Privacidade")}
          </div>
          <button type="button" onClick={fechar} aria-label="Fechar" className="rounded-full p-2 text-slate-500 hover:bg-slate-100">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6 6 18" /></svg>
          </button>
        </div>
        <div ref={rolagem} className="overflow-y-auto px-5 py-5 sm:px-7">
          <TextoSecoes secoes={secoes} />
          <p className="mt-6 text-xs text-slate-400">Versão de {versaoPorExtenso()}.</p>
        </div>
        <div className="flex flex-col-reverse gap-2 border-t border-slate-200 px-4 py-3 sm:flex-row sm:justify-end sm:px-6">
          <button type="button" onClick={fechar} className="rounded-full px-5 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-100">
            Fechar
          </button>
          <button type="button" onClick={concordar} className="rounded-full bg-laranja-500 px-6 py-2.5 text-sm font-bold text-marca-900 hover:bg-laranja-400">
            Li e concordo
          </button>
        </div>
      </div>
    </div>
  );
}

/** Mesmo texto das páginas /termos e /privacidade. */
export function TextoSecoes({ secoes, grande }: { secoes: SecaoTexto[]; grande?: boolean }) {
  return (
    <div className={grande ? "space-y-8" : "space-y-5"}>
      {secoes.map((s) => (
        <section key={s.t} id={grande ? s.id : undefined} className="scroll-mt-24">
          <h2 className={`font-bold text-marca-900 ${grande ? "text-lg" : "text-[15px]"}`}>{s.t}</h2>
          {s.p.map((p) => (
            <p key={p} className={`mt-2 leading-relaxed text-slate-600 ${grande ? "" : "text-sm"}`}>{p}</p>
          ))}
        </section>
      ))}
    </div>
  );
}
