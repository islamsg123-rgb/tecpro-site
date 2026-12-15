import "server-only";
import { bancoEmDemonstracao, db, EMAIL_DEMO, lerEmPaginas } from "./dados";
import { getCursos } from "./cursos";
import { obterConfigLembretes } from "./lembretes";
import { dataCurta, dataLimite, PRAZO_DIAS } from "./prazo-acesso";
import { celularWhatsapp, enviarModelo, ErroWhatsapp, whatsappConfigurado } from "./whatsapp-api";

/**
 * WhatsApp automático para quem concluiu um curso grátis e não emitiu o certificado (pedido do dono em 2026-12-15).
 * Usa os modelos aprovados pela Meta (textos em MODELOS_WHATSAPP, cadastrados no WhatsApp Manager com o mesmo nome).
 *  - 1ª mensagem: X horas depois de concluir (padrão 2).
 *  - 2ª: X dias depois (padrão 3).
 *  - 3ª: X dias depois (padrão 25), com a data em que o curso sai da conta. Só com o prazo de 30 dias ligado.
 * O ponto de partida é o mesmo dos e-mails do certificado (linha "comprar" de lembretes_certificado).
 * Roda de hora em hora, das 8h às 20h (horário de Brasília), pelo cron /api/cron/whatsapp, e pelo botão "Rodar agora".
 * Pagou ou emitiu: não recebe mais nada. Cada mensagem sai no máximo 1 vez por aluno e curso, e no máximo
 * 1 mensagem por pessoa e curso em cada rodada. Respeita quem respondeu SAIR e quem saiu da lista de e-mails.
 * COMEÇA DESLIGADO: só liga em Comunicação > WhatsApp do certificado.
 * Tabela: supabase/migrations/0021_whatsapp_certificado.sql.
 */

const HORA = 3_600_000;
const DIA = 24 * HORA;
const norm = (e: string) => e.trim().toLowerCase();

/** Modelos para cadastrar na Meta. O nome e a ordem das variáveis precisam ser exatamente estes. */
export const MODELOS_WHATSAPP = [
  {
    etapa: 1,
    nome: "tecpro_certificado_parabens",
    titulo: "Parabéns pela conclusão",
    texto:
      "Olá, {{1}}! Parabéns por concluir o curso *{{2}}* na Tecpro Multi Ensino. 🎓\n\n" +
      "Você foi até a última aula. Agora você já pode emitir o seu certificado de {{3}} horas, com código de validação online, direto na sua área do aluno.\n\n" +
      "Toque no botão abaixo para ver o seu certificado.",
    exemplos: ["Maria", "Excel Básico", "40"],
  },
  {
    etapa: 2,
    nome: "tecpro_certificado_lembrete",
    titulo: "Lembrete do certificado",
    texto:
      "Oi, {{1}}! Passando para lembrar que o certificado do curso *{{2}}* ainda não foi emitido.\n\n" +
      "Ele comprova as horas que você estudou e pode ir para o currículo e o LinkedIn. Qualquer empresa pode conferir o certificado pelo código de validação no nosso site.\n\n" +
      "Para emitir, é só tocar no botão abaixo.",
    exemplos: ["Maria", "Excel Básico"],
  },
  {
    etapa: 3,
    nome: "tecpro_certificado_prazo",
    titulo: "Aviso do prazo",
    texto:
      "Olá, {{1}}. Um aviso importante sobre o curso *{{2}}*: o acesso ao curso e ao seu progresso fica disponível até {{3}}, como está nos nossos Termos de uso.\n\n" +
      "Se você quiser o certificado, é só emitir antes dessa data pela área do aluno. Depois de emitido, o curso fica na sua conta para sempre.\n\n" +
      "Toque no botão abaixo para emitir.",
    exemplos: ["Maria", "Excel Básico", "31/12/2026"],
  },
] as const;
export const RODAPE_WHATSAPP = "Responda SAIR para não receber mais avisos.";
export const BOTAO_WHATSAPP = { texto: "Emitir meu certificado", url: "https://www.tecpromultiensino.com.br/continuar/{{1}}", exemplo: "excel-basico?para=certificado" };

/** Final do link do botão: leva à página de emitir o certificado e marca a origem (WhatsApp, qual mensagem). */
const finalDoLink = (slug: string, etapa: number) =>
  `${encodeURIComponent(slug)}?para=certificado&utm_source=whatsapp&utm_medium=automatico&utm_campaign=certificado-wa-${etapa}`;

