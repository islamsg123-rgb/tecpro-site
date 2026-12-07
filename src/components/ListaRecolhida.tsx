"use client";

import { Children, createContext, useContext, useRef, useState } from "react";

/**
 * Lista recolhida: mostra só os primeiros itens e um botão "Ver mais 10" embaixo (cada clique mostra mais 10).
 *
 * Uso (serve para tabela, lista ou cartões):
 *   <Recolhivel total={lista.length} mostrar={10}>
 *     <table>... <tbody><Itens>{lista.map(...)}</Itens></tbody></table>
 *   </Recolhivel>
 *
 * Tudo que estiver dentro de <Itens> é cortado; o resto (cabeçalho, bordas) fica como está.
 * Se a lista for pequena (até `mostrar` + 2 itens), mostra tudo e não aparece botão.
 */

type Estado = { quantos: number };
const Contexto = createContext<Estado>({ quantos: Infinity });

/**
 * `passo`: quantos itens a mais cada clique mostra ("Ver mais 10"). Com passo={Infinity}, o botão vira "Ver todos (N)".
 */
export function Recolhivel({ total, mostrar = 10, passo = 10, abertoInicial = false, children, className }: {
  total: number; mostrar?: number; passo?: number; abertoInicial?: boolean; children: React.ReactNode; className?: string;
}) {
  const [quantos, setQuantos] = useState(abertoInicial ? Infinity : mostrar);
  const ref = useRef<HTMLDivElement>(null);
  // Não vale a pena esconder 1 ou 2 itens: mostra tudo.
  const precisa = total > mostrar + 2;
  const mostrando = Math.min(quantos, total);
  const falta = total - mostrando;

  const menos = () => {
    setQuantos(mostrar);
    // Ao recolher, volta a tela para o começo da lista (senão a pessoa fica "perdida" lá embaixo).
    if (ref.current && ref.current.getBoundingClientRect().top < 0) ref.current.scrollIntoView({ block: "start" });
  };
  const botao = "inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-4 py-2 font-semibold text-marca-900 hover:border-marca-900";

  return (
    <Contexto.Provider value={{ quantos: precisa ? quantos : Infinity }}>
      <div ref={ref} className={`scroll-mt-24 ${className ?? ""}`}>
        {children}
        {precisa && (
          <div className="mt-3 flex flex-wrap items-center justify-center gap-x-3 gap-y-2 text-sm">
            {falta > 0 && <span className="text-slate-500">Mostrando {mostrando} de {total}</span>}
            {falta > 0 && (
              <button type="button" onClick={() => setQuantos((q) => q + passo)} className={botao}>
                {Number.isFinite(passo) ? `Ver mais ${Math.min(passo, falta)}` : `Ver todos (${total})`}
                <span aria-hidden>▾</span>
              </button>
            )}
            {quantos > mostrar && (
              <button type="button" onClick={menos} className={falta > 0 ? "font-semibold text-slate-500 underline underline-offset-4 hover:text-marca-900" : botao}>
                Mostrar menos
                {falta === 0 && <span aria-hidden className="inline-block rotate-180">▾</span>}
              </button>
            )}
          </div>
        )}
      </div>
    </Contexto.Provider>
  );
}

/** Os itens que podem ser escondidos. Fica dentro de <Recolhivel>. */
export function Itens({ children }: { children: React.ReactNode }) {
  const { quantos } = useContext(Contexto);
  const lista = Children.toArray(children);
  return <>{Number.isFinite(quantos) ? lista.slice(0, quantos) : lista}</>;
}
