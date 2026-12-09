"use client";

import { useEffect, useState } from "react";

/**
 * Gráfico ao longo do tempo (dias ou meses), em LINHA (padrão) ou em BARRAS.
 * O botãozinho no canto troca o tipo; a escolha fica guardada no aparelho e vale para todos os gráficos do painel.
 */

export interface PontoGrafico {
  chave: string;
  /** Texto embaixo do ponto (ex.: "seg, 07" ou "dez") */
  rotulo: string;
  valor: number;
  /** Texto do balão ao passar o mouse/tocar (ex.: "R$ 674,60 · 14 vendas") */
  balao: string;
  /** Ponto em destaque (ex.: hoje) */
  destaque?: boolean;
}

type Tipo = "linha" | "barra";
const CHAVE = "painel-tipo-grafico";
const EVENTO = "painel-tipo-grafico";

function useTipoGrafico(): [Tipo, (t: Tipo) => void] {
  const [tipo, setTipo] = useState<Tipo>("linha");
  useEffect(() => {
    const ler = () => {
      try {
        setTipo(localStorage.getItem(CHAVE) === "barra" ? "barra" : "linha");
      } catch {
        /* navegador sem localStorage: fica linha */
      }
    };
    ler();
    window.addEventListener(EVENTO, ler);
    return () => window.removeEventListener(EVENTO, ler);
  }, []);
  const trocar = (t: Tipo) => {
    try {
      localStorage.setItem(CHAVE, t);
    } catch {
      /* ignora */
    }
    setTipo(t);
    window.dispatchEvent(new Event(EVENTO));
  };
  return [tipo, trocar];
}

const CORES = {
  marca: { linha: "var(--color-marca-700)", area: "rgba(11,50,131,0.10)", barra: "bg-marca-700/70", barraAtiva: "bg-marca-700" },
  verde: { linha: "#059669", area: "rgba(16,185,129,0.12)", barra: "bg-emerald-500/70", barraAtiva: "bg-emerald-600" },
  laranja: { linha: "var(--color-laranja-500)", area: "rgba(255,165,0,0.14)", barra: "bg-laranja-500/70", barraAtiva: "bg-laranja-500" },
};