export interface ConfigWhatsapp {
  ligado: boolean;
  /** Teto por dia (a Meta limita números novos: começa em 250 pessoas por dia e sobe sozinho). */
  maxPorDia: number;
  /** [1ª em horas, 2ª em dias, 3ª em dias] */
  etapas: { ligado: boolean; depois: number }[];
}
export const CONFIG_WHATSAPP_PADRAO: ConfigWhatsapp = {
  ligado: false,
  maxPorDia: 250,
  etapas: [{ ligado: true, depois: 2 }, { ligado: true, depois: 3 }, { ligado: true, depois: 25 }],
};

const CHAVE_CFG = "whatsapp_certificado";
const CHAVE_RODADA = "whatsapp_ultima_rodada";
const CHAVE_SAIR = "whatsapp_sair";

const gMem = globalThis as unknown as { __waDemo?: { cfg: ConfigWhatsapp; rodada: RodadaWhatsapp | null; sair: string[]; lista: RegistroWhatsapp[]; seq: number } };
const mem = () => (gMem.__waDemo ??= { cfg: CONFIG_WHATSAPP_PADRAO, rodada: null, sair: [], lista: [], seq: 1 });

async function lerChave<T>(chave: string): Promise<T | null> {
  const { data } = await db().from("configuracoes_loja").select("valor").eq("chave", chave).maybeSingle();
  return (data?.valor as T) ?? null;
}
async function gravarChave(chave: string, valor: unknown) {
  const { error } = await db().from("configuracoes_loja").upsert({ chave, valor, atualizado_em: new Date().toISOString() }, { onConflict: "chave" });
  if (error) throw new Error(error.message);
}

export async function obterConfigWhatsapp(): Promise<ConfigWhatsapp> {
  const c = bancoEmDemonstracao ? mem().cfg : await lerChave<Partial<ConfigWhatsapp>>(CHAVE_CFG).catch(() => null);
  const p = CONFIG_WHATSAPP_PADRAO;
  return {
    ligado: c?.ligado ?? p.ligado,
    maxPorDia: c?.maxPorDia ?? p.maxPorDia,
    etapas: p.etapas.map((e, i) => ({ ...e, ...(c?.etapas?.[i] ?? {}) })),
  };
}
export async function salvarConfigWhatsapp(c: ConfigWhatsapp) {
  if (bancoEmDemonstracao) mem().cfg = c;
  else await gravarChave(CHAVE_CFG, c);
}

/* ---------- Quem respondeu SAIR ---------- */

export async function listaSairWhatsapp(): Promise<Set<string>> {
  if (bancoEmDemonstracao) return new Set(mem().sair);
  return new Set((await lerChave<string[]>(CHAVE_SAIR).catch(() => null)) ?? []);
}
export async function marcarSairWhatsapp(celular: string, sair: boolean) {
  const s = await listaSairWhatsapp();
  if (sair) s.add(celular);
  else s.delete(celular);
  if (bancoEmDemonstracao) mem().sair = [...s];
  else await gravarChave(CHAVE_SAIR, [...s]);
}

/* ---------- Histórico (tabela whatsapp_certificado) ---------- */

export type StatusWhatsapp = "reservado" | "enviado" | "entregue" | "lido" | "erro" | "pulado";
export interface RegistroWhatsapp {
  id: number;
  etapa: number;
  email: string;
  nome: string | null;
  cursoId: string;
  cursoNome: string | null;
  telefone: string | null;
  wamid: string | null;
  status: StatusWhatsapp;
  detalhe: string | null;
  criadoEm: string;
}
const daLinha = (r: Record<string, unknown>): RegistroWhatsapp => ({
  id: Number(r.id), etapa: Number(r.etapa), email: String(r.email), nome: (r.nome as string) ?? null, cursoId: String(r.curso_id),
  cursoNome: (r.curso_nome as string) ?? null, telefone: (r.telefone as string) ?? null, wamid: (r.wamid as string) ?? null,
  status: r.status as StatusWhatsapp, detalhe: (r.detalhe as string) ?? null, criadoEm: String(r.criado_em),
});

export async function listarWhatsapp(limite = 200): Promise<{ lista: RegistroWhatsapp[]; tabelaFaltando: boolean }> {
  if (bancoEmDemonstracao) return { lista: [...mem().lista].reverse().slice(0, limite), tabelaFaltando: false };
  const { data, error } = await db().from("whatsapp_certificado").select("*").neq("status", "pulado").order("id", { ascending: false }).limit(limite);
  if (error) return { lista: [], tabelaFaltando: true };
  return { lista: (data ?? []).map(daLinha), tabelaFaltando: false };
}

