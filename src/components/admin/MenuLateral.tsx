"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

/**
 * Menu do painel: uma barra fina com ícones na lateral, que abre ao passar o mouse.
 * No celular, vira um botão "Menu" que abre a lista por cima da página.
 * Também mostra as abas da seção aberta no topo da página.
 *
 * Organização (dez/2026):
 *  Gestão     — Painel rápido · Alunos · Cursos · Comunicação · Loja virtual · Sistema
 *  Financeiro — Vendas · Retiradas · Recuperar vendas · Divulgação
 * Cada sub-item tem a sua permissão (secao). Os endereços das páginas não mudaram.
 */

export type Secao = "painel" | "financeiro" | "vendas" | "alunos" | "cursos" | "loja" | "funcionarios" | "mensagens" | "sistema";
/** Números de "novas" mostrados ao lado do item do menu, pelo endereço (ex.: mensagens novas). */
export type Contadores = Record<string, number>;

/**
 * O painel tem duas áreas, trocadas pela chave no topo: Gestão (alunos, cursos, equipe) e Financeiro (dinheiro).
 * O login e o sistema são um só; cada área mostra só os itens dela no menu.
 */
export type Area = "gestao" | "financeiro";

interface Sub {
  rotulo: string;
  href: string;
  /** Permissão para ver este item (padrão: a do grupo). */
  secao?: Secao;
  /** Outros endereços que também acendem este item (ex.: /admin/certificados em "Formados e certificados"). */
  tambem?: string[];
}

interface Item {
  area: Area;
  secao: Secao;
  rotulo: string;
  href: string;
  icone: React.ReactNode;
  sub?: Sub[];
}

const svg = (d: React.ReactNode) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className="h-6 w-6 shrink-0" aria-hidden>
    {d}
  </svg>
);

