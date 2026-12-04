import "server-only";
import { randomUUID } from "node:crypto";
import { bancoEmDemonstracao, db } from "./index";
import type { Canal, Origem } from "../origem";

/**
 * Links de divulgação salvos no painel (Financeiro > De onde vêm as vendas) e cadastros grátis com a origem.
 *
 * Tudo fica na tabela configuracoes_loja, sem SQL novo:
 *  - "links_divulgacao": a lista de links salvos;
 *  - "cadastro:<e-mail>|<curso>": cada matrícula em curso GRÁTIS, com o lugar de onde a pessoa veio.
 *
 * Um link é reconhecido pela marca que leva no endereço: lugar (?origem=), se é anúncio e o nome (utm_campaign).
 * Por isso cada link salvo ganha um nome único.
 */

export interface LinkDivulgacao {
  id: string;
  /** Nome que a escola deu, ex.: "Bio do Instagram" */
  nome: string;
  canal: Canal;
  anuncio: boolean;
  /** Vai no utm_campaign do link (nome sem acento nem espaço) */
  campanha: string;
  /** Onde o link foi postado, ex.: "Instagram (bio, stories, posts)" */
  lugar: string;
  /** Página de destino, ex.: /cursos/excel */
  caminho: string;
  paginaNome: string;
  criadoEm: string;
}

export interface CadastroGratis {
  email: string;
  cursoId: string;
  em: string;
  origem: Origem | null;
}

/** Chave que liga visitas, cadastros e vendas ao mesmo link. */
export function chaveDoLink(o: { canal: string; anuncio: boolean; campanha?: string | null } | null | undefined): string {
  if (!o) return "nenhuma";
  return `${o.canal}|${o.anuncio ? 1 : 0}|${o.campanha ?? ""}`;
}

const CHAVE_LINKS = "links_divulgacao";
const PREFIXO_CADASTRO = "cadastro:";

const g = globalThis as unknown as { __linksDemo?: LinkDivulgacao[]; __cadastrosDemo?: CadastroGratis[] };
const linksDemo = () => (g.__linksDemo ??= process.env.FOTOS_DEMO ? exemploLinks() : []);
const cadastrosDemo = () => (g.__cadastrosDemo ??= process.env.FOTOS_DEMO ? exemploCadastros() : []);

/* ---------- Links salvos ---------- */

export async function listarLinksDivulgacao(): Promise<LinkDivulgacao[]> {
  if (bancoEmDemonstracao) return [...linksDemo()];
  const { data, error } = await db().from("configuracoes_loja").select("valor").eq("chave", CHAVE_LINKS).maybeSingle();
  if (error) throw error;
  return Array.isArray(data?.valor) ? (data.valor as LinkDivulgacao[]) : [];
}

async function gravarLinks(lista: LinkDivulgacao[]): Promise<void> {
  if (bancoEmDemonstracao) {
    g.__linksDemo = lista;
    return;
  }
  const { error } = await db()
    .from("configuracoes_loja")
    .upsert({ chave: CHAVE_LINKS, valor: lista, atualizado_em: new Date().toISOString() }, { onConflict: "chave" });
  if (error) throw error;
}

/** Salva um link novo. Se já houver outro com a mesma marca, acrescenta -2, -3... ao nome do endereço. */
export async function salvarLinkDivulgacao(novo: Omit<LinkDivulgacao, "id" | "criadoEm">): Promise<LinkDivulgacao> {
  const lista = await listarLinksDivulgacao();
  const usadas = new Set(lista.map((l) => chaveDoLink(l)));
  let campanha = novo.campanha;
  for (let n = 2; usadas.has(chaveDoLink({ ...novo, campanha })); n++) campanha = `${novo.campanha}-${n}`;
  const link: LinkDivulgacao = { ...novo, campanha, id: randomUUID().slice(0, 8), criadoEm: new Date().toISOString() };
  await gravarLinks([link, ...lista].slice(0, 300));
  return link;
}

export async function removerLinkDivulgacao(id: string): Promise<void> {
  const lista = await listarLinksDivulgacao();
  await gravarLinks(lista.filter((l) => l.id !== id));
}

/* ---------- Cadastros em curso grátis ---------- */

