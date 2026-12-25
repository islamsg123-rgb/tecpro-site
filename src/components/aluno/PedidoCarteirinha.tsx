"use client";

import { useEffect, useRef, useState } from "react";
import { IconeCheck } from "@/components/Icones";
import { formatarPreco } from "@/lib/formatar";

interface Opcao {
  id: string;
  nome: string;
  precoCentavos: number;
  itens: string[];
  destaque?: string;
  checkout: string;
}

type Janela = Window & { gtag?: (...a: unknown[]) => void };

/**
 * Escolha da carteirinha e pagamento da Monetizze dentro da página.
 * Os dados do aluno só vão para a Monetizze depois que ele toca em "Continuar".
 */
export function PedidoCarteirinha({ opcoes, nome, email, telefone }: { opcoes: Opcao[]; nome: string; email: string; telefone: string }) {
  const [escolhida, setEscolhida] = useState(opcoes[0].id);
  const [pagando, setPagando] = useState(false);
  const [carregou, setCarregou] = useState(false);
  const topo = useRef<HTMLDivElement>(null);
  const opcao = opcoes.find((o) => o.id === escolhida) ?? opcoes[0];

  // Nomes dos campos: Central de Ajuda da Monetizze, "Parâmetros de URL no checkout". O CPF fica de fora de propósito.
  const dados = Object.entries({ nome, email, telefone: telefone.replace(/\D/g, "").replace(/^55(?=\d{10,11}$)/, "") })
    .filter(([, v]) => v)
    .map(([k, v]) => `&${k}=${encodeURIComponent(v)}`)
    .join("");
  const endereco = `${opcao.checkout}${dados}&pix=1`;

  useEffect(() => {
    if (pagando) topo.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [pagando]);

  const continuar = () => {
    setCarregou(false);
    setPagando(true);
    try {
      (window as Janela).gtag?.("event", "carteirinha_pagamento", { opcao: opcao.id });
    } catch {}
  };

  if (pagando) {
    return (
      <div ref={topo} className="scroll-mt-24">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4">
          <p className="font-semibold text-marca-900">
            {opcao.nome} · {formatarPreco(opcao.precoCentavos)}
          </p>
          <button type="button" onClick={() => setPagando(false)} className="text-sm font-bold text-marca-700 underline underline-offset-4">
            Trocar opção
          </button>
        </div>
        <div className="relative mt-4 overflow-hidden rounded-3xl border border-slate-200 bg-white">
          {!carregou && <p className="absolute inset-x-0 top-24 text-center text-sm font-semibold text-slate-500">Abrindo o pagamento...</p>}
          <iframe
            key={opcao.id}
            src={endereco}
            title={`Pagamento da carteirinha ${opcao.nome}`}
            onLoad={() => setCarregou(true)}
            allow="payment; clipboard-write"
            referrerPolicy="strict-origin-when-cross-origin"
            className="relative block h-[1500px] w-full sm:h-[1250px]"
          />
        </div>
        <p className="mt-3 text-center text-sm text-slate-500">
          O pagamento não apareceu?{" "}
          <a href={endereco} target="_blank" rel="noopener" className="font-bold text-marca-700 underline">Abrir em outra aba</a>
        </p>
      </div>
    );
  }

  return (
    <div>
      <div role="radiogroup" aria-label="Tipo de carteirinha" className="grid gap-4 sm:grid-cols-2">
        {opcoes.map((o) => {
          const ativa = o.id === escolhida;
          return (
            <button
              key={o.id}
              type="button"
              role="radio"
              aria-checked={ativa}
              onClick={() => setEscolhida(o.id)}
              className={`flex flex-col rounded-3xl border-2 bg-white p-6 text-left transition ${ativa ? "border-laranja-500 shadow-lg shadow-laranja-500/10" : "border-slate-200 hover:border-slate-300"}`}
            >
              <span className="flex w-full items-start justify-between gap-3">
                <span className="text-lg font-bold text-marca-900">{o.nome}</span>
                <span aria-hidden className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 ${ativa ? "border-laranja-500 bg-laranja-500 text-marca-900" : "border-slate-300"}`}>
                  {ativa && <IconeCheck className="h-4 w-4" />}
                </span>
              </span>
              <span className="mt-2 font-display text-3xl font-extrabold text-marca-900">{formatarPreco(o.precoCentavos)}</span>
              {o.destaque && <span className="mt-2 w-fit rounded-full bg-green-100 px-3 py-1 text-xs font-bold text-green-800">{o.destaque}</span>}
              <span className="mt-4 space-y-2 text-sm text-slate-700">
                {o.itens.map((i) => (
                  <span key={i} className="flex gap-2"><IconeCheck className="h-5 w-5 shrink-0 text-green-600" /> {i}</span>
                ))}
              </span>
            </button>
          );
        })}
      </div>
      <button type="button" onClick={continuar} className="mt-6 w-full rounded-full bg-laranja-500 py-4 text-lg font-bold text-marca-900 shadow-lg shadow-laranja-500/20 hover:bg-laranja-400">
        Continuar para o pagamento
      </button>
      <p className="mt-3 text-center text-xs text-slate-500">
        Seu nome, e-mail e celular vão para a Monetizze, que processa o pagamento para a FESN.
      </p>
    </div>
  );
}
