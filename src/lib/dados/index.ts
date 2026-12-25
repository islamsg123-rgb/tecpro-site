import { urlSupabase } from "@/lib/supabase-url";
import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Banco MÍNIMO do site (Supabase). Cadastro e matrículas ficam na Escola Avançada;
 * aqui só guardamos:
 *  - o vínculo entre o e-mail de login e o código do aluno na Escola Avançada;
 *  - as aulas concluídas.
 * Sem SUPABASE_SERVICE_ROLE_KEY, usa um banco de DEMONSTRAÇÃO em memória.
 */

const URL_SUPABASE = urlSupabase();
const CHAVE_SERVICO = process.env.SUPABASE_SERVICE_ROLE_KEY;
export const bancoEmDemonstracao = !URL_SUPABASE || !CHAVE_SERVICO;

export const EMAIL_DEMO = "aluno@demo.tecpro";

const norm = (email: string) => email.trim().toLowerCase();

let cliente: SupabaseClient | null = null;
export function db(): SupabaseClient {
  cliente ??= createClient(URL_SUPABASE!, CHAVE_SERVICO!, { auth: { persistSession: false } });
  return cliente;
}

/* ---------- Leitura rápida de tabelas grandes (painel) ---------- */

type Pagina<R> = PromiseLike<{ data: R[] | null; error: unknown; count?: number | null }>;

/**
 * Lê uma tabela grande inteira. O Supabase devolve no máximo 1000 linhas por vez; antes o painel pedia
 * uma página, esperava, pedia a próxima... Agora a 1ª página já diz o total e as outras vêm 6 de cada vez, juntas.
 * `pagina(de, ate, contar)` monta a consulta (sempre com a mesma ordem, para as páginas não se misturarem).
 */
export async function lerEmPaginas<R>(pagina: (de: number, ate: number, contar: boolean) => Pagina<R>, limite = 500_000): Promise<R[]> {
  const primeira = await pagina(0, Math.min(999, limite - 1), true);
  if (primeira.error) throw primeira.error;
  const out: R[] = [...(primeira.data ?? [])];
  const total = Math.min(primeira.count ?? out.length, limite);
  const inicios: number[] = [];
  for (let de = 1000; de < total; de += 1000) inicios.push(de);
  for (let i = 0; i < inicios.length; i += 6) {
    const lote = await Promise.all(inicios.slice(i, i + 6).map((de) => pagina(de, Math.min(de + 999, limite - 1), false)));
    for (const r of lote) {
      if (r.error) throw r.error;
      out.push(...(r.data ?? []));
    }
  }
  return out;
}

/**
 * Guarda por pouco tempo (na memória do servidor) contas pesadas do painel, para abrir
 * Painel rápido, Alunos e Formados em seguida sem refazer tudo. Pedidos ao mesmo tempo esperam a mesma conta.
 */
const memoPainel = ((globalThis as unknown as { __memoPainel?: Map<string, { em: number; p: Promise<unknown> }> }).__memoPainel ??= new Map());
export const SEGUNDOS_MEMO_PAINEL = 60;

/** Até quanto tempo uma conta "velha" ainda é mostrada na hora enquanto a nova é feita por trás. */
const SEGUNDOS_MOSTRAR_VELHO = 15 * 60;
const memoPronto = ((globalThis as unknown as { __memoPainelPronto?: Map<string, { em: number; v: unknown }> }).__memoPainelPronto ??= new Map());

export function lembrarPainel<T>(chave: string, calcular: () => Promise<T>, segundos = SEGUNDOS_MEMO_PAINEL): Promise<T> {
  const agora = Date.now();
  const guardado = memoPainel.get(chave);
  if (guardado && agora - guardado.em < segundos * 1000) return guardado.p as Promise<T>;
  const p = calcular();
  memoPainel.set(chave, { em: agora, p });
  p.then((v) => memoPronto.set(chave, { em: Date.now(), v }), () => memoPainel.delete(chave));
  // Já existe uma resposta recente (até 15 min): devolve ela na hora e a nova fica pronta para a próxima abertura.
  const pronto = memoPronto.get(chave);
  if (pronto && agora - pronto.em < SEGUNDOS_MOSTRAR_VELHO * 1000) {
    p.catch(() => undefined);
    return Promise.resolve(pronto.v as T);
  }
  return p;
}

/** Esquece as contas guardadas (depois de excluir aluno, apagar progresso etc.). */
export function esquecerContasDoPainel(): void {
  memoPainel.clear();
  memoPronto.clear();
}

/** Chama uma função de resumo criada no Supabase (painel-rapido.sql). Se ela ainda não existir, devolve null. */
async function resumoNoBanco<T>(funcao: string): Promise<T | null> {
  const { data, error } = await db().rpc(funcao);
  if (error) {
    console.warn(`[painel] função ${funcao} indisponível, lendo a tabela inteira:`, error.message);
    return null;
  }
  return data as T;
}

/* ---------- Demonstração (memória) ---------- */
interface Memoria {
  configuracoes?: Map<string, ConfigCurso>;
  certificadosPagos?: Map<string, string>; // "email|curso" -> cobrança
  certificados?: Map<string, Certificado>; // código -> certificado
  alunos: Map<string, { eaUsuarioId: string; nome: string | null }>;
  progresso: Map<string, Set<string>>; // "email|curso" -> aulas concluídas
  etapas?: Map<string, Date>; // "email|curso|aula#etapa" -> quando
}
const g = globalThis as unknown as { __bancoDemo?: Memoria };
const mem: Memoria = (g.__bancoDemo ??= {
  alunos: new Map([[EMAIL_DEMO, { eaUsuarioId: "sim-demo", nome: "Aluno Demonstração" }]]),
  progresso: new Map([
    [`${EMAIL_DEMO}|101`, new Set(["Excel-1", "Excel-2", "Excel-3", "Excel-4", "Excel-5", "Excel-6", "Excel-7"])],
    [`${EMAIL_DEMO}|104`, new Set(["Design-1"])],
  ]),
});