/** Anota a matrícula grátis com a origem. Só a primeira vez de cada aluno em cada curso. Nunca derruba a matrícula. */
export async function registrarCadastroGratis(email: string, cursoId: string, origem: Origem | null): Promise<void> {
  const c: CadastroGratis = { email: email.trim().toLowerCase(), cursoId, em: new Date().toISOString(), origem };
  try {
    if (bancoEmDemonstracao) {
      if (!cadastrosDemo().some((x) => x.email === c.email && x.cursoId === cursoId)) cadastrosDemo().push(c);
      return;
    }
    const { error } = await db()
      .from("configuracoes_loja")
      .upsert({ chave: `${PREFIXO_CADASTRO}${c.email}|${cursoId}`, valor: c, atualizado_em: c.em }, { onConflict: "chave", ignoreDuplicates: true });
    if (error) throw error;
  } catch (e) {
    console.error("[cadastro-origem]", e instanceof Error ? e.message : e);
  }
}

/** Cadastros grátis a partir de `desde` (data/hora ISO). */
export async function listarCadastrosGratis(desde: string): Promise<CadastroGratis[]> {
  if (bancoEmDemonstracao) return cadastrosDemo().filter((c) => c.em >= desde);
  // O banco devolve no máximo 1000 linhas por consulta (mesmo pedindo mais), então busca em páginas.
  const POR_PAGINA = 1000;
  const todos: CadastroGratis[] = [];
  for (let de = 0; de < 50000; de += POR_PAGINA) {
    const { data, error } = await db()
      .from("configuracoes_loja")
      .select("valor")
      .like("chave", `${PREFIXO_CADASTRO}%`)
      .gte("atualizado_em", desde)
      .order("chave")
      .range(de, de + POR_PAGINA - 1);
    if (error) throw error;
    for (const r of data ?? []) todos.push(r.valor as CadastroGratis);
    if (!data || data.length < POR_PAGINA) break;
  }
  return todos;
}

/* ---------- Exemplos só para as prévias (modo demonstração) ---------- */

function exemploLinks(): LinkDivulgacao[] {
  const d = (h: number) => new Date(Date.now() - h * 3600e3).toISOString();
  return [
    { id: "a1", nome: "Bio do Instagram", canal: "instagram", anuncio: false, campanha: "bio-do-instagram", lugar: "Instagram (bio, stories, posts)", caminho: "/cursos", paginaNome: "Todos os cursos", criadoEm: d(90) },
    { id: "a2", nome: "Anúncio Excel novembro", canal: "instagram", anuncio: true, campanha: "anuncio-excel-novembro", lugar: "Anúncio no Instagram", caminho: "/cursos/excel", paginaNome: "Curso: Excel", criadoEm: d(70) },
    { id: "a3", nome: "Grupo de mães do bairro", canal: "whatsapp", anuncio: false, campanha: "grupo-de-maes-do-bairro", lugar: "WhatsApp (status, grupos, listas)", caminho: "/cursos?tipo=gratuitos", paginaNome: "Cursos gratuitos", criadoEm: d(40) },
    { id: "a4", nome: "Página do Facebook", canal: "facebook", anuncio: false, campanha: "pagina-do-facebook", lugar: "Facebook (página, grupos)", caminho: "/", paginaNome: "Página inicial", criadoEm: d(20) },
  ];
}

function exemploCadastros(): CadastroGratis[] {
  const r: CadastroGratis[] = [];
  const add = (n: number, origem: Origem | null) => {
    for (let i = 0; i < n; i++) r.push({ email: `exemplo${r.length}@gmail.com`, cursoId: String(200 + (i % 5)), em: new Date(Date.now() - (i + 1) * 3 * 3600e3).toISOString(), origem });
  };
  add(23, { canal: "instagram", anuncio: false, campanha: "bio-do-instagram" });
  add(41, { canal: "instagram", anuncio: true, campanha: "anuncio-excel-novembro" });
  add(17, { canal: "whatsapp", anuncio: false, campanha: "grupo-de-maes-do-bairro" });
  add(9, { canal: "google", anuncio: false });
  add(6, { canal: "instagram", anuncio: false });
  add(31, null);
  return r;
}
