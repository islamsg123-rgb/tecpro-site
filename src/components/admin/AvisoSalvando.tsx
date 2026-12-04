"use client";

import { useEffect, useState } from "react";

/**
 * Aviso "Salvando..." para TODOS os botões do painel que gravam alguma coisa.
 *
 * Como funciona (sem precisar mexer em cada formulário):
 *  - quando um formulário do painel é enviado, o botão clicado ganha uma rodinha girando e fica bloqueado;
 *  - um segundo clique no mesmo formulário, enquanto ainda está salvando, é ignorado (nada de salvar 2 vezes);
 *  - embaixo da tela aparece "Salvando... aguarde" e, quando o servidor responde, "Pronto, salvo!"
 *    (ou um aviso de erro, se não deu certo).
 * O fim do salvamento é percebido pelo pedido que o Next.js manda ao servidor (cabeçalho "Next-Action").
 */

type Fase = "parado" | "salvando" | "salvo" | "erro";

const EVENTO = "tecpro:acao-painel";

function eAcaoDoServidor(init?: RequestInit): boolean {
  const h = init?.headers;
  if (!h) return false;
  if (h instanceof Headers) return h.has("next-action");
  if (Array.isArray(h)) return h.some(([k]) => k.toLowerCase() === "next-action");
  return Object.keys(h).some((k) => k.toLowerCase() === "next-action");
}

/**
 * Formulário ligado a uma ação do servidor. O Next.js coloca um campo escondido "$ACTION_ID_..."
 * (ou "$ACTION_REF_...") no formulário; no navegador o React também pode marcar o action com "javascript:".
 */
function formularioDeAcao(form: HTMLFormElement, botao: HTMLElement | null): boolean {
  const alvo = botao?.getAttribute("formaction") ?? form.getAttribute("action") ?? "";
  if (alvo.startsWith("javascript:")) return true;
  if (botao?.getAttribute("name")?.startsWith("$ACTION_ID_")) return true;
  return Boolean(form.querySelector('input[name^="$ACTION_ID_"], input[name^="$ACTION_REF_"]'));
}

export function AvisoSalvando() {
  const [fase, setFase] = useState<Fase>("parado");

  useEffect(() => {
    // 1) Percebe começo e fim de cada gravação no servidor.
    const fetchOriginal = window.fetch;
    let emAndamento = 0;
    const avisar = (detalhe: { fase: "inicio" | "fim"; ok?: boolean }) => window.dispatchEvent(new CustomEvent(EVENTO, { detail: detalhe }));
    const fetchVigiado: typeof window.fetch = (entrada, init) => {
      if (!eAcaoDoServidor(init)) return fetchOriginal(entrada, init);
      emAndamento++;
      avisar({ fase: "inicio" });
      return fetchOriginal(entrada, init).then(
        (r) => {
          emAndamento--;
          // Redirecionar depois de salvar (303) também é sucesso; só 400+ é erro.
          avisar({ fase: "fim", ok: r.type === "opaqueredirect" || (r.status > 0 && r.status < 400) });
          return r;
        },
        (e) => {
          emAndamento--;
          avisar({ fase: "fim", ok: false });
          throw e;
        },
      );
    };
    window.fetch = fetchVigiado;

    // 2) Marca o botão clicado e bloqueia o clique repetido.
    const marcados = new Set<HTMLElement>();
    let seguranca: ReturnType<typeof setTimeout> | undefined;
    let semPedido: ReturnType<typeof setTimeout> | undefined;
    let esconder: ReturnType<typeof setTimeout> | undefined;
    const limpar = () => {
      for (const el of marcados) {
        el.removeAttribute("data-salvando");
        el.removeAttribute("aria-busy");
      }
      marcados.clear();
      clearTimeout(seguranca);
      clearTimeout(semPedido);
    };

    const aoEnviar = (ev: SubmitEvent) => {
      const form = ev.target;
      if (!(form instanceof HTMLFormElement) || ev.defaultPrevented) return;
      const botao = ev.submitter instanceof HTMLElement ? ev.submitter : null;
      if (!formularioDeAcao(form, botao)) return;
      if (form.hasAttribute("data-salvando")) {
        // Já está salvando: ignora o segundo clique.
        ev.preventDefault();
        ev.stopImmediatePropagation();
        return;
      }
      for (const el of [form, botao]) {
        if (!el) continue;
        el.setAttribute("data-salvando", "");
        el.setAttribute("aria-busy", "true");
        marcados.add(el);
      }
      // Se nenhum pedido sair (ex.: a pessoa cancelou uma confirmação), solta o botão logo.
      clearTimeout(semPedido);
      semPedido = setTimeout(() => {
        if (!emAndamento) limpar();
      }, 2000);
      // Nunca deixa um botão travado para sempre.
      clearTimeout(seguranca);
      seguranca = setTimeout(limpar, 90_000);
    };
    window.addEventListener("submit", aoEnviar, true);

    const aoMudar = (ev: Event) => {
      const d = (ev as CustomEvent<{ fase: "inicio" | "fim"; ok?: boolean }>).detail;
      clearTimeout(esconder);
      if (d.fase === "inicio") {
        clearTimeout(semPedido);
        setFase("salvando");
        return;
      }
      if (emAndamento > 0) return;
      // Espera a tela se atualizar com o que foi salvo antes de soltar o botão.
      setTimeout(limpar, 300);
      setFase(d.ok ? "salvo" : "erro");
      esconder = setTimeout(() => setFase("parado"), d.ok ? 2500 : 6000);
    };
    window.addEventListener(EVENTO, aoMudar);

    return () => {
      if (window.fetch === fetchVigiado) window.fetch = fetchOriginal;
      window.removeEventListener("submit", aoEnviar, true);
      window.removeEventListener(EVENTO, aoMudar);
      clearTimeout(esconder);
      limpar();
    };
  }, []);

  if (fase === "parado") return null;
  const estilo = {
    salvando: "bg-marca-900 text-white",
    salvo: "bg-emerald-600 text-white",
    erro: "bg-red-600 text-white",
  }[fase];
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-6 z-[60] flex justify-center px-4">
      <div className={`flex items-center gap-2 rounded-full px-5 py-3 text-sm font-semibold shadow-lg ${estilo}`}>
        {fase === "salvando" && <span aria-hidden className="h-4 w-4 animate-spin rounded-full border-2 border-white border-r-transparent" />}
        {fase === "salvando" && "Salvando... aguarde"}
        {fase === "salvo" && "✓ Pronto, salvo!"}
        {fase === "erro" && "Não deu certo. Confira a internet e tente de novo."}
      </div>
    </div>
  );
}