export function GraficoTempo({
  pontos, altura = "h-36", cor = "marca", corDestaque = "laranja", rotulo,
}: {
  pontos: PontoGrafico[];
  altura?: string;
  cor?: keyof typeof CORES;
  corDestaque?: "laranja" | "verde";
  /** Descrição para leitores de tela */
  rotulo: string;
}) {
  const [tipo, trocar] = useTipoGrafico();
  const [ativo, setAtivo] = useState<string | null>(null);
  const max = Math.max(1, ...pontos.map((p) => p.valor));
  const n = pontos.length;
  const muitos = n > 14;
  const c = CORES[cor];
  const destaqueCor = corDestaque === "verde" ? "bg-emerald-500" : "bg-laranja-500";
  const destaqueBorda = corDestaque === "verde" ? "border-emerald-500" : "border-laranja-500";
  // Na linha, cada ponto fica no meio da sua "fatia" (igual às barras), para os rótulos de baixo baterem.
  const x = (i: number) => ((i + 0.5) / Math.max(1, n)) * 100;
  const y = (v: number) => 100 - (v / max) * 92 - 2;
  const caminho = pontos.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(2)},${y(p.valor).toFixed(2)}`).join(" ");
  const area = n ? `${caminho} L${x(n - 1).toFixed(2)},100 L${x(0).toFixed(2)},100 Z` : "";

  const botao = (t: Tipo, texto: string, icone: React.ReactNode) => (
    <button
      type="button"
      onClick={() => trocar(t)}
      aria-pressed={tipo === t}
      title={`Ver em ${texto}`}
      className={`grid h-7 w-7 place-items-center rounded-full ${tipo === t ? "bg-marca-900 text-white" : "text-slate-500 hover:text-marca-900"}`}
    >
      {icone}
      <span className="sr-only">Ver em {texto}</span>
    </button>
  );

  return (
    <div>
      <div className="-mt-2 mb-2 flex justify-end">
        <div className="inline-flex gap-0.5 rounded-full border border-slate-200 bg-white p-0.5">
          {botao("linha", "linha", (
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M3 17l5-6 4 3 6-8 3 3" /></svg>
          ))}
          {botao("barra", "barras", (
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden><path d="M5 20v-7M12 20V6M19 20v-10" /></svg>
          ))}
        </div>
      </div>

      <div className={`relative ${altura}`} role="img" aria-label={rotulo} onMouseLeave={() => setAtivo(null)}>
        {/* linhas de fundo */}
        <div className="pointer-events-none absolute inset-0 flex flex-col justify-between" aria-hidden>
          <span className="border-t border-dashed border-slate-100" />
          <span className="border-t border-dashed border-slate-100" />
          <span className="border-t border-slate-200" />
        </div>

        {tipo === "linha" ? (
          <>
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden>
              <path d={area} fill={c.area} />
              <path d={caminho} fill="none" stroke={c.linha} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
            </svg>
            {pontos.map((p, i) => (
              <span
                key={p.chave}
                className={`pointer-events-none absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 bg-white ${p.destaque ? `${destaqueBorda} h-3.5 w-3.5` : ""} ${muitos && !p.destaque && ativo !== p.chave ? "opacity-0" : ""}`}
                style={{ left: `${x(i)}%`, top: `${y(p.valor)}%`, borderColor: p.destaque ? undefined : c.linha }}
                aria-hidden
              />
            ))}
          </>
        ) : (
          <div className={`absolute inset-0 flex items-end ${muitos ? "gap-0.5" : "gap-2"}`} aria-hidden>
            {pontos.map((p) => (
              <div key={p.chave} className="flex h-full min-w-0 flex-1 flex-col justify-end">
                <div className={`rounded-t-md ${p.destaque ? destaqueCor : ativo === p.chave ? c.barraAtiva : c.barra}`} style={{ height: `${Math.max(p.valor ? 4 : 1, (p.valor / max) * 100)}%` }} />
              </div>
            ))}
          </div>
        )}

        {/* faixas invisíveis para o balão (mouse e toque) */}
        <div className="absolute inset-0 flex">
          {pontos.map((p, i) => (
            <button
              key={p.chave}
              type="button"
              className="relative h-full min-w-0 flex-1 cursor-default focus:outline-none"
              onMouseEnter={() => setAtivo(p.chave)}
              onFocus={() => setAtivo(p.chave)}
              onClick={() => setAtivo(ativo === p.chave ? null : p.chave)}
              aria-label={`${p.rotulo}: ${p.balao}`}
            >
              {ativo === p.chave && (
                <>
                  {tipo === "linha" && <span className="pointer-events-none absolute inset-y-0 left-1/2 border-l border-slate-300" aria-hidden />}
                  <span
                    className={`pointer-events-none absolute z-10 -translate-y-full whitespace-nowrap rounded-md bg-marca-900 px-2 py-1 text-xs text-white shadow ${i > n * 0.7 ? "right-0" : i < n * 0.3 ? "left-0" : "left-1/2 -translate-x-1/2"}`}
                    style={{ top: `${Math.max(8, tipo === "linha" ? y(p.valor) : 100 - (p.valor / max) * 100)}%`, marginTop: -6 }}
                  >
                    <strong className="font-semibold">{p.rotulo}</strong> · {p.balao}
                  </span>
                </>
              )}
            </button>
          ))}
        </div>
      </div>

      <div className={`mt-2 flex ${muitos ? "gap-0.5" : "gap-2"}`}>
        {pontos.map((p, i) => (
          <span key={p.chave} className={`min-w-0 flex-1 text-center text-[10px] ${p.destaque ? "font-semibold text-marca-900" : "text-slate-500"}`}>
            {n > 16 && i % 3 !== 0 && i !== n - 1 ? "" : p.rotulo}
          </span>
        ))}
      </div>
    </div>
  );
}