/* ---------- Alunos ---------- */

export interface RegistroAluno {
  email: string;
  eaUsuarioId: string;
  nome: string | null;
}

export async function obterAluno(emailAluno: string): Promise<RegistroAluno | null> {
  const email = norm(emailAluno);
  if (bancoEmDemonstracao) {
    const a = mem.alunos.get(email);
    return a ? { email, ...a } : null;
  }
  const { data, error } = await db().from("alunos").select("email, ea_usuario_id, nome").eq("email", email).maybeSingle();
  if (error) throw error;
  return data ? { email: data.email, eaUsuarioId: data.ea_usuario_id, nome: data.nome } : null;
}

export async function salvarAluno(a: RegistroAluno): Promise<void> {
  const email = norm(a.email);
  if (bancoEmDemonstracao) {
    mem.alunos.set(email, { eaUsuarioId: a.eaUsuarioId, nome: a.nome });
    return;
  }
  const { error } = await db()
    .from("alunos")
    .upsert({ email, ea_usuario_id: a.eaUsuarioId, nome: a.nome }, { onConflict: "email" });
  if (error) throw error;
}

/* ---------- Progresso ---------- */

export async function aulasConcluidas(emailAluno: string, cursoId: string): Promise<Set<string>> {
  const email = norm(emailAluno);
  if (bancoEmDemonstracao) return new Set(mem.progresso.get(`${email}|${cursoId}`) ?? []);
  const { data, error } = await db().from("progresso").select("aula_id").eq("email", email).eq("curso_id", cursoId);
  if (error) throw error;
  return new Set((data ?? []).map((r) => r.aula_id as string));
}

export async function definirAulaConcluida(emailAluno: string, cursoId: string, aulaId: string, concluida: boolean): Promise<void> {
  const email = norm(emailAluno);
  if (bancoEmDemonstracao) {
    const chave = `${email}|${cursoId}`;
    const s = mem.progresso.get(chave) ?? new Set<string>();
    if (concluida) s.add(aulaId);
    else s.delete(aulaId);
    mem.progresso.set(chave, s);
    return;
  }
  const t = db().from("progresso");
  const { error } = concluida
    ? await t.upsert({ email, curso_id: cursoId, aula_id: aulaId }, { onConflict: "email,curso_id,aula_id", ignoreDuplicates: true })
    : await t.delete().eq("email", email).eq("curso_id", cursoId).eq("aula_id", aulaId);
  if (error) throw error;
}

/* ---------- Etapas da aula (vídeo assistido, prova aprovada) ----------
 * Guardadas na mesma tabela "progresso", com o id da aula seguido de "#etapa"
 * (ex.: "123#video"). Assim não é preciso criar tabela nova no banco.
 * Essas linhas não contam como aula concluída, porque o site só conta ids de aulas reais. */

export type EtapaAula = "inicio" | "video" | "prova";
const ETAPAS: EtapaAula[] = ["inicio", "video", "prova"];

export async function etapasDaAula(emailAluno: string, cursoId: string, aulaId: string): Promise<Partial<Record<EtapaAula, Date>>> {
  const email = norm(emailAluno);
  const out: Partial<Record<EtapaAula, Date>> = {};
  if (bancoEmDemonstracao) {
    for (const e of ETAPAS) {
      const d = mem.etapas?.get(`${email}|${cursoId}|${aulaId}#${e}`);
      if (d) out[e] = d;
    }
    return out;
  }
  const { data, error } = await db()
    .from("progresso")
    .select("aula_id, concluida_em")
    .eq("email", email)
    .eq("curso_id", cursoId)
    .in("aula_id", ETAPAS.map((e) => `${aulaId}#${e}`));
  if (error) throw error;
  for (const r of data ?? []) {
    const e = String(r.aula_id).split("#").pop() as EtapaAula;
    out[e] = new Date(r.concluida_em as string);
  }
  return out;
}

/** Registra uma etapa (só a primeira vez; a data fica a do primeiro registro). */
export async function marcarEtapa(emailAluno: string, cursoId: string, aulaId: string, etapa: EtapaAula): Promise<void> {
  const email = norm(emailAluno);
  if (bancoEmDemonstracao) {
    mem.etapas ??= new Map();
    const k = `${email}|${cursoId}|${aulaId}#${etapa}`;
    if (!mem.etapas.has(k)) mem.etapas.set(k, new Date());
    return;
  }
  const { error } = await db()
    .from("progresso")
    .upsert({ email, curso_id: cursoId, aula_id: `${aulaId}#${etapa}` }, { onConflict: "email,curso_id,aula_id", ignoreDuplicates: true });
  if (error) throw error;
}

/**
 * Apaga todo o progresso do aluno em um curso (aulas concluídas e etapas de vídeo/prova).
 * Usado pelo prazo de 30 dias (prazo-certificado.ts). Devolve quantas linhas saíram.
 */
