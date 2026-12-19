"use client";

import { useEffect, useRef, useState } from "react";
import { guardarAnotacao } from "@/app/minha-conta/acoes";
import { IconeCheck, IconeLivro, IconePlay, IconeRelogio } from "@/components/Icones";

interface Props {
  slug: string;
  aulaId: string;
  resumo: string[];
  glossario: { termo: string; explicacao: string }[];
  anotacao: string;
  /** A aula tem vídeo do Panda: mostra "Anotar este momento" e os minutos marcados voltam o vídeo. */
  temVideo: boolean;
}

type Aba = "resumo" | "glossario" | "anotacoes";
type Estado = "parado" | "digitando" | "salvando" | "salvo" | "aparelho";

const LIMITE = 5000;

/** 754 -> "12:34"; 3754 -> "1:02:34" */
function formatarTempo(seg: number) {
  const t = Math.max(0, Math.floor(seg));
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), x = t % 60;
  const dd = (n: number) => String(n).padStart(2, "0");
  return h ? `${h}:${dd(m)}:${dd(x)}` : `${dd(m)}:${dd(x)}`;
}

/** Minutos marcados na anotação, no formato [12:34], com o texto da mesma linha. */
function momentosMarcados(texto: string) {
  const out: { seg: number; rotulo: string; texto: string }[] = [];
  for (const linha of texto.split("\n")) {
    const marca = /\[(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\]/g;
    // Texto da linha sem as marcas (regex separada: usar a mesma no replace reiniciaria a busca e travaria o laço).
    const resto = linha.replace(/\[(?:\d{1,2}:)?\d{1,2}:\d{2}\]/g, "").trim();
    let m: RegExpExecArray | null;
    while ((m = marca.exec(linha))) {
      const seg = Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3]);
      out.push({ seg, rotulo: m[0].slice(1, -1), texto: resto.length > 70 ? `${resto.slice(0, 70)}…` : resto });
    }
  }
  return out;
}

/**
 * Bloco "Estude esta aula", embaixo do vídeo: resumo em tópicos, glossário das palavras difíceis e
 * anotações do aluno. As anotações salvam sozinhas na conta (1 segundo depois de parar de digitar);
 * se o servidor falhar, ficam guardadas no aparelho e tentam de novo na próxima digitação.
 */