/** Reserva (etapa, aluno, curso). null = já existe ou a tabela não existe. */
async function reservar(r: Omit<RegistroWhatsapp, "id" | "wamid" | "criadoEm">): Promise<number | null> {
  if (bancoEmDemonstracao) {
    if (mem().lista.some((x) => x.etapa === r.etapa && x.email === r.email && x.cursoId === r.cursoId)) return null;
    const id = mem().seq++;
    mem().lista.push({ ...r, id, wamid: null, criadoEm: new Date().toISOString() });
    return id;
  }
  const { data, error } = await db().from("whatsapp_certificado").insert({
    etapa: r.etapa, email: r.email, nome: r.nome, curso_id: r.cursoId, curso_nome: r.cursoNome, telefone: r.telefone, status: r.status, detalhe: r.detalhe,
  }).select("id").maybeSingle();
  if (error) {
    if (error.code !== "23505") console.error("[whatsapp] reservar:", error.message);
    return null;
  }
  return data ? Number(data.id) : null;
}

async function atualizar(id: number, campos: { status: StatusWhatsapp; wamid?: string; detalhe?: string | null }) {
  if (bancoEmDemonstracao) {
    const r = mem().lista.find((x) => x.id === id);
    if (r) Object.assign(r, campos);
    return;
  }
  await db().from("whatsapp_certificado").update({ ...campos, atualizado_em: new Date().toISOString() }).eq("id", id);
}

/** Aviso da Meta (webhook): entregue, lido ou falhou. Só avança (lido não volta para entregue). */
export async function atualizarStatusWhatsapp(wamid: string, status: "sent" | "delivered" | "read" | "failed", erro?: string) {
  const novo: StatusWhatsapp | null = status === "delivered" ? "entregue" : status === "read" ? "lido" : status === "failed" ? "erro" : null;
  if (!novo || bancoEmDemonstracao) return;
  const antes: StatusWhatsapp[] = novo === "lido" ? ["enviado", "entregue"] : novo === "entregue" ? ["enviado"] : ["enviado", "entregue"];
  await db().from("whatsapp_certificado").update({ status: novo, detalhe: erro ?? null, atualizado_em: new Date().toISOString() })
    .eq("wamid", wamid).in("status", antes);
}

/* ---------- Rodada ---------- */

export interface RodadaWhatsapp {
  quando: string;
  origem: "automatico" | "painel";
  enviados: number;
  erros: number;
  semCelular: number;
  /** Bateu o teto do dia: ficam para amanhã. */
  ficaramParaAmanha: number;
  aviso: string | null;
}

export async function ultimaRodadaWhatsapp(): Promise<RodadaWhatsapp | null> {
  if (bancoEmDemonstracao) return mem().rodada;
  return lerChave<RodadaWhatsapp>(CHAVE_RODADA).catch(() => null);
}

/** Hora em Brasília (0-23) e o início do dia de hoje em Brasília. */
function agoraBrasilia(agora: number) {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" })
    .formatToParts(new Date(agora));
  const v = (t: string) => p.find((x) => x.type === t)?.value ?? "00";
  return { hora: Number(v("hour")), inicioDoDia: new Date(`${v("year")}-${v("month")}-${v("day")}T00:00:00-03:00`).toISOString() };
}

/** Lê em blocos de 200 e-mails (o Supabase não aceita listas enormes num só pedido). */
async function porEmails<T>(emails: string[], ler: (bloco: string[]) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const out: T[] = [];
  for (let i = 0; i < emails.length; i += 200) {
    const { data, error } = await ler(emails.slice(i, i + 200));
    if (error) throw error;
    out.push(...(data ?? []));
  }
  return out;
}