export async function apagarProgressoDoCurso(emailAluno: string, cursoId: string): Promise<number> {
  const email = norm(emailAluno);
  if (bancoEmDemonstracao) {
    const n = mem.progresso.get(`${email}|${cursoId}`)?.size ?? 0;
    mem.progresso.delete(`${email}|${cursoId}`);
    for (const k of Array.from(mem.etapas?.keys() ?? [])) if (k.startsWith(`${email}|${cursoId}|`)) mem.etapas!.delete(k);
    return n;
  }
  const { data, error } = await db().from("progresso").delete().eq("email", email).eq("curso_id", cursoId).select("aula_id");
  if (error) throw error;
  return data?.length ?? 0;
}

/* ---------- Certificados ---------- */

export interface Certificado {
  codigo: string;
  email: string;
  cursoId: string;
  nomeAluno: string;
  cursoNome: string;
  cargaHoraria: number;
  emitidoEm: string;
}

const certPagos = () => (mem.certificadosPagos ??= new Map());
const certs = () => (mem.certificados ??= new Map());

export async function registrarCertificadoPago(emailAluno: string, cursoId: string, cobrancaId: string): Promise<void> {
  const email = norm(emailAluno);
  if (bancoEmDemonstracao) {
    if (!certPagos().has(`${email}|${cursoId}`)) certPagos().set(`${email}|${cursoId}`, cobrancaId);
    return;
  }
  const { error } = await db()
    .from("certificados_pagos")
    .upsert({ email, curso_id: cursoId, cobranca_id: cobrancaId }, { onConflict: "email,curso_id", ignoreDuplicates: true });
  if (error) throw error;
}

export async function certificadoFoiPago(emailAluno: string, cursoId: string): Promise<boolean> {
  const email = norm(emailAluno);
  if (bancoEmDemonstracao) return certPagos().has(`${email}|${cursoId}`);
  const { data, error } = await db().from("certificados_pagos").select("email").eq("email", email).eq("curso_id", cursoId).maybeSingle();
  if (error) throw error;
  return Boolean(data);
}

type LinhaCert = { codigo: string; email: string; curso_id: string; nome_aluno: string; curso_nome: string; carga_horaria: number; emitido_em: string };
const daLinha = (r: LinhaCert): Certificado => ({
  codigo: r.codigo, email: r.email, cursoId: r.curso_id, nomeAluno: r.nome_aluno,
  cursoNome: r.curso_nome, cargaHoraria: r.carga_horaria, emitidoEm: r.emitido_em,
});

export async function certificadoDoAluno(emailAluno: string, cursoId: string): Promise<Certificado | null> {
  const email = norm(emailAluno);
  if (bancoEmDemonstracao) return Array.from(certs().values()).find((c) => c.email === email && c.cursoId === cursoId) ?? null;
  const { data, error } = await db().from("certificados").select("*").eq("email", email).eq("curso_id", cursoId).maybeSingle();
  if (error) throw error;
  return data ? daLinha(data as LinhaCert) : null;
}

export async function certificadoPorCodigo(codigo: string): Promise<Certificado | null> {
  const c = codigo.trim().toUpperCase();
  if (bancoEmDemonstracao) return certs().get(c) ?? null;
  const { data, error } = await db().from("certificados").select("*").eq("codigo", c).maybeSingle();
  if (error) throw error;
  return data ? daLinha(data as LinhaCert) : null;
}

/** Certificados emitidos a partir de `desde` (ISO), de todos os alunos. Usado nos e-mails "Próximo curso". */
export async function certificadosEmitidosDesde(desde: string): Promise<Certificado[]> {
  if (bancoEmDemonstracao) return Array.from(certs().values()).filter((c) => c.emitidoEm >= desde);
  return lerEmPaginas<LinhaCert>((de, ate, contar) =>
    db().from("certificados").select("*", contar ? { count: "exact" } : undefined).gte("emitido_em", desde).order("codigo").range(de, ate), 200_000)
    .then((l) => l.map(daLinha));
}

/** Todos os certificados já emitidos de um aluno (mais novos primeiro). */
export async function certificadosDoEmail(emailAluno: string): Promise<Certificado[]> {
  const email = norm(emailAluno);
  if (bancoEmDemonstracao) {
    return Array.from(certs().values()).filter((c) => c.email === email).sort((a, b) => b.emitidoEm.localeCompare(a.emitidoEm));
  }
  const { data, error } = await db().from("certificados").select("*").eq("email", email).order("emitido_em", { ascending: false });
  if (error) throw error;
  return (data as LinhaCert[]).map(daLinha);
}

/**
 * Corrige o nome impresso nos certificados já emitidos do aluno (correção pedida ao suporte).
 * Código de validação, curso, carga horária e data continuam os mesmos. Devolve os certificados atualizados.
 */
export async function corrigirNomeCertificados(emailAluno: string, nome: string, codigos?: string[]): Promise<Certificado[]> {
  const email = norm(emailAluno);
  const alvo = (await certificadosDoEmail(email)).filter((c) => !codigos || codigos.includes(c.codigo));
  if (!alvo.length) return [];
  if (bancoEmDemonstracao) {
    for (const c of alvo) certs().set(c.codigo, { ...c, nomeAluno: nome });
  } else {
    const { error } = await db().from("certificados").update({ nome_aluno: nome }).eq("email", email).in("codigo", alvo.map((c) => c.codigo));
    if (error) throw error;
  }
  return alvo.map((c) => ({ ...c, nomeAluno: nome }));
}