export function EstudoAula(p: Props) {
  const abas: { id: Aba; nome: string }[] = [
    ...(p.resumo.length ? [{ id: "resumo" as const, nome: "Resumo" }] : []),
    ...(p.glossario.length ? [{ id: "glossario" as const, nome: "Glossário" }] : []),
    { id: "anotacoes", nome: "Minhas anotações" },
  ];
  const [aba, setAba] = useState<Aba>(abas[0].id);
  const chaveLocal = `tecpro:nota:${p.slug}:${p.aulaId}`;
  const [texto, setTexto] = useState(p.anotacao);
  const [estado, setEstado] = useState<Estado>("parado");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ultimoSalvo = useRef(p.anotacao);
  const caixa = useRef<HTMLTextAreaElement>(null);
  // Tempo atual do vídeo (o player do Panda avisa a página enquanto toca).
  const tempo = useRef(0);
  useEffect(() => {
    if (!p.temVideo) return;
    function ouvir(ev: MessageEvent) {
      let host = "";
      try { host = new URL(ev.origin).hostname; } catch { return; }
      if (!host.endsWith(".pandavideo.com.br")) return;
      let d: unknown = ev.data;
      if (typeof d === "string") { try { d = JSON.parse(d); } catch { return; } }
      const t = Number((d as Record<string, unknown> | null)?.currentTime);
      if (Number.isFinite(t) && t >= 0) tempo.current = t;
    }
    window.addEventListener("message", ouvir);
    return () => window.removeEventListener("message", ouvir);
  }, [p.temVideo]);

  // Sempre numa linha nova no fim da anotação, com o cursor logo depois do minuto para o aluno escrever.
  function anotarMomento() {
    const marca = `[${formatarTempo(tempo.current)}] `;
    const novo = (texto && !texto.endsWith("\n") ? `${texto}\n` : texto) + marca;
    mudar(novo);
    const el = caixa.current;
    el?.focus();
    requestAnimationFrame(() => {
      if (!el) return;
      el.setSelectionRange(novo.length, novo.length);
      el.scrollTop = el.scrollHeight;
    });
  }

  const momentos = p.temVideo ? momentosMarcados(texto) : [];

  // Se a última anotação não chegou à conta (sem internet), ela ficou no aparelho: recupera.
  useEffect(() => {
    try {
      const local = localStorage.getItem(chaveLocal);
      if (local !== null && local !== p.anotacao) {
        setTexto(local);
        salvar(local);
      }
    } catch { /* sem localStorage */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chaveLocal]);

  function salvar(t: string) {
    setEstado("salvando");
    guardarAnotacao(p.slug, p.aulaId, t)
      .then((ok) => {
        if (!ok) throw new Error("falhou");
        ultimoSalvo.current = t;
        try { localStorage.removeItem(chaveLocal); } catch { /* ok */ }
        setEstado("salvo");
      })
      .catch(() => setEstado("aparelho"));
  }

  function mudar(t: string) {
    const v = t.slice(0, LIMITE);
    setTexto(v);
    setEstado("digitando");
    try { localStorage.setItem(chaveLocal, v); } catch { /* ok */ }
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => salvar(v), 1000);
  }

  function aoSair() {
    if (timer.current) clearTimeout(timer.current);
    if (texto !== ultimoSalvo.current) salvar(texto);
  }

  return (
    <section className="mt-6 overflow-hidden rounded-3xl border border-slate-200 bg-white">
      <div className="flex items-center gap-2 px-5 pt-5">
        <IconeLivro className="h-5 w-5 text-laranja-600" />
        <h2 className="font-bold text-marca-900">Estude esta aula</h2>
      </div>
      <div role="tablist" className="mt-3 flex gap-1 overflow-x-auto border-b border-slate-100 px-3">
        {abas.map((a) => (
          <button
            key={a.id}
            type="button"
            role="tab"
            aria-selected={aba === a.id}
            onClick={() => setAba(a.id)}
            className={`shrink-0 border-b-2 px-3 py-2.5 text-sm font-semibold transition ${
              aba === a.id ? "border-laranja-500 text-marca-900" : "border-transparent text-slate-500 hover:text-marca-900"
            }`}
          >
            {a.nome}
            {a.id === "anotacoes" && texto.trim() && (
              <span className="ml-1.5 inline-block h-2 w-2 rounded-full bg-laranja-500 align-middle" aria-label="você tem anotações nesta aula" />
            )}
          </button>
        ))}
      </div>

      <div className="p-5">
        {aba === "resumo" && (
          <ul className="space-y-3">
            {p.resumo.map((t) => (
              <li key={t} className="flex gap-3 text-[15px] leading-relaxed text-slate-700">
                <span className="mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-laranja-500/15 text-laranja-600">
                  <IconeCheck className="h-3.5 w-3.5" />
                </span>
                <span>{t}</span>
              </li>
            ))}
          </ul>
        )}

        {aba === "glossario" && (
          <dl className="divide-y divide-slate-100">
            {p.glossario.map((g) => (
              <div key={g.termo} className="py-3 first:pt-0 last:pb-0">
                <dt className="font-bold text-marca-900">{g.termo}</dt>
                <dd className="mt-0.5 text-[15px] leading-relaxed text-slate-600">{g.explicacao}</dd>
              </div>
            ))}
          </dl>
        )}

        {aba === "anotacoes" && (
          <div>
            {p.temVideo && (
              <button
                type="button"
                onClick={anotarMomento}
                className="mb-3 inline-flex items-center gap-2 rounded-full border-2 border-laranja-500 px-4 py-2 text-sm font-bold text-marca-900 hover:bg-laranja-500/10"
              >
                <IconeRelogio className="h-4 w-4 text-laranja-600" /> Anotar este momento do vídeo
              </button>
            )}
            <textarea
              ref={caixa}
              value={texto}
              onChange={(e) => mudar(e.target.value)}
              onBlur={aoSair}
              rows={6}
              maxLength={LIMITE}
              placeholder={p.temVideo ? "Escreva aqui o que quiser lembrar. Use o botão acima para marcar o minuto do vídeo." : "Escreva aqui o que quiser lembrar desta aula. Fica salvo na sua conta."}
              className="w-full resize-y rounded-2xl border border-slate-200 bg-slate-50 p-4 text-[15px] leading-relaxed text-slate-800 outline-none focus:border-laranja-500 focus:bg-white"
            />
            <p className="mt-2 text-xs text-slate-500" aria-live="polite">
              {estado === "digitando" || estado === "salvando"
                ? "Salvando..."
                : estado === "salvo"
                  ? "Salvo na sua conta"
                  : estado === "aparelho"
                    ? "Sem conexão: guardado neste aparelho, vamos salvar na conta assim que der."
                    : texto
                      ? "Salvo na sua conta"
                      : "Salva sozinho enquanto você escreve."}
            </p>
            {momentos.length > 0 && (
              <div className="mt-4 border-t border-slate-100 pt-4">
                <p className="text-sm font-bold text-marca-900">Momentos marcados</p>
                <ul className="mt-2 space-y-2">
                  {momentos.map((m, i) => (
                    <li key={`${m.seg}-${i}`}>
                      <button
                        type="button"
                        onClick={() => window.dispatchEvent(new CustomEvent("tecpro:ir-para-tempo", { detail: m.seg }))}
                        className="flex w-full items-center gap-3 rounded-2xl bg-slate-50 px-3 py-2.5 text-left hover:bg-laranja-500/10"
                      >
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-marca-900 px-2.5 py-1 text-xs font-bold text-white">
                          <IconePlay className="h-3.5 w-3.5" /> {m.rotulo}
                        </span>
                        <span className="min-w-0 truncate text-sm text-slate-700">{m.texto || "Voltar para este ponto do vídeo"}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
