"use client";

import { useEffect, useRef, useState } from "react";
import { guardarAnotacao } from "@/app/minha-conta/acoes";
import { IconeCheck, IconeLivro } from "@/components/Icones";

interface Props {
  slug: string;
  aulaId: string;
  resumo: string[];
  glossario: { termo: string; explicacao: string }[];
  anotacao: string;
}

type Aba = "resumo" | "glossario" | "anotacoes";
type Estado = "parado" | "digitando" | "salvando" | "salvo" | "aparelho";

const LIMITE = 5000;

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
            <textarea
              value={texto}
              onChange={(e) => mudar(e.target.value)}
              onBlur={aoSair}
              rows={6}
              maxLength={LIMITE}
              placeholder="Escreva aqui o que quiser lembrar desta aula. Fica salvo na sua conta."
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
          </div>
        )}
      </div>
    </section>
  );
}