export async function rodadaWhatsapp(origem: RodadaWhatsapp["origem"]): Promise<RodadaWhatsapp> {
  const agora = Date.now();
  const r: RodadaWhatsapp = { quando: new Date(agora).toISOString(), origem, enviados: 0, erros: 0, semCelular: 0, ficaramParaAmanha: 0, aviso: null };
  const guardar = async () => {
    if (bancoEmDemonstracao) mem().rodada = r;
    else await gravarChave(CHAVE_RODADA, r).catch((e) => console.error("[whatsapp] guardar rodada", e));
    return r;
  };
  try {
    const cfg = await obterConfigWhatsapp();
    if (!cfg.ligado) return r; // desligado: nem grava (é o caso de quase todas as horas antes de ligar)
    if (!whatsappConfigurado) return (r.aviso = "Falta colocar WHATSAPP_TOKEN e WHATSAPP_PHONE_ID na Vercel."), guardar();
    const { hora, inicioDoDia } = agoraBrasilia(agora);
    if (hora < 8 || hora >= 20) return (r.aviso = "Fora do horário (só manda das 8h às 20h)."), guardar();
    const prazo = (await obterConfigLembretes()).certificado.prazo;
    const etapas = cfg.etapas
      .map((e, i) => ({ ...e, n: i + 1, ms: i === 0 ? e.depois * HORA : e.depois * DIA }))
      .filter((e) => e.ligado && e.depois > 0 && (e.n < 3 || prazo.ligado));
    if (!etapas.length) return guardar();

    // 1) Conclusões sem certificado (as mesmas linhas que contam os e-mails) e o que já saiu por WhatsApp.
    // 62 dias cobre quem concluiu antes do início do prazo (conta a partir do início) e a 3ª mensagem.
    const desde = new Date(agora - 2 * (PRAZO_DIAS + 1) * DIA).toISOString();
    type Base = { email: string; curso_id: string; criado_em: string; nome: string | null };
    let bases: Base[], ja: { etapa: number; email: string; curso_id: string; status: string; criado_em: string }[];
    if (bancoEmDemonstracao) {
      bases = [];
      ja = mem().lista.map((x) => ({ etapa: x.etapa, email: x.email, curso_id: x.cursoId, status: x.status, criado_em: x.criadoEm }));
    } else {
      try {
        ja = await lerEmPaginas((de, ate, contar) => db().from("whatsapp_certificado")
          .select("etapa, email, curso_id, status, criado_em", contar ? { count: "exact" } : undefined).gte("criado_em", desde).order("id").range(de, ate));
      } catch {
        return (r.aviso = "Falta rodar o SQL whatsapp-certificado.sql no Supabase."), guardar();
      }
      bases = await lerEmPaginas<Base>((de, ate, contar) => db().from("lembretes_certificado")
        .select("email, curso_id, criado_em, nome", contar ? { count: "exact" } : undefined).eq("tipo", "comprar").gte("criado_em", desde).order("id").range(de, ate));
    }
    const chegou = new Map<string, number>();
    for (const x of ja) {
      const k = `${x.email}|${x.curso_id}`;
      chegou.set(k, Math.max(chegou.get(k) ?? 0, x.etapa));
    }
    const hojeJaForam = ja.filter((x) => x.criado_em >= inicioDoDia && x.status !== "pulado").length;
    const cursos = await getCursos();

    // 2) Qual mensagem cada um deve receber agora (no máximo 1; nunca volta para uma anterior; atrasada demais é pulada).
    const tarefas: { b: Base; etapa: number; venceEm: Date }[] = [];
    for (const b of bases) {
      const email = norm(b.email);
      if (email === EMAIL_DEMO || !cursos.some((c) => c.id === b.curso_id)) continue;
      const saiDaConta = dataLimite(b.criado_em, prazo.inicio ?? new Date(agora).toISOString());
      const ponto = prazo.ligado ? saiDaConta.getTime() - PRAZO_DIAS * DIA : new Date(b.criado_em).getTime();
      let escolhida: number | null = null;
      for (const e of etapas) {
        const vence = (e.n === 1 ? new Date(b.criado_em).getTime() : ponto) + e.ms;
        if (vence > agora) break;
        if (e.n <= (chegou.get(`${email}|${b.curso_id}`) ?? 0)) continue;
        if (agora - vence > (e.n === 1 ? 2 : 1) * DIA) continue; // atrasada demais: não manda (ex.: quando liga pela 1ª vez)
        if (prazo.ligado && saiDaConta.getTime() <= agora + DIA) continue;
        escolhida = e.n;
      }
      if (escolhida) tarefas.push({ b: { ...b, email }, etapa: escolhida, venceEm: saiDaConta });
    }
    if (!tarefas.length) return guardar();

    // 3) Só para essas pessoas: quem já pagou/emitiu, quem saiu das listas e o celular.
    const emails = [...new Set(tarefas.map((t) => t.b.email))];
    const [emitidos, pagos, descad, alunos, sair] = await Promise.all([
      porEmails<{ email: string; curso_id: string }>(emails, (bl) => db().from("certificados").select("email, curso_id").in("email", bl)),
      porEmails<{ email: string; curso_id: string }>(emails, (bl) => db().from("certificados_pagos").select("email, curso_id").in("email", bl)),
      porEmails<{ email: string }>(emails, (bl) => db().from("lembretes_descadastro").select("email").in("email", bl)).catch(() => []),
      porEmails<{ email: string; telefone: string | null; nome: string | null }>(emails, (bl) => db().from("alunos").select("email, telefone, nome").in("email", bl)),
      listaSairWhatsapp(),
    ]);
    const feito = new Set([...emitidos, ...pagos].map((x) => `${norm(x.email)}|${x.curso_id}`));
    const saiuEmail = new Set(descad.map((x) => norm(x.email)));
    const ficha = new Map(alunos.map((a) => [norm(a.email), a]));

    tarefas.sort((a, b) => a.etapa - b.etapa);
    let restante = Math.max(0, cfg.maxPorDia - hojeJaForam);
    for (const t of tarefas) {
      if (feito.has(`${t.b.email}|${t.b.curso_id}`) || saiuEmail.has(t.b.email)) continue;
      const curso = cursos.find((c) => c.id === t.b.curso_id)!;
      const a = ficha.get(t.b.email);
      const nomeCompleto = a?.nome ?? t.b.nome ?? "";
      const cel = celularWhatsapp(a?.telefone);
      const base = { etapa: t.etapa, email: t.b.email, nome: nomeCompleto || null, cursoId: curso.id, cursoNome: curso.nome, telefone: cel };
      if (!cel || sair.has(cel)) {
        // Marca para não tentar de novo a cada hora (não aparece na lista nem conta no teto).
        await reservar({ ...base, status: "pulado", detalhe: cel ? "Respondeu SAIR." : "Sem celular válido na ficha." });
        if (!cel) r.semCelular++;
        continue;
      }
      if (restante <= 0) {
        r.ficaramParaAmanha++;
        continue;
      }
      const id = await reservar({ ...base, status: "reservado", detalhe: null });
      if (id === null) continue;
      restante--;
      const primeiro = nomeCompleto.includes("@") ? "" : (nomeCompleto.trim().split(/\s+/)[0] ?? "");
      const nome = primeiro ? primeiro.charAt(0).toUpperCase() + primeiro.slice(1).toLowerCase() : "aluno(a)";
      const modelo = MODELOS_WHATSAPP[t.etapa - 1];
      const corpo = t.etapa === 1 ? [nome, curso.nome, String(curso.cargaHoraria)] : t.etapa === 2 ? [nome, curso.nome] : [nome, curso.nome, dataCurta(t.venceEm)];
      try {
        const wamid = await enviarModelo({ para: cel, modelo: modelo.nome, corpo, botao: finalDoLink(curso.slug, t.etapa) });
        await atualizar(id, { status: "enviado", wamid });
        r.enviados++;
      } catch (err) {
        const msg = (err instanceof Error ? err.message : String(err)).slice(0, 500);
        await atualizar(id, { status: "erro", detalhe: msg });
        r.erros++;
        if (err instanceof ErroWhatsapp && err.travaTudo) {
          r.aviso = `A Meta recusou o envio e a rodada parou: ${msg}`;
          break;
        }
      }
      await new Promise((ok) => setTimeout(ok, 120));
    }
  } catch (err) {
    console.error("[whatsapp] rodada:", err);
    r.aviso = (err instanceof Error ? err.message : String(err)).slice(0, 300);
  }
  return guardar();
}