/** Grava o certificado. Se o aluno já tinha um para esse curso, devolve o existente. */
export async function gravarCertificado(c: Certificado): Promise<Certificado> {
  const existente = await certificadoDoAluno(c.email, c.cursoId);
  if (existente) return existente;
  const novo = { ...c, email: norm(c.email) };
  if (bancoEmDemonstracao) {
    certs().set(novo.codigo, novo);
    return novo;
  }
  const { error } = await db().from("certificados").insert({
    codigo: novo.codigo, email: novo.email, curso_id: novo.cursoId, nome_aluno: novo.nomeAluno,
    curso_nome: novo.cursoNome, carga_horaria: novo.cargaHoraria, emitido_em: novo.emitidoEm,
  });
  if (error) {
    if (error.code === "23505") return (await certificadoDoAluno(novo.email, novo.cursoId))!;
    throw error;
  }
  return novo;
}

/* ---------- Configurações do painel (por curso) ---------- */

export interface ConfigCurso {
  cursoId: string;
  /** null = usa o preço da Escola Avançada */
  precoCentavos: number | null;
  visivel: boolean;
  destaque: boolean;
  /** null = padrão do site (grátis) */
  certificadoModo: "gratis" | "pago" | null;
  certificadoPrecoCentavos: number | null;
}

/* ---------- Memória curta para configurações lidas em toda página ----------
 * Preços, cursos grátis e configuração da loja mudam raramente, mas eram lidos do banco em cada página
 * (milhares de vezes por hora). Guardamos por alguns minutos; ao salvar pelo painel, a memória é limpa. */
const MEMORIA_MS = 5 * 60 * 1000;
const gMemoria = globalThis as unknown as { __memoriaConfig?: Map<string, { ate: number; valor: Promise<unknown> }> };
const memoriaConfig = () => (gMemoria.__memoriaConfig ??= new Map());

function lembrar<T>(chave: string, buscar: () => Promise<T>): Promise<T> {
  const m = memoriaConfig();
  const atual = m.get(chave);
  if (atual && atual.ate > Date.now()) return atual.valor as Promise<T>;
  const valor = buscar();
  m.set(chave, { ate: Date.now() + MEMORIA_MS, valor });
  // Se falhar, não guardamos o erro: a próxima página tenta de novo.
  valor.catch(() => m.delete(chave));
  return valor;
}

function esquecer(chave: string) {
  memoriaConfig().delete(chave);
}

// Demonstração: o curso 104 com certificado pago, para mostrar os dois casos.
const configs = () =>
  (mem.configuracoes ??= new Map([
    ["104", { cursoId: "104", precoCentavos: null, visivel: true, destaque: false, certificadoModo: "pago", certificadoPrecoCentavos: 2990 }],
  ]));

export async function configuracoesDosCursos(): Promise<Map<string, ConfigCurso>> {
  if (bancoEmDemonstracao) return new Map(configs());
  return new Map(await lembrar("configuracoes_curso", lerConfiguracoesDosCursos));
}

async function lerConfiguracoesDosCursos(): Promise<Map<string, ConfigCurso>> {
  const { data, error } = await db().from("configuracoes_curso").select("*");
  if (error) {
    // Se o banco cair, a vitrine continua no ar com os dados da Escola Avançada.
    console.error("[dados] configuracoes_curso", error.message);
    esquecer("configuracoes_curso");
    return new Map();
  }
  return new Map(
    (data ?? []).map((r) => [
      r.curso_id as string,
      {
        cursoId: r.curso_id,
        precoCentavos: r.preco_centavos,
        visivel: r.visivel,
        destaque: r.destaque,
        certificadoModo: r.certificado_modo,
        certificadoPrecoCentavos: r.certificado_preco_centavos,
      } satisfies ConfigCurso,
    ]),
  );
}

export async function salvarConfiguracaoCurso(c: ConfigCurso): Promise<void> {
  await salvarConfiguracoesCursos([c]);
}

/** Salva vários cursos de uma vez (uma só chamada ao banco). */
export async function salvarConfiguracoesCursos(lista: ConfigCurso[]): Promise<void> {
  if (!lista.length) return;
  if (bancoEmDemonstracao) {
    for (const c of lista) configs().set(c.cursoId, c);
    return;
  }
  const agora = new Date().toISOString();
  const { error } = await db().from("configuracoes_curso").upsert(
    lista.map((c) => ({
      curso_id: c.cursoId,
      preco_centavos: c.precoCentavos,
      visivel: c.visivel,
      destaque: c.destaque,
      certificado_modo: c.certificadoModo,
      certificado_preco_centavos: c.certificadoPrecoCentavos,
      atualizado_em: agora,
    })),
    { onConflict: "curso_id" },
  );
  if (error) throw error;
  esquecer("configuracoes_curso");
}

/* ---------- Configurações gerais da loja ---------- */

export interface ConfigLoja {
  /** Prazo de acesso do aluno em meses; null = vitalício. */
  mesesDeAcesso: number | null;
  /** Mostra o botão "Avaliar" (pesquisa de satisfação) nas aulas. */
  pesquisaNasAulas: boolean;
  /** Mostra os depoimentos na página inicial. */
  mostrarDepoimentos: boolean;
  /** Carteirinha de estudante no site (faixa em Meus cursos, página /carteirinha e item do menu). */
  carteirinhaLigada?: boolean;
  /** Contatos mostrados no rodapé do site (vazio = não mostra). */
  whatsapp: string;
  emailContato: string;
  instagram: string;
  /** Preços da emissão de certificado nos cursos gratuitos, em centavos. */
  precoCertIndividual: number;
  precoCertEssencial: number;
  precoCertProfissional: number;
  /** "+1 certificado" oferecido no pagamento do Individual (vira crédito). 0 = não oferece. */
  precoCertExtra: number;
  /** Onde os pagamentos são processados. Se o escolhido não tiver chave na Vercel, usa o outro. */
  gateway: "mercadopago" | "asaas";
  /** Vídeo de parabéns na última aula de todos os cursos: arquivo do site (/video/parabens.mp4), .mp4, Panda ou YouTube. Vazio = sem vídeo. */
  videoParabens?: string;
  /** Código do Google Analytics (G-XXXXXXX). Vazio = desligado. */
  googleAnalyticsId?: string;
}
const CONFIG_LOJA_PADRAO: ConfigLoja = {
  gateway: "mercadopago",
  mesesDeAcesso: null, pesquisaNasAulas: true, mostrarDepoimentos: true, carteirinhaLigada: true, whatsapp: "", emailContato: "", instagram: "",
  precoCertIndividual: 3790, precoCertEssencial: 8990, precoCertProfissional: 12990, precoCertExtra: 1990,
  videoParabens: "/video/parabens.mp4",
  googleAnalyticsId: "",
};

