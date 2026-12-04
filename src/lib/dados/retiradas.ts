import "server-only";
import { randomUUID } from "node:crypto";
import { bancoEmDemonstracao, db } from "./index";

/**
 * Retiradas da conta (Financeiro > Retiradas): cada saída de dinheiro da conta da escola, lançada à mão.
 *
 * Sem SQL novo: cada lançamento é uma linha da tabela configuracoes_loja com a chave
 * "retirada:<dia>:<id>" (o dia na chave deixa o banco filtrar o período rápido).
 * A divisão combinada entre sócios e escola fica na chave "retiradas_config".
 * Os comprovantes (print do Pix, PDF) ficam no Storage do Supabase, numa pasta PRIVADA "comprovantes"
 * criada sozinha no primeiro envio. Só o painel abre, com um link que vale 2 minutos.
 */

export type TipoRetirada = "socio" | "anuncio" | "despesa" | "reserva";

export const TIPOS: Record<TipoRetirada, { nome: string; curto: string; cor: string; ajuda: string }> = {
  socio: { nome: "Retirada de sócio", curto: "Sócio", cor: "bg-marca-100 text-marca-900", ajuda: "Dinheiro que um sócio tirou para ele." },
  anuncio: { nome: "Investimento em anúncios", curto: "Anúncios", cor: "bg-amber-100 text-amber-900", ajuda: "Dinheiro colocado em anúncios (Instagram/Facebook, Google, TikTok...)." },
  despesa: { nome: "Despesa da escola", curto: "Despesa", cor: "bg-red-100 text-red-800", ajuda: "Contas da escola: ferramentas do site, contador, impostos e outros gastos." },
  reserva: { nome: "Reserva da escola", curto: "Reserva", cor: "bg-emerald-100 text-emerald-800", ajuda: "Dinheiro da escola tirado do Mercado Pago para guardar (poupança, outra conta da escola). Continua sendo da escola." },
};

/** Sugestões que aparecem no campo "Onde / com o quê". A pessoa pode escrever outra coisa. */
export const SUGESTOES: Record<Exclude<TipoRetirada, "socio">, string[]> = {
  anuncio: ["Meta (Instagram/Facebook)", "Google", "TikTok", "YouTube", "Influenciador"],
  despesa: ["Vercel (site)", "Supabase (banco de dados)", "Resend (e-mails)", "Google Workspace (e-mail da empresa)", "Escola Avançada", "Contador", "Impostos", "Domínio", "Outra"],
  reserva: ["Poupança da escola", "Conta da escola no banco", "Caixa para emergências"],
};

export interface Comprovante {
  caminho: string;
  nome: string;
  tipo: string;
}

export interface Retirada {
  id: string;
  /** Dia em que o dinheiro saiu (AAAA-MM-DD) */
  dia: string;
  valorCentavos: number;
  tipo: TipoRetirada;
  /** Sócio (Islam, Michel), plataforma do anúncio ou o que foi pago */
  destino: string;
  obs: string;
  comprovante: Comprovante | null;
  /** E-mail de quem lançou no painel */
  lancadoPor: string;
  criadoEm: string;
}

export interface ConfigRetiradas {
  socios: { nome: string; pct: number }[];
  escolaPct: number;
  /** false = a divisão ainda não foi combinada (o painel mostra só o que cada um tirou) */
  definida: boolean;
}

export const CONFIG_PADRAO: ConfigRetiradas = {
  socios: [{ nome: "Islam", pct: 0 }, { nome: "Michel", pct: 0 }],
  escolaPct: 0,
  definida: false,
};

const PREFIXO = "retirada:";
const CHAVE_CONFIG = "retiradas_config";
const PASTA = "comprovantes";

const g = globalThis as unknown as { __retiradasDemo?: Retirada[]; __configRetiradasDemo?: ConfigRetiradas; __comprovantesDemo?: Map<string, { tipo: string; dados: Buffer }> };
const demo = () => (g.__retiradasDemo ??= process.env.FOTOS_DEMO ? exemplos() : []);
const arquivosDemo = () => (g.__comprovantesDemo ??= new Map());