/** Mensagens de exemplo para o celular de quem está no painel (as 3, com dados de exemplo). */
export async function testeWhatsapp(celular: string, nome: string): Promise<void> {
  const cursos = await getCursos();
  const c = cursos[0];
  const primeiro = nome.trim().split(/\s+/)[0] || "Maria";
  for (const m of MODELOS_WHATSAPP) {
    const corpo = m.etapa === 1 ? [primeiro, c?.nome ?? "Excel Básico", String(c?.cargaHoraria ?? 40)]
      : m.etapa === 2 ? [primeiro, c?.nome ?? "Excel Básico"]
      : [primeiro, c?.nome ?? "Excel Básico", dataCurta(new Date(Date.now() + 5 * DIA))];
    await enviarModelo({ para: celular, modelo: m.nome, corpo, botao: finalDoLink(c?.slug ?? "", m.etapa) });
  }
}

/** Aluno pelo celular (para a mensagem que ele respondeu cair no Suporte com nome e e-mail). */
export async function alunoPeloCelular(celular: string): Promise<{ email: string; nome: string | null } | null> {
  if (bancoEmDemonstracao) return null;
  const local = celular.replace(/^55/, "");
  const { data } = await db().from("whatsapp_certificado").select("email, nome").eq("telefone", celular).order("id", { ascending: false }).limit(1).maybeSingle();
  if (data) return { email: String(data.email), nome: (data.nome as string) ?? null };
  const a = await db().from("alunos").select("email, nome").in("telefone", [local, celular]).limit(1).maybeSingle();
  return a.data ? { email: String(a.data.email), nome: (a.data.nome as string) ?? null } : null;
}