const gLoja = globalThis as unknown as { __configLojaDemo?: ConfigLoja };

export async function obterConfigLoja(): Promise<ConfigLoja> {
  if (bancoEmDemonstracao) return { ...CONFIG_LOJA_PADRAO, ...gLoja.__configLojaDemo };
  return { ...(await lembrar("config_loja", lerConfigLoja)) };
}

async function lerConfigLoja(): Promise<ConfigLoja> {
  const { data, error } = await db().from("configuracoes_loja").select("valor").eq("chave", "geral").maybeSingle();
  if (error) {
    console.error("[dados] configuracoes_loja", error.message);
    esquecer("config_loja");
    return CONFIG_LOJA_PADRAO;
  }
  return { ...CONFIG_LOJA_PADRAO, ...((data?.valor as Partial<ConfigLoja>) ?? {}) };
}

export async function salvarConfigLoja(c: ConfigLoja): Promise<void> {
  if (bancoEmDemonstracao) {
    gLoja.__configLojaDemo = c;
    return;
  }
  const { error } = await db()
    .from("configuracoes_loja")
    .upsert({ chave: "geral", valor: c, atualizado_em: new Date().toISOString() }, { onConflict: "chave" });
  if (error) throw error;
  esquecer("config_loja");
}

/* ---------- Registro das matrículas (para ver no painel sem abrir os logs da Vercel) ---------- */

export interface EventoMatricula {
  quando: string;
  etapa: string;
  ok: boolean;
  detalhe: string;
}
const LIMITE_EVENTOS = 40;
const gEventos = globalThis as unknown as { __eventosDemo?: EventoMatricula[] };

/** Guarda um evento (aviso do Asaas, resposta da Escola Avançada, erro). Nunca derruba quem chamou. */
export async function registrarEventoMatricula(etapa: string, ok: boolean, detalhe: string): Promise<void> {
  const ev: EventoMatricula = { quando: new Date().toISOString(), etapa, ok, detalhe: detalhe.slice(0, 600) };
  try {
    if (bancoEmDemonstracao) {
      gEventos.__eventosDemo = [ev, ...(gEventos.__eventosDemo ?? [])].slice(0, LIMITE_EVENTOS);
      return;
    }
    const atuais = await eventosMatricula();
    await db()
      .from("configuracoes_loja")
      .upsert(
        { chave: "eventos_matricula", valor: [ev, ...atuais].slice(0, LIMITE_EVENTOS), atualizado_em: ev.quando },
        { onConflict: "chave" },
      );
  } catch (e) {
    console.error("[dados] eventos_matricula", e instanceof Error ? e.message : e);
  }
}