export const MENU: Item[] = [
  /* ---------------- Gestão ---------------- */
  { area: "gestao", secao: "painel", rotulo: "Painel rápido", href: "/admin", icone: svg(<><rect x="3" y="3" width="7" height="9" rx="1.5" /><rect x="14" y="3" width="7" height="5" rx="1.5" /><rect x="14" y="12" width="7" height="9" rx="1.5" /><rect x="3" y="16" width="7" height="5" rx="1.5" /></>) },
  {
    area: "gestao", secao: "alunos", rotulo: "Alunos", href: "/admin/alunos",
    icone: svg(<><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5" /><circle cx="17" cy="9" r="2.5" /><path d="M17 14.5c2.3 0 4 1.5 4.5 4" /></>),
    sub: [
      { rotulo: "Todos os alunos", href: "/admin/alunos" },
      { rotulo: "Progresso", href: "/admin/alunos/ranking" },
      { rotulo: "Formados", href: "/admin/alunos/formados" },
      { rotulo: "Certificados emitidos", href: "/admin/certificados" },
      { rotulo: "Carteirinha (pré-lista)", href: "/admin/alunos/carteirinha" },
      { rotulo: "Cadastrar aluno", href: "/admin/alunos/novo" },
    ],
  },
  {
    area: "gestao", secao: "cursos", rotulo: "Cursos", href: "/admin/cursos/alunos",
    icone: svg(<><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z" /><path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5" /><path d="M9 7.5h7" /></>),
    sub: [
      { rotulo: "Alunos por curso", href: "/admin/cursos/alunos" },
      { rotulo: "Preço e vitrine", href: "/admin/cursos" },
      { rotulo: "Pesquisa de satisfação", href: "/admin/pesquisa", secao: "alunos" },
    ],
  },
  {
    area: "gestao", secao: "mensagens", rotulo: "Comunicação", href: "/admin/mensagens",
    icone: svg(<><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4.5 4v-4A1.5 1.5 0 0 1 4 14.5z" /><path d="M8 8.5h8M8 11.5h5" /></>),
    sub: [
      { rotulo: "Suporte aos alunos", href: "/admin/mensagens" },
      { rotulo: "Problemas relatados", href: "/admin/mensagens/problemas" },
      { rotulo: "Lembretes de estudo", href: "/admin/lembretes", secao: "alunos" },
      { rotulo: "E-mails do certificado", href: "/admin/mensagens/emails" },
    ],
  },
  {
    area: "gestao", secao: "loja", rotulo: "Loja virtual", href: "/admin/configuracoes",
    icone: svg(<><path d="M3 9.5 4.5 4h15L21 9.5" /><path d="M3 9.5c0 1.4 1.1 2.5 2.5 2.5S8 10.9 8 9.5c0 1.4 1.1 2.5 2.5 2.5h3c1.4 0 2.5-1.1 2.5-2.5 0 1.4 1.1 2.5 2.5 2.5S21 10.9 21 9.5" /><path d="M5 12v8h14v-8M10 20v-4h4v4" /></>),
    sub: [
      { rotulo: "Configurações da loja", href: "/admin/configuracoes" },
      { rotulo: "Depoimentos", href: "/admin/loja/depoimentos" },
      { rotulo: "Online agora", href: "/admin/online", secao: "painel" },
    ],
  },
  {
    area: "gestao", secao: "sistema", rotulo: "Sistema", href: "/admin/funcionarios",
    icone: svg(<><circle cx="12" cy="12" r="3" /><path d="M12 2.5v2.2M12 19.3v2.2M4.6 4.6l1.6 1.6M17.8 17.8l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.6 19.4l1.6-1.6M17.8 6.2l1.6-1.6" /></>),
    sub: [
      { rotulo: "Funcionários", href: "/admin/funcionarios", secao: "funcionarios" },
      { rotulo: "Integrações", href: "/admin/integracoes" },
      { rotulo: "Conexão (API)", href: "/admin/diagnostico" },
    ],
  },

  /* ---------------- Financeiro ---------------- */
  {
    area: "financeiro", secao: "financeiro", rotulo: "Vendas", href: "/admin/financeiro/hoje",
    icone: svg(<><rect x="2.5" y="6" width="19" height="12" rx="2" /><circle cx="12" cy="12" r="2.5" /><path d="M6 9.5v5M18 9.5v5" /></>),
    sub: [
      { rotulo: "Vendas por período", href: "/admin/financeiro/hoje", tambem: ["/admin/financeiro"] },
      { rotulo: "O que mais vende", href: "/admin/financeiro/produtos" },
      { rotulo: "Extrato de vendas", href: "/admin/financeiro/recebimentos" },
      { rotulo: "Reembolsos", href: "/admin/financeiro/reembolsos" },
      { rotulo: "Taxas e prazos", href: "/admin/financeiro/taxas" },
    ],
  },
  {
    area: "financeiro", secao: "financeiro", rotulo: "Retiradas", href: "/admin/financeiro/retiradas",
    icone: svg(<><path d="M12 3v12M7.5 10.5 12 15l4.5-4.5" /><path d="M4 17v2.5A1.5 1.5 0 0 0 5.5 21h13a1.5 1.5 0 0 0 1.5-1.5V17" /></>),
    sub: [
      { rotulo: "Lançamentos e saldo", href: "/admin/financeiro/retiradas" },
      { rotulo: "Divisão entre sócios", href: "/admin/financeiro/retiradas/divisao" },
    ],
  },
  {
    area: "financeiro", secao: "financeiro", rotulo: "Recuperar vendas", href: "/admin/financeiro/devedores",
    icone: svg(<><path d="M3 4h2l2.4 11h10.2L20 8H6.2" /><circle cx="9" cy="19.5" r="1.3" /><circle cx="17" cy="19.5" r="1.3" /></>),
    sub: [
      { rotulo: "Pix, boleto e certificado", href: "/admin/financeiro/devedores" },
      { rotulo: "Carrinhos abandonados", href: "/admin/carrinhos", secao: "vendas", tambem: ["/admin/vendas"] },
    ],
  },
  {
    area: "financeiro", secao: "vendas", rotulo: "Divulgação", href: "/admin/financeiro/origem",
    icone: svg(<><path d="M3 10v4a1 1 0 0 0 1 1h2l5 4V5L6 9H4a1 1 0 0 0-1 1z" /><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" /></>),
    sub: [
      { rotulo: "De onde vêm as vendas", href: "/admin/financeiro/origem", secao: "financeiro" },
      { rotulo: "Cupons de desconto", href: "/admin/cupons" },
    ],
  },
];

/** O que a pessoa pode ver: cada grupo só com os sub-itens que ela tem permissão. */
export function menuDaPessoa(secoes: Secao[]): Item[] {
  const pode = (s: Secao) => secoes.includes(s);
  return MENU.flatMap((m) => {
    if (!m.sub) return pode(m.secao) ? [m] : [];
    const sub = m.sub.filter((s) => pode(s.secao ?? m.secao));
    if (!sub.length) return [];
    return [{ ...m, sub, href: sub.some((s) => s.href === m.href) ? m.href : sub[0].href }];
  });
}

const NA_AREA_FINANCEIRO: Secao[] = ["financeiro", "vendas"];
export const NOME_AREA: Record<Area, string> = { gestao: "Painel de Gestão", financeiro: "Painel Financeiro" };

/** Área da página aberta (pelo endereço). */
export function areaDoCaminho(pathname: string): Area {
  return ativo(pathname, MENU)?.item.area ?? "gestao";
}

/** Quem tem acesso às duas áreas vê a chave; o menu mostra só a área aberta. */
export function temDuasAreas(secoes: Secao[]) {
  return secoes.some((s) => NA_AREA_FINANCEIRO.includes(s)) && secoes.some((s) => s !== "painel" && !NA_AREA_FINANCEIRO.includes(s));
}

function itensDaArea(secoes: Secao[], pathname: string) {
  const todos = menuDaPessoa(secoes);
  if (!temDuasAreas(secoes)) return todos;
  const area = areaDoCaminho(pathname);
  return todos.filter((m) => m.area === area);
}

/** Item (e sub-item) que corresponde à página aberta. */
function ativo(pathname: string, itens: Item[]) {
  let melhor: { item: Item; href: string; tam: number } | null = null;
  const casa = (h: string) => (h === "/admin" ? pathname === "/admin" : pathname === h || pathname.startsWith(`${h}/`));
  for (const item of itens) {
    const alvos: { href: string; via: string }[] = [
      { href: item.href, via: item.href },
      ...(item.sub ?? []).flatMap((s) => [s.href, ...(s.tambem ?? [])].map((via) => ({ href: s.href, via }))),
    ];
    for (const a of alvos) {
      if (casa(a.via) && (!melhor || a.via.length > melhor.tam)) melhor = { item, href: a.href, tam: a.via.length };
    }
  }
  return melhor;
}

const Bolinha = ({ n, className = "" }: { n?: number; className?: string }) =>
  n ? <span className={`grid h-5 min-w-5 place-items-center rounded-full bg-red-600 px-1.5 text-[11px] font-bold leading-none text-white ${className}`} aria-label={`${n} novas`}>{n > 99 ? "99+" : n}</span> : null;

export const EVENTO_ABRIR_MENU = "painel-abrir-menu";
const CHAVE_RECOLHIDO = "painel-menu-recolhido";

/**
 * Menu lateral claro (estilo dos painéis de vendas modernos): sempre aberto no computador, com o nome de cada seção,
 * o item atual num fundo cinza e as sub-seções logo abaixo. A setinha recolhe o menu só para ícones (fica guardado).
 * No celular, o botão de menu da barra de cima abre a mesma lista por cima da página.
 */
export function MenuLateral({ secoes, email, sair, contadores = {}, rodape }: { secoes: Secao[]; email: string; sair: React.ReactNode; contadores?: Contadores; rodape?: React.ReactNode }) {
  const pathname = usePathname();
  const [aberto, setAberto] = useState(false);
  const [recolhido, setRecolhido] = useState(false);
  const [expandidos, setExpandidos] = useState<Record<string, boolean>>({});
  useEffect(() => setAberto(false), [pathname]);
  useEffect(() => {
    try {
      setRecolhido(localStorage.getItem(CHAVE_RECOLHIDO) === "1");
    } catch {
      /* sem armazenamento */
    }
    const abrir = () => setAberto(true);
    window.addEventListener(EVENTO_ABRIR_MENU, abrir);
    return () => window.removeEventListener(EVENTO_ABRIR_MENU, abrir);
  }, []);
  // Celular: a tecla Esc também fecha o menu
  useEffect(() => {
    if (!aberto) return;
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && setAberto(false);
    document.addEventListener("keydown", tecla);
    return () => document.removeEventListener("keydown", tecla);
  }, [aberto]);
  const recolher = (v: boolean) => {
    setRecolhido(v);
    try {
      localStorage.setItem(CHAVE_RECOLHIDO, v ? "1" : "0");
    } catch {
      /* ignora */
    }
  };
  const itens = itensDaArea(secoes, pathname);
  const fin = temDuasAreas(secoes) && areaDoCaminho(pathname) === "financeiro";
  // Cor da área no ícone do item atual: laranja na Gestão, verde no Financeiro.
  const corIcone = fin ? "text-emerald-600" : "text-laranja-600";
  const atual = ativo(pathname, itens);
  const titulo = temDuasAreas(secoes) ? NOME_AREA[areaDoCaminho(pathname)] : secoes.some((s) => s !== "painel" && !NA_AREA_FINANCEIRO.includes(s)) ? NOME_AREA.gestao : "Painel Tecpro";

  const lista = (curto: boolean) => (
    <ul className="space-y-1" onClick={(e) => (e.target as HTMLElement).closest("a") && setAberto(false)}>
      {itens.map((m) => {
        const eAtual = atual?.item === m;
        const total = m.sub ? m.sub.reduce((t, x) => t + (contadores[x.href] ?? 0), 0) : contadores[m.href] ?? 0;
        const mostraSub = !curto && m.sub && m.sub.length > 1 && (expandidos[m.href] ?? eAtual);
        return (
          <li key={m.href}>
            <div className={`group flex items-center rounded-xl transition-colors ${eAtual ? "bg-slate-100" : "hover:bg-slate-50"}`}>
              <Link
                href={m.href}
                title={m.rotulo}
                className={`flex min-w-0 flex-1 items-center gap-3 px-3 py-2.5 text-sm ${curto ? "justify-center" : ""} ${eAtual ? "font-semibold text-marca-900" : "font-medium text-slate-600 hover:text-marca-900"}`}
              >
                <span className={`relative ${eAtual ? corIcone : "text-slate-500"}`}>
                  {m.icone}
                  {curto && <Bolinha n={total} className="absolute -right-2 -top-2" />}
                </span>
                {!curto && (
                  <span className="flex flex-1 items-center justify-between gap-2 truncate">
                    {m.rotulo}
                    <Bolinha n={total} />
                  </span>
                )}
              </Link>
              {!curto && m.sub && m.sub.length > 1 && (
                <button
                  type="button"
                  onClick={() => setExpandidos((x) => ({ ...x, [m.href]: !mostraSub }))}
                  aria-label={mostraSub ? `Recolher ${m.rotulo}` : `Abrir ${m.rotulo}`}
                  aria-expanded={Boolean(mostraSub)}
                  className="mr-1 grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:text-marca-900"
                >
                  <svg viewBox="0 0 24 24" className={`h-4 w-4 transition-transform ${mostraSub ? "rotate-90" : ""}`} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden><path d="m9 6 6 6-6 6" /></svg>
                </button>
              )}
            </div>
            {mostraSub && (
              <ul className="ml-[22px] mt-1 space-y-0.5 border-l border-slate-200 pl-3">
                {m.sub!.map((s) => (
                  <li key={s.href}>
                    <Link
                      href={s.href}
                      className={`flex items-center justify-between gap-2 truncate rounded-lg px-3 py-1.5 text-[13px] ${atual?.href === s.href ? "font-semibold text-marca-900" : "text-slate-500 hover:text-marca-900"}`}
                    >
                      {s.rotulo}
                      <Bolinha n={contadores[s.href]} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </li>
        );
      })}
    </ul>
  );

  const logo = (curto: boolean) => (
    <Link href="/admin" aria-label="Painel, início" className={`flex items-center gap-2 ${curto ? "justify-center" : ""}`}>
      {curto ? (
        <span className="grid h-10 w-10 place-items-center rounded-xl bg-marca-900 text-sm font-extrabold text-laranja-500">T</span>
      ) : (
        <span className="flex items-center rounded-xl bg-marca-900 px-2.5 py-1.5">
          <Image src="/logo-tecpro.png" alt="Tecpro Multi Ensino" width={110} height={40} className="h-8 w-auto" priority />
        </span>
      )}
    </Link>
  );

  const fimDoMenu = (curto: boolean) =>
    curto ? null : (
      <div className="mt-auto space-y-4 pt-6">
        {rodape}
        <div className="rounded-2xl border border-slate-200 bg-white p-3">
          <p className="truncate text-xs text-slate-500" title={email}>{email}</p>
          <div className="mt-2">{sair}</div>
        </div>
      </div>
    );

  return (
    <>
      {/* Computador: menu claro, sempre aberto (ou recolhido em ícones) */}
      <div className="hidden shrink-0 border-r border-slate-200 bg-white md:block print:hidden">
      <aside className={`sticky top-0 z-30 h-screen bg-white transition-[width] duration-200 ${recolhido ? "w-[76px]" : "w-64"}`}>
        <button
          type="button"
          onClick={() => recolher(!recolhido)}
          className="absolute -right-3 top-7 z-10 grid h-6 w-6 place-items-center rounded-full border border-slate-200 bg-white text-slate-500 shadow-sm hover:text-marca-900"
          aria-label={recolhido ? "Abrir o menu" : "Recolher o menu"}
          title={recolhido ? "Abrir o menu" : "Recolher o menu"}
        >
          <svg viewBox="0 0 24 24" className={`h-3.5 w-3.5 ${recolhido ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" aria-hidden><path d="m15 6-6 6 6 6" /></svg>
        </button>
        <nav aria-label="Menu do painel" className="flex h-full flex-col overflow-y-auto px-3 py-4">
          <div className={`mb-2 flex items-center ${recolhido ? "justify-center" : "justify-between"} gap-2 px-1`}>
            {logo(recolhido)}
          </div>
          {!recolhido && <p className="mb-2 mt-4 px-3 text-[11px] font-bold uppercase tracking-wider text-slate-400">{titulo}</p>}
          {recolhido && <div className="h-4" />}
          {lista(recolhido)}
          {fimDoMenu(recolhido)}
        </nav>
      </aside>
      </div>

      {/* Celular: o botão de menu da barra de cima abre esta lista por cima da página */}
      {aberto && (
        <div className="fixed inset-0 z-50 md:hidden">
          <button type="button" aria-label="Fechar o menu" onClick={() => setAberto(false)} className="absolute inset-0 bg-marca-950/40" />
          <nav aria-label="Menu do painel" className="absolute inset-y-0 left-0 flex w-[86%] max-w-xs flex-col overflow-y-auto bg-white px-3 py-4 shadow-2xl">
            <div className="mb-2 flex items-center justify-between gap-2 px-1">
              {logo(false)}
              <button onClick={() => setAberto(false)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-semibold text-marca-900">Fechar</button>
            </div>
            <p className="mb-2 mt-4 px-3 text-[11px] font-bold uppercase tracking-wider text-slate-400">{titulo}</p>
            {lista(false)}
            {fimDoMenu(false)}
          </nav>
        </div>
      )}
    </>
  );
}

/** Abas da seção aberta (ex.: Financeiro > Resumo | Matrículas e recebimentos | Recuperar vendas). */
export function AbasSecao({ secoes, contadores = {} }: { secoes: Secao[]; contadores?: Contadores }) {
  const pathname = usePathname();
  const atual = ativo(pathname, menuDaPessoa(secoes));
  if (!atual?.item.sub || atual.item.sub.length < 2) return null;
  const sublinhado = temDuasAreas(secoes) && areaDoCaminho(pathname) === "financeiro" ? "border-emerald-500" : "border-laranja-500";
  // Estilo das abas: sublinhado fino embaixo do nome, como nos painéis de vendas.
  return (
    <nav aria-label={atual.item.rotulo} className="mb-6 flex gap-1 overflow-x-auto border-b border-slate-200 print:hidden">
      {atual.item.sub.map((s) => (
        <Link
          key={s.href}
          href={s.href}
          className={`-mb-px flex items-center gap-2 whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-semibold ${atual.href === s.href ? `${sublinhado} text-marca-900` : "border-transparent text-slate-500 hover:text-marca-900"}`}
        >
          {s.rotulo}
          <Bolinha n={contadores[s.href]} />
        </Link>
      ))}
    </nav>
  );
}