/* ---------- Lançamentos ---------- */

/** Lançamentos com o dia entre `de` e `ate` (AAAA-MM-DD), do mais novo para o mais antigo. */
export async function listarRetiradas(de: string, ate: string): Promise<Retirada[]> {
  const ordenar = (l: Retirada[]) => l.sort((a, b) => b.dia.localeCompare(a.dia) || b.criadoEm.localeCompare(a.criadoEm));
  if (bancoEmDemonstracao) return ordenar(demo().filter((r) => r.dia >= de && r.dia <= ate));
  const POR_PAGINA = 1000;
  const todos: Retirada[] = [];
  for (let i = 0; i < 20000; i += POR_PAGINA) {
    const { data, error } = await db()
      .from("configuracoes_loja")
      .select("valor")
      .gte("chave", `${PREFIXO}${de}`)
      .lte("chave", `${PREFIXO}${ate}:~`)
      .order("chave")
      .range(i, i + POR_PAGINA - 1);
    if (error) throw error;
    for (const r of data ?? []) todos.push(r.valor as Retirada);
    if (!data || data.length < POR_PAGINA) break;
  }
  return ordenar(todos);
}

export async function salvarRetirada(nova: Omit<Retirada, "id" | "criadoEm">): Promise<Retirada> {
  const r: Retirada = { ...nova, id: randomUUID().slice(0, 12), criadoEm: new Date().toISOString() };
  if (bancoEmDemonstracao) {
    demo().push(r);
    return r;
  }
  const { error } = await db()
    .from("configuracoes_loja")
    .insert({ chave: `${PREFIXO}${r.dia}:${r.id}`, valor: r, atualizado_em: r.criadoEm });
  if (error) throw error;
  return r;
}

async function obterRetirada(dia: string, id: string): Promise<Retirada | null> {
  if (bancoEmDemonstracao) return demo().find((r) => r.id === id && r.dia === dia) ?? null;
  const { data, error } = await db().from("configuracoes_loja").select("valor").eq("chave", `${PREFIXO}${dia}:${id}`).maybeSingle();
  if (error) throw error;
  return (data?.valor as Retirada) ?? null;
}

/** Apaga o lançamento e o comprovante dele. */
export async function apagarRetirada(dia: string, id: string): Promise<void> {
  const r = await obterRetirada(dia, id);
  if (!r) return;
  if (bancoEmDemonstracao) {
    g.__retiradasDemo = demo().filter((x) => x.id !== id);
    if (r.comprovante) arquivosDemo().delete(r.comprovante.caminho);
    return;
  }
  const { error } = await db().from("configuracoes_loja").delete().eq("chave", `${PREFIXO}${dia}:${id}`);
  if (error) throw error;
  if (r.comprovante) await db().storage.from(PASTA).remove([r.comprovante.caminho]).catch(() => undefined);
}

/* ---------- Comprovantes ---------- */

export const TIPOS_COMPROVANTE = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
export const MAX_COMPROVANTE = 4 * 1024 * 1024;

/** Guarda o arquivo na pasta privada e devolve onde ficou. */
export async function guardarComprovante(arquivo: File, dia: string): Promise<Comprovante> {
  const ext = arquivo.type === "application/pdf" ? "pdf" : arquivo.type === "image/png" ? "png" : arquivo.type === "image/webp" ? "webp" : "jpg";
  const caminho = `${dia.slice(0, 7)}/${dia}-${randomUUID().slice(0, 12)}.${ext}`;
  const c: Comprovante = { caminho, nome: arquivo.name.slice(0, 120) || `comprovante.${ext}`, tipo: arquivo.type };
  const dados = Buffer.from(await arquivo.arrayBuffer());
  if (bancoEmDemonstracao) {
    arquivosDemo().set(caminho, { tipo: arquivo.type, dados });
    return c;
  }
  const enviar = () => db().storage.from(PASTA).upload(caminho, dados, { contentType: arquivo.type, upsert: false });
  let { error } = await enviar();
  if (error && /bucket not found|not found/i.test(error.message)) {
    // Primeira vez: cria a pasta (privada, sem link público) e tenta de novo.
    await db().storage.createBucket(PASTA, { public: false, fileSizeLimit: MAX_COMPROVANTE, allowedMimeTypes: TIPOS_COMPROVANTE });
    ({ error } = await enviar());
  }
  if (error) throw error;
  return c;
}