export async function eventosMatricula(): Promise<EventoMatricula[]> {
  if (bancoEmDemonstracao) return gEventos.__eventosDemo ?? [];
  const { data } = await db().from("configuracoes_loja").select("valor").eq("chave", "eventos_matricula").maybeSingle();
  const lista = Array.isArray(data?.valor) ? (data.valor as EventoMatricula[]) : [];
  // Eventos antigos podem ter a senha devolvida por usuarios/novo: escondemos na leitura.
  // O e-mail da Escola Avançada (usuarios/envioemail) não é mais usado: o aviso antigo de falha some da lista.
  return lista.filter((e) => e.etapa !== "usuarios/envioemail").map((e) => ({ ...e, detalhe: String(e.detalhe).replace(/("senha"\s*:\s*)("[^"]*"|[^,}\s]+)/gi, '$1"***"') }));
}

export interface AlunoListado extends RegistroAluno {
  criadoEm: string | null;
}

/** Alunos que já compraram pelo site (mais recentes primeiro). */
export async function listarAlunos(limite = 200): Promise<AlunoListado[]> {
  if (bancoEmDemonstracao) {
    return Array.from(mem.alunos, ([email, a]) => ({ email, ...a, criadoEm: null }));
  }
  const linhas = await lerEmPaginas<{ email: string; ea_usuario_id: string; nome: string | null; criado_em: string | null }>(
    (de, ate, contar) => db()
      .from("alunos")
      .select("email, ea_usuario_id, nome, criado_em", contar ? { count: "exact" } : undefined)
      .order("criado_em", { ascending: false })
      .order("email")
      .range(de, ate),
    limite,
  );
  return linhas.map((d) => ({ email: d.email, eaUsuarioId: d.ea_usuario_id, nome: d.nome, criadoEm: d.criado_em }));
}

/** Totais simples para a visão geral do painel. */
export async function contagens(): Promise<{ alunos: number; certificados: number }> {
  if (bancoEmDemonstracao) return { alunos: mem.alunos.size, certificados: certs().size };
  const [a, c] = await Promise.all([
    db().from("alunos").select("*", { count: "exact", head: true }),
    db().from("certificados").select("*", { count: "exact", head: true }),
  ]);
  return { alunos: a.count ?? 0, certificados: c.count ?? 0 };
}

/**
 * Número REAL de alunos para a página inicial (o dono não quer mostrar certificados emitidos).
 * Contado no banco no máximo 1 vez a cada 6 horas por servidor (1 contagem rápida), para não gastar.
 * Se o banco falhar, devolve null e a página simplesmente não mostra o número.
 */
const gNumeros = globalThis as unknown as { __numerosVitrine?: { em: number; v: Promise<{ alunos: number } | null> } };
export function numerosDaVitrine(): Promise<{ alunos: number } | null> {
  const atual = gNumeros.__numerosVitrine;
  if (atual && Date.now() - atual.em < 6 * 60 * 60 * 1000) return atual.v;
  const v = contarAlunos().catch((e) => {
    console.error("[dados] numerosDaVitrine", e instanceof Error ? e.message : e);
    gNumeros.__numerosVitrine = undefined;
    return null;
  });
  gNumeros.__numerosVitrine = { em: Date.now(), v };
  return v;
}

async function contarAlunos(): Promise<{ alunos: number }> {
  if (bancoEmDemonstracao) return { alunos: mem.alunos.size };
  const { count, error } = await db().from("alunos").select("*", { count: "exact", head: true });
  if (error) throw error;
  return { alunos: count ?? 0 };
}

/* ---------- Cursos gratuitos ----------
 * Guardados em configuracoes_loja (chave "cursos_gratuitos"), assim não é preciso mudar o banco. */

const gGratis = globalThis as unknown as { __gratisDemo?: string[] };

export async function cursosGratuitos(): Promise<Set<string>> {
  if (bancoEmDemonstracao) return new Set(gGratis.__gratisDemo ?? []);
  return new Set(await lembrar("cursos_gratuitos", lerCursosGratuitos));
}

async function lerCursosGratuitos(): Promise<Set<string>> {
  const { data, error } = await db().from("configuracoes_loja").select("valor").eq("chave", "cursos_gratuitos").maybeSingle();
  if (error) {
    console.error("[dados] cursos_gratuitos", error.message);
    esquecer("cursos_gratuitos");
    return new Set();
  }
  return new Set(Array.isArray(data?.valor) ? (data.valor as string[]).map(String) : []);
}

export async function definirCursoGratuito(cursoId: string, gratuito: boolean): Promise<void> {
  const atual = await cursosGratuitos();
  if (gratuito === atual.has(cursoId)) return;
  if (gratuito) atual.add(cursoId);
  else atual.delete(cursoId);
  await definirCursosGratuitos(Array.from(atual));
}

/** Substitui a lista inteira de cursos gratuitos. */
export async function definirCursosGratuitos(ids: string[]): Promise<void> {
  const lista = Array.from(new Set(ids.map(String))).sort();
  if (bancoEmDemonstracao) {
    gGratis.__gratisDemo = lista;
    return;
  }
  const { error } = await db()
    .from("configuracoes_loja")
    .upsert({ chave: "cursos_gratuitos", valor: lista, atualizado_em: new Date().toISOString() }, { onConflict: "chave" });
  if (error) throw error;
  esquecer("cursos_gratuitos");
}

/* ---------- Relatórios do painel ---------- */

export interface Atividade {
  email: string;
  cursoId: string;
  /** id da aula, ou "id#etapa" (inicio, video, prova) */
  aulaId: string;
  quando: string;
}

/** Tudo o que o aluno fez nas aulas (aulas concluídas e etapas), mais recente primeiro. */
export async function atividadesDoAluno(emailAluno: string): Promise<Atividade[]> {
  const email = norm(emailAluno);
  if (bancoEmDemonstracao) {
    const out: Atividade[] = [];
    for (const [k, aulas] of mem.progresso) {
      const [e, cursoId] = k.split("|");
      if (e === email) for (const aulaId of aulas) out.push({ email, cursoId, aulaId, quando: new Date().toISOString() });
    }
    for (const [k, d] of mem.etapas ?? []) {
      const [e, cursoId, aulaId] = k.split("|");
      if (e === email) out.push({ email, cursoId, aulaId, quando: d.toISOString() });
    }
    return out.sort((a, b) => b.quando.localeCompare(a.quando));
  }
  const { data, error } = await db()
    .from("progresso")
    .select("curso_id, aula_id, concluida_em")
    .eq("email", email)
    .order("concluida_em", { ascending: false })
    .limit(5000);
  if (error) throw error;
  return (data ?? []).map((r) => ({ email, cursoId: r.curso_id, aulaId: r.aula_id, quando: r.concluida_em }));
}

/** Data da última atividade de cada aluno nas aulas (para achar quem parou de estudar). */
export async function ultimaAtividadePorAluno(): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  if (bancoEmDemonstracao) {
    for (const email of mem.alunos.keys()) {
      const a = await atividadesDoAluno(email);
      if (a[0]) out.set(email, a[0].quando);
    }
    return out;
  }
  return new Map(await lembrarPainel("ultimaAtividade", async () => {
    const m = new Map<string, string>();
    // Rápido: o próprio banco calcula a última data de cada aluno (função criada pelo painel-rapido.sql).
    const pronto = await resumoNoBanco<Record<string, string> | null>("painel_ultima_atividade");
    if (pronto) {
      for (const [email, quando] of Object.entries(pronto)) if (quando) m.set(email, quando);
      return m;
    }
    // Sem a função: lê a tabela inteira (mais lento).
    const linhas = await lerEmPaginas<{ email: string; concluida_em: string }>((de, ate, contar) =>
      db().from("progresso").select("email, concluida_em", contar ? { count: "exact" } : undefined)
        .order("email").order("curso_id").order("aula_id").range(de, ate));
    for (const r of linhas) if (r.concluida_em && r.concluida_em > (m.get(r.email) ?? "")) m.set(r.email, r.concluida_em);
    return m;
  }));
}

export interface CertificadoListado extends Certificado {}

/** Certificados emitidos (mais recentes primeiro). */
export async function listarCertificados(limite = 500): Promise<Certificado[]> {
  if (bancoEmDemonstracao) return Array.from(certs().values()).sort((a, b) => b.emitidoEm.localeCompare(a.emitidoEm));
  const { data, error } = await db().from("certificados").select("*").order("emitido_em", { ascending: false }).limit(limite);
  if (error) throw error;
  return (data ?? []).map((r) => daLinha(r as LinhaCert));
}

/** Certificados pagos (cobrança confirmada), emitidos ou não. */
export async function listarCertificadosPagos(): Promise<{ email: string; cursoId: string; cobrancaId: string; pagoEm: string }[]> {
  if (bancoEmDemonstracao) {
    return Array.from(certPagos(), ([k, cobrancaId]) => {
      const [email, cursoId] = k.split("|");
      return { email, cursoId, cobrancaId, pagoEm: new Date().toISOString() };
    }).filter((p) => !p.cursoId.startsWith(PREFIXO_CREDITO));
  }
  const { data, error } = await db().from("certificados_pagos").select("*").order("pago_em", { ascending: false }).limit(1000);
  if (error) throw error;
  return (data ?? [])
    .filter((r) => !String(r.curso_id).startsWith(PREFIXO_CREDITO))
    .map((r) => ({ email: r.email, cursoId: r.curso_id, cobrancaId: r.cobranca_id, pagoEm: r.pago_em }));
}

/* ---------- Créditos de certificado (pacotes) ----------
 * Quem compra um pacote de 3 ou 5 certificados usa 1 no curso em que comprou e fica com o resto como crédito.
 * Cada crédito é uma linha em "certificados_pagos" com curso_id = "credito:<cobrança>:<n>" (não precisa de tabela nova).
 * Usar um crédito = trocar o curso_id dessa linha pelo curso de verdade. */

export const PREFIXO_CREDITO = "credito:";

/** Guarda N créditos de uma cobrança. Pode ser chamada de novo (aviso repetido do Asaas) sem duplicar. */
export async function registrarCreditos(emailAluno: string, cobrancaId: string, quantidade: number): Promise<void> {
  const email = norm(emailAluno);
  if (quantidade < 1) return;
  const linhas = Array.from({ length: quantidade }, (_, i) => `${PREFIXO_CREDITO}${cobrancaId}:${i + 1}`);
  if (bancoEmDemonstracao) {
    for (const l of linhas) if (!certPagos().has(`${email}|${l}`)) certPagos().set(`${email}|${l}`, cobrancaId);
    return;
  }
  const { error } = await db()
    .from("certificados_pagos")
    .upsert(linhas.map((curso_id) => ({ email, curso_id, cobranca_id: cobrancaId })), { onConflict: "email,curso_id", ignoreDuplicates: true });
  if (error) throw error;
}

async function linhasDeCredito(email: string): Promise<string[]> {
  if (bancoEmDemonstracao) {
    return Array.from(certPagos().keys()).filter((k) => k.startsWith(`${email}|${PREFIXO_CREDITO}`)).map((k) => k.split("|")[1]);
  }
  const { data, error } = await db().from("certificados_pagos").select("curso_id").eq("email", email).like("curso_id", `${PREFIXO_CREDITO}%`);
  if (error) throw error;
  return (data ?? []).map((r) => String(r.curso_id));
}

/** Quantos certificados o aluno ainda pode emitir com os pacotes que comprou. */
export async function saldoCreditos(emailAluno: string): Promise<number> {
  return (await linhasDeCredito(norm(emailAluno))).length;
}

/** Usa 1 crédito para liberar o certificado de um curso. Devolve false se não havia crédito. */
export async function usarCredito(emailAluno: string, cursoId: string): Promise<boolean> {
  const email = norm(emailAluno);
  if (await certificadoFoiPago(email, cursoId)) return true;
  for (const linha of await linhasDeCredito(email)) {
    if (bancoEmDemonstracao) {
      const cobranca = certPagos().get(`${email}|${linha}`)!;
      certPagos().delete(`${email}|${linha}`);
      certPagos().set(`${email}|${cursoId}`, cobranca);
      return true;
    }
    // Troca o "curso" da linha de crédito pelo curso de verdade. Se outra aba usou o mesmo crédito, tenta o próximo.
    const { data, error } = await db()
      .from("certificados_pagos").update({ curso_id: cursoId, pago_em: new Date().toISOString() })
      .eq("email", email).eq("curso_id", linha).select("curso_id");
    if (error) {
      if (error.code === "23505") return true; // o curso já estava pago
      throw error;
    }
    if (data?.length) return true;
  }
  return false;
}

/** Quantas aulas cada aluno concluiu em cada curso ("email|curso" -> quantidade). Só aulas reais, sem as etapas. */
/** Conta as aulas concluídas por "email|cursoId". Se `ultimaEm` vier, guarda nele quando foi a última aula concluída. */
export async function aulasConcluidasPorAlunoCurso(ultimaEm?: Map<string, string>): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  if (bancoEmDemonstracao) {
    for (const [k, s] of mem.progresso) out.set(k, s.size);
    return out;
  }
  const resumo = await lembrarPainel("aulasPorCurso", async () => {
    const contagem = new Map<string, number>();
    const ultima = new Map<string, string>();
    // Rápido: o banco já devolve [email, curso, aulas, última] (função criada pelo painel-rapido.sql).
    const pronto = await resumoNoBanco<[string, string, number, string | null][] | null>("painel_aulas_por_curso");
    if (pronto) {
      for (const [email, curso, n, quando] of pronto) {
        contagem.set(`${email}|${curso}`, Number(n));
        if (quando) ultima.set(`${email}|${curso}`, quando);
      }
      return { contagem, ultima };
    }
    // Sem a função: lê a tabela inteira (mais lento).
    const linhas = await lerEmPaginas<{ email: string; curso_id: string; concluida_em: string | null }>((de, ate, contar) =>
      db().from("progresso").select("email, curso_id, aula_id, concluida_em", contar ? { count: "exact" } : undefined)
        .not("aula_id", "like", "%#%").order("email").order("curso_id").order("aula_id").range(de, ate));
    for (const r of linhas) {
      const k = `${r.email}|${r.curso_id}`;
      contagem.set(k, (contagem.get(k) ?? 0) + 1);
      if (r.concluida_em && r.concluida_em > (ultima.get(k) ?? "")) ultima.set(k, r.concluida_em);
    }
    return { contagem, ultima };
  });
  if (ultimaEm) for (const [k, v] of resumo.ultima) ultimaEm.set(k, v);
  return new Map(resumo.contagem);
}

export interface LinhaProgresso {
  email: string;
  cursoId: string;
  /** id da aula, ou "id#etapa" (inicio, video, prova), ou "#teste" */
  aulaId: string;
  quando: string;
}

/** Todas as linhas de progresso (aulas e etapas), com data. Usado no progresso dos alunos (painel). */
export async function todasAsLinhasDeProgresso(): Promise<LinhaProgresso[]> {
  if (bancoEmDemonstracao) {
    const out: LinhaProgresso[] = [];
    const agora = new Date().toISOString();
    for (const [k, aulas] of mem.progresso) {
      const [email, cursoId] = k.split("|");
      for (const aulaId of aulas) out.push({ email, cursoId, aulaId, quando: agora });
    }
    for (const [k, d] of mem.etapas ?? []) {
      const [email, cursoId, aulaId] = k.split("|");
      out.push({ email, cursoId, aulaId, quando: d.toISOString() });
    }
    return out;
  }
  const guardadas = await lembrarPainel("todasAsLinhas", async () => {
    const linhas = await lerEmPaginas<{ email: string; curso_id: string; aula_id: string; concluida_em: string }>((de, ate, contar) =>
      db().from("progresso").select("email, curso_id, aula_id, concluida_em", contar ? { count: "exact" } : undefined)
        .order("email").order("curso_id").order("aula_id").range(de, ate));
    return linhas.map((r) => ({ email: r.email, cursoId: r.curso_id, aulaId: r.aula_id, quando: r.concluida_em }));
  });
  return guardadas.slice();
}

/** Progresso de um aluno em um curso: aulas concluídas (sem as etapas) e a última atividade (qualquer linha). */
export interface ProgressoDoPar {
  aulas: Set<string>;
  ultima: string;
}

/**
 * Progresso de cada "email|curso", já resumido. Usado em Lembretes e Progresso do painel (e no envio dos lembretes).
 * Rápido: o banco faz a conta (função painel_progresso_pares, 0020_painel_progresso.sql) e manda só o resumo.
 * Sem a função: lê a tabela inteira e resume aqui. Ignora o que foi marcado pelo antigo "Modo teste".
 * O resultado é guardado por 60 s e é só para leitura.
 */
export async function progressoPorAlunoCurso(): Promise<Map<string, ProgressoDoPar>> {
  const resumir = (linhas: LinhaProgresso[]) => {
    const teste = new Set(linhas.filter((l) => l.aulaId === "#teste").map((l) => `${l.email}|${l.cursoId}|${l.quando}`));
    const out = new Map<string, ProgressoDoPar>();
    for (const l of linhas) {
      if (l.aulaId === "#teste" || teste.has(`${l.email}|${l.cursoId}|${l.quando}`)) continue;
      const k = `${l.email.trim().toLowerCase()}|${l.cursoId}`;
      let p = out.get(k);
      if (!p) out.set(k, (p = { aulas: new Set(), ultima: "" }));
      if (!l.aulaId.includes("#")) p.aulas.add(l.aulaId);
      if (l.quando && l.quando > p.ultima) p.ultima = l.quando;
    }
    return out;
  };
  if (bancoEmDemonstracao) return resumir(await todasAsLinhasDeProgresso());
  return lembrarPainel("progressoPares", async () => {
    const pronto = await resumoNoBanco<[string, string, string | null, string[] | null][] | null>("painel_progresso_pares");
    if (!pronto) return resumir(await todasAsLinhasDeProgresso());
    const out = new Map<string, ProgressoDoPar>();
    for (const [email, curso, ultima, aulas] of pronto) {
      const k = `${String(email).trim().toLowerCase()}|${curso}`;
      const atual = out.get(k);
      if (atual) {
        // Mesmo e-mail escrito com maiúsculas diferentes: junta.
        for (const a of aulas ?? []) atual.aulas.add(String(a));
        if (ultima && ultima > atual.ultima) atual.ultima = ultima;
      } else {
        out.set(k, { aulas: new Set((aulas ?? []).map(String)), ultima: ultima ?? "" });
      }
    }
    return out;
  });
}