/** Link que vale 2 minutos para abrir o comprovante (ou o próprio arquivo, no modo demonstração). */
export async function abrirComprovante(caminho: string): Promise<{ url: string } | { tipo: string; dados: Buffer } | null> {
  if (bancoEmDemonstracao) return arquivosDemo().get(caminho) ?? null;
  const { data, error } = await db().storage.from(PASTA).createSignedUrl(caminho, 120);
  if (error || !data?.signedUrl) return null;
  return { url: data.signedUrl };
}

/* ---------- Divisão combinada ---------- */

export async function obterConfigRetiradas(): Promise<ConfigRetiradas> {
  if (bancoEmDemonstracao) return g.__configRetiradasDemo ?? (process.env.FOTOS_DEMO ? { socios: [{ nome: "Islam", pct: 40 }, { nome: "Michel", pct: 40 }], escolaPct: 20, definida: true } : CONFIG_PADRAO);
  const { data, error } = await db().from("configuracoes_loja").select("valor").eq("chave", CHAVE_CONFIG).maybeSingle();
  if (error) throw error;
  const v = data?.valor as Partial<ConfigRetiradas> | undefined;
  return v?.socios?.length ? { ...CONFIG_PADRAO, ...v } as ConfigRetiradas : CONFIG_PADRAO;
}

export async function salvarConfigRetiradas(c: ConfigRetiradas): Promise<void> {
  if (bancoEmDemonstracao) {
    g.__configRetiradasDemo = c;
    return;
  }
  const { error } = await db()
    .from("configuracoes_loja")
    .upsert({ chave: CHAVE_CONFIG, valor: c, atualizado_em: new Date().toISOString() }, { onConflict: "chave" });
  if (error) throw error;
}

/* ---------- Exemplos só para as prévias (modo demonstração) ---------- */

function exemplos(): Retirada[] {
  const hoje = new Date();
  const dia = (n: number) => {
    const d = new Date(hoje.getTime() - n * 86400e3);
    return d.toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
  };
  const em = (n: number) => new Date(hoje.getTime() - n * 86400e3).toISOString();
  const r = (n: number, valor: number, tipo: TipoRetirada, destino: string, obs = "", comp = false): Retirada => ({
    id: `ex${n}${tipo}${valor}`, dia: dia(n), valorCentavos: valor, tipo, destino, obs,
    comprovante: comp ? { caminho: "demo.png", nome: "pix.png", tipo: "image/png" } : null,
    lancadoPor: "admin@demo.tecpro", criadoEm: em(n),
  });
  return [
    r(0, 50000, "anuncio", "Meta (Instagram/Facebook)", "Campanha cursos grátis dezembro", true),
    r(1, 120000, "socio", "Islam", "Pix para conta pessoal", true),
    r(1, 120000, "socio", "Michel", "Pix para conta pessoal", true),
    r(2, 2000, "despesa", "Resend (e-mails)", "Plano mensal"),
    r(2, 2500, "despesa", "Supabase (banco de dados)", "Plano Pro"),
    r(3, 30000, "reserva", "Poupança da escola", "Reserva de emergência", true),
    r(3, 10000, "despesa", "Vercel (site)", ""),
    r(2, 25000, "anuncio", "Google", "Pesquisa: curso de informática grátis"),
  ];
}
