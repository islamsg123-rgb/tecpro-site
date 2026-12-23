import "server-only";
import {
  bancoEmDemonstracao, certificadoDoAluno, certificadoFoiPago, db, EMAIL_DEMO, lerEmPaginas, obterAluno, obterConfigLoja, registrarEventoMatricula, type Certificado,
} from "./dados";
import { getCursos } from "./cursos";
import { listarDepoimentos } from "./dados/painel";
import {
  cancelarEmailAgendado, emailCertificadoEmitido, emailConfigurado, emailSequenciaCertificado, enviarEmail,
  TEMAS_SEQUENCIA_CERTIFICADO, type DadosSequenciaCertificado,
} from "./email";
import { dataLimite, PRAZO_DIAS } from "./prazo-acesso";
import { linkPdfCertificado, linkValidarCertificado, nomeArquivoCertificado, pdfDoCertificado } from "./certificado-arquivo";
import { descadastrados, DIAS_EMAILS_CERTIFICADO, EMAIL_DO_DESCONTO, linkDescadastro, obterConfigLembretes, type ConfigCertificado } from "./lembretes";
import { titulosLocais } from "./conteudo-escola";
import { linkEmitirCertificado } from "./whatsapp-certificado";
import { comDatasDoCertificado } from "./datas-certificado";

/**
 * E-mails do certificado (sequência de 8, pedido do dono em 2026-12-03; textos em email.ts, emailSequenciaCertificado):
 *  - 1º "comprar": concluiu um curso de certificado pago, viu a tela do certificado e não comprou.
 *     Sai X horas depois (padrão 1). A data desta linha também marca a conclusão, para contar os outros.
 *  - 2º a 8º: X dias depois (padrão 1, 3, 7, 14, 20, 25 e 28), só se a pessoa ainda não comprou/emitiu.
 *     A rodada do certificado (9h, 12h, 15h e 18h, e o botão Rodar agora) agenda no Resend os que vencem nas próximas 24h.
 *     Comprou antes: os que faltam são cancelados. O 7º e o 8º só saem com o prazo de 30 dias ligado.
 *     Os nomes no banco vêm da sequência antiga de 4 (comprar2 = 1 dia, comprar3 = 7 dias, comprar4 = 25 dias),
 *     assim quem já recebeu um deles não recebe de novo. Os novos são comprar5 (3 dias), comprar6 (14),
 *     comprar7 (20) e comprar8 (28).
 *  - Todos levam o quadrinho com a data exata em que o curso sai da conta (prazo-certificado.ts).
 *  - "entrega": certificado emitido, vai em PDF anexo (na hora).
 * O atraso usa o agendamento do próprio Resend (o e-mail fica guardado lá e sai no horário),
 * então não depende do envio diário das 10h. Cada tipo sai no máximo 1 vez por aluno e curso.
 * Tabela: supabase/migrations/0012_lembretes_certificado.sql.
 */

/** Os 8 e-mails para quem concluiu e não comprou, na ordem do envio. */
export const SEQUENCIA_CERTIFICADO = ["comprar", "comprar2", "comprar5", "comprar3", "comprar6", "comprar7", "comprar4", "comprar8"] as const;
export type TipoSequencia = (typeof SEQUENCIA_CERTIFICADO)[number];
export type TipoEmailCertificado = TipoSequencia | "entrega";
/** Número do e-mail na sequência (1 a 8). */
export const numeroDoEmail = (t: TipoSequencia) => SEQUENCIA_CERTIFICADO.indexOf(t) + 1;
export const NOME_EMAIL_CERTIFICADO = {
  ...Object.fromEntries(SEQUENCIA_CERTIFICADO.map((t, i) => [t, `${i + 1}º ${TEMAS_SEQUENCIA_CERTIFICADO[i]}`])),
  entrega: "Certificado em PDF",
} as Record<TipoEmailCertificado, string>;
/** E-mails que entraram com a sequência de 8 (precisam do SQL emails-certificado-8.sql). */
const NOVOS = new Set<TipoSequencia>(["comprar5", "comprar6", "comprar7", "comprar8"]);
/** Nomes no histórico (cert_duvidas/cert_pacotes são nomes antigos do 5º e 6º, hoje o desconto). */
const TIPO_HISTORICO = {
  comprar: "cert_parabens", comprar2: "cert_convite", comprar5: "cert_previa", comprar3: "cert_ultimo",
  comprar6: "cert_duvidas", comprar7: "cert_pacotes", comprar4: "cert_prazo", comprar8: "cert_ultimo_aviso",
} as const;
/** Linha "comprar" de quem desligou o 1º e-mail: só marca a data da conclusão. */
const SO_MARCA = "1º e-mail desligado no painel: esta linha só marca a conclusão (conta os outros e-mails e o prazo de 30 dias).";

export interface RegistroEmailCertificado {
  id: number;
  tipo: TipoEmailCertificado;
  email: string;
  nome: string | null;
  cursoId: string;
  cursoNome: string | null;
  resendId: string | null;
  agendadoPara: string | null;
  status: "reservado" | "agendado" | "cancelado" | "enviado" | "erro";
  detalhe: string | null;
  criadoEm: string;
}

const norm = (e: string) => e.trim().toLowerCase();
const HORA = 3_600_000;
const DIA = 24 * HORA;

const gMem = globalThis as unknown as { __emailsCertDemo?: { lista: RegistroEmailCertificado[]; seq: number } };
const mem = () => (gMem.__emailsCertDemo ??= { lista: [], seq: 1 });

const daLinha = (r: Record<string, unknown>): RegistroEmailCertificado => ({
  id: Number(r.id), tipo: r.tipo as TipoEmailCertificado, email: String(r.email), nome: (r.nome as string) ?? null,
  cursoId: String(r.curso_id), cursoNome: (r.curso_nome as string) ?? null, resendId: (r.resend_id as string) ?? null,
  agendadoPara: (r.agendado_para as string) ?? null, status: r.status as RegistroEmailCertificado["status"],
  detalhe: (r.detalhe as string) ?? null, criadoEm: String(r.criado_em),
});

/** Agendado cujo horário já passou = já saiu. */
export const situacaoReal = (r: RegistroEmailCertificado): RegistroEmailCertificado["status"] =>
  r.status === "agendado" && r.agendadoPara && new Date(r.agendadoPara).getTime() <= Date.now() ? "enviado" : r.status;

/** Últimos e-mails do certificado (painel). `tabelaFaltando` = o SQL ainda não foi rodado. */
export async function listarEmailsCertificado(limite = 200): Promise<{ lista: RegistroEmailCertificado[]; tabelaFaltando: boolean }> {
  if (bancoEmDemonstracao) return { lista: [...mem().lista].sort((a, b) => b.criadoEm.localeCompare(a.criadoEm)).slice(0, limite), tabelaFaltando: false };
  const { data, error } = await db().from("lembretes_certificado").select("*").order("criado_em", { ascending: false }).limit(limite);
  if (error) return { lista: [], tabelaFaltando: true };
  return { lista: (data ?? []).map(daLinha), tabelaFaltando: false };
}

/** Reserva a linha (tipo, aluno, curso). false = já existe (já foi tratado) ou a tabela não existe. */
async function reservar(
  tipo: TipoEmailCertificado, email: string, cursoId: string, cursoNome: string, nome: string | null, faltaSql?: () => void,
): Promise<number | null> {
  if (bancoEmDemonstracao) {
    if (mem().lista.some((r) => r.tipo === tipo && r.email === email && r.cursoId === cursoId)) return null;
    const r: RegistroEmailCertificado = {
      id: mem().seq++, tipo, email, nome, cursoId, cursoNome, resendId: null, agendadoPara: null, status: "reservado", detalhe: null, criadoEm: new Date().toISOString(),
    };
    mem().lista.push(r);
    return r.id;
  }
  const { data, error } = await db().from("lembretes_certificado")
    .insert({ tipo, email, curso_id: cursoId, curso_nome: cursoNome, nome, status: "reservado" }).select("id").maybeSingle();
  if (error) {
    if (error.code === "23514") faltaSql?.();
    if (error.code !== "23505") console.error("[email certificado] reservar:", error.message);
    return null;
  }
  return data ? Number(data.id) : null;
}

async function atualizar(id: number, campos: Partial<{ status: string; resend_id: string | null; agendado_para: string | null; detalhe: string | null }>) {
  if (bancoEmDemonstracao) {
    const r = mem().lista.find((x) => x.id === id);
    if (r) Object.assign(r, {
      ...(campos.status ? { status: campos.status } : {}),
      ...("resend_id" in campos ? { resendId: campos.resend_id } : {}),
      ...("agendado_para" in campos ? { agendadoPara: campos.agendado_para } : {}),
      ...("detalhe" in campos ? { detalhe: campos.detalhe } : {}),
    });
    return;
  }
  const { error } = await db().from("lembretes_certificado").update({ ...campos, atualizado_em: new Date().toISOString() }).eq("id", id);
  if (error) console.error("[email certificado] atualizar:", error.message);
}

async function descadastrado(email: string): Promise<boolean> {
  if (bancoEmDemonstracao) return false;
  const { data } = await db().from("lembretes_descadastro").select("email").eq("email", email).maybeSingle();
  return Boolean(data);
}

/** Preços (e-mails 2 a 8), desconto (5º ao 8º) e depoimentos REAIS ativos (e-mail 4), lidos uma vez por rodada. */
export type ExtrasSequencia = Pick<DadosSequenciaCertificado, "precos" | "depoimentos" | "oferta">;
export async function extrasDaLoja(): Promise<ExtrasSequencia> {
  const [loja, cfg] = await Promise.all([obterConfigLoja(), obterConfigLembretes()]);
  const deps = loja.mostrarDepoimentos ? await listarDepoimentos(true).catch(() => ({ lista: [] })) : { lista: [] };
  return {
    precos: { individual: loja.precoCertIndividual, essencial: loja.precoCertEssencial, profissional: loja.precoCertProfissional },
    depoimentos: deps.lista.map((x) => ({ nome: x.nome, detalhe: x.detalhe, texto: x.texto })),
    oferta: precoComDesconto(cfg.certificado, loja.precoCertIndividual),
  };
}

/** Preço com desconto do Certificado Individual, se o desconto está ligado e é menor que o preço normal. */
function precoComDesconto(cfg: ConfigCertificado, individual: number): { precoCentavos: number } | null {
  const d = cfg.desconto;
  return d.ligado && cfg.prazo.ligado && d.precoCentavos >= 500 && d.precoCentavos < individual ? { precoCentavos: d.precoCentavos } : null;
}

/** E-mails que levam o desconto (do 5º ao 8º). */
const TIPOS_COM_DESCONTO = SEQUENCIA_CERTIFICADO.filter((t) => numeroDoEmail(t) >= EMAIL_DO_DESCONTO);

/**
 * Desconto do Certificado Individual para este aluno e curso (null = sem desconto). Vale para quem já recebeu
 * um e-mail com o desconto (do 5º ao 8º) desta conclusão, até o dia em que o curso sai da conta.
 * O preço vem sempre daqui (servidor): a tela do certificado e o pagamento usam a mesma conta.
 */
export async function descontoDoCertificado(email: string, cursoId: string): Promise<{ precoCentavos: number; ate: Date } | null> {
  try {
    if (bancoEmDemonstracao) return null;
    const [cfg, loja] = await Promise.all([obterConfigLembretes(), obterConfigLoja()]);
    const preco = precoComDesconto(cfg.certificado, loja.precoCertIndividual);
    if (!preco) return null;
    const e = norm(email);
    const { data, error } = await db().from("lembretes_certificado").select("*")
      .eq("email", e).eq("curso_id", cursoId).in("tipo", ["comprar", ...TIPOS_COM_DESCONTO]);
    if (error || !data?.length) return null;
    const linhas = data.map(daLinha);
    const recebeu = linhas.some((x) => x.tipo !== "comprar" && situacaoReal(x) === "enviado");
    const base = linhas.find((x) => x.tipo === "comprar");
    if (!recebeu || !base) return null;
    const ate = dataLimite(base.criadoEm, cfg.certificado.prazo.inicio);
    return ate.getTime() > Date.now() ? { precoCentavos: preco.precoCentavos, ate } : null;
  } catch (err) {
    console.error("[desconto certificado]", err instanceof Error ? err.message : err);
    return null;
  }
}

/** Monta um dos e-mails da sequência (com o link de sair da lista). `venceEm` null = prazo de 30 dias desligado. */
function montarSequencia(
  tipo: TipoSequencia,
  d: { nome: string; curso: string; horas: number; slug: string; email: string; venceEm: string | null; enviaEm: string; extras: ExtrasSequencia; aulas?: number },
) {
  const linkSair = linkDescadastro(d.email);
  return {
    ...emailSequenciaCertificado(numeroDoEmail(tipo), {
      nome: d.nome, curso: d.curso, horas: d.horas, link: linkEmitirCertificado(d.slug), linkSair,
      venceEm: d.venceEm, enviaEm: d.enviaEm, ...d.extras, aulas: d.aulas,
      // Sem a data do prazo, o e-mail não teria até quando o desconto vale: fica sem desconto.
      oferta: d.venceEm ? d.extras.oferta : null,
    }),
    cabecalhos: { "List-Unsubscribe": `<${linkSair}>` },
  };
}

/** Guarda o e-mail no Resend para sair no horário `quando` e registra. Nunca lança erro. */
async function agendarNoResend(
  id: number, tipo: TipoSequencia, email: string, curso: { id: string; nome: string; cargaHoraria: number; slug: string }, nome: string, quando: string,
  venceEm: string | null, extras: ExtrasSequencia,
) {
  try {
    const e = montarSequencia(tipo, {
      nome, curso: curso.nome, horas: curso.cargaHoraria, slug: curso.slug, email, venceEm, enviaEm: quando, extras, aulas: titulosLocais(curso.id).length,
    });
    const resendId = await enviarEmail({
      para: email, ...e, agendarPara: quando, tipo: TIPO_HISTORICO[tipo], curso: curso.nome, campanha: `certificado-${numeroDoEmail(tipo)}`,
    });
    await atualizar(id, { status: "agendado", resend_id: resendId, agendado_para: quando });
    return true;
  } catch (err) {
    await atualizar(id, { status: "erro", detalhe: (err instanceof Error ? err.message : String(err)).slice(0, 500) });
    return false;
  }
}

/** Aluno viu a tela do certificado (curso concluído, certificado pago e não comprado). */
export async function lembrarDeComprar(emailAluno: string, cursoId: string) {
  try {
    const cfg = (await obterConfigLembretes()).certificado;
    const algumEmail = (cfg.ligado || cfg.emails.some((e) => e.ligado)) && emailConfigurado;
    // A linha "comprar" também marca a data da conclusão para o prazo de 30 dias: grava mesmo sem e-mails.
    if (!algumEmail && !cfg.prazo.ligado) return;
    const email = norm(emailAluno);
    if (email === EMAIL_DEMO && !bancoEmDemonstracao) return;
    const [cursos, aluno, saiu] = await Promise.all([getCursos(), obterAluno(email), descadastrado(email)]);
    if (saiu && !cfg.prazo.ligado) return;
    const curso = cursos.find((c) => c.id === cursoId);
    if (!curso) return;
    const id = await reservar("comprar", email, cursoId, curso.nome, aluno?.nome ?? null);
    if (id === null) return;
    if (!cfg.ligado || !emailConfigurado || saiu) {
      await atualizar(id, { status: "cancelado", detalhe: saiu ? "A pessoa saiu da lista de e-mails: esta linha só marca a conclusão." : SO_MARCA });
      return;
    }
    const quando = new Date(Date.now() + Math.max(cfg.horas, 0.1) * HORA).toISOString();
    const venceEm = cfg.prazo.ligado ? dataLimite(new Date(), cfg.prazo.inicio).toISOString() : null;
    await agendarNoResend(id, "comprar", email, curso, aluno?.nome ?? "", quando, venceEm, {});
  } catch (err) {
    console.error("[email certificado] agendar comprar:", err instanceof Error ? err.message : err);
  }
}

export interface RodadaCertificado {
  /** Guardados no Resend para sair no horário certo. */
  agendados: number;
  /** Estavam atrasados (a rodada não tinha dado conta): mandados agora, no máximo 1 por aluno e curso. */
  recuperados: number;
  erros: number;
  /** O tempo da rodada acabou antes de chegar neles: ficam para a próxima rodada. */
  ficaramParaDepois: number;
  /** Falta rodar o SQL emails-certificado-8.sql (a tabela não aceita os e-mails novos). */
  faltaSql: boolean;
}

/** Lê todos os pares aluno|curso de uma tabela (certificados emitidos ou pagos), sem o corte de 1000 linhas. */
async function paresDaTabela(tabela: "certificados" | "certificados_pagos"): Promise<Set<string>> {
  const linhas = await lerEmPaginas<{ email: string; curso_id: string }>((de, ate, contar) =>
    db().from(tabela).select("email, curso_id", contar ? { count: "exact" } : undefined).order("email").order("curso_id").range(de, ate));
  return new Set(linhas.map((r) => `${norm(r.email)}|${r.curso_id}`));
}

/**
 * Rodada dos e-mails 2 a 8 (rodada própria do certificado: cron às 9h, 12h, 15h e 18h e botão "Rodar agora"
 * em Mensagens > E-mails). Agenda no Resend os que vencem nas próximas 24h, para saírem no horário exato.
 *
 * No máximo 1 e-mail por aluno e curso em cada rodada: o mais recente que já venceu (ou vence nas próximas 24h).
 * Se a pessoa ficou sem algum e-mail (ex.: a rodada antiga era cortada no meio), ela recebe só o último que
 * venceu, agora, e os anteriores ficam pulados. Ninguém recebe vários de uma vez, e nunca volta para um
 * e-mail anterior a um que já recebeu. O 7º e o 8º (falam "faltam 5 dias" / "último aviso") só saem com até 1 dia de atraso.
 * Com o prazo ligado, os dias contam do mesmo ponto do prazo (a conclusão, ou o início da regra para quem
 * concluiu antes), e nenhum e-mail sai se o curso já tiver saído da conta.
 * `tempoMs`: para de agendar quando o tempo acaba (a Vercel corta em 5 minutos); o resto fica para a próxima.
 */
export async function rodadaEmailsCertificado(tempoMs = 230_000): Promise<RodadaCertificado> {
  const comecou = Date.now();
  const r: RodadaCertificado = { agendados: 0, recuperados: 0, erros: 0, ficaramParaDepois: 0, faltaSql: false };
  try {
    const cfg = (await obterConfigLembretes()).certificado;
    let etapas = SEQUENCIA_CERTIFICADO.slice(1)
      .map((t, i) => [t, cfg.emails[i]] as const)
      .filter(([t, e]) => e?.ligado && e.dias > 0 && (cfg.prazo.ligado || numeroDoEmail(t) < 7));
    if (!etapas.length || !emailConfigurado) return r;
    // Sem o SQL emails-certificado-8.sql, os e-mails novos (3º, 5º, 6º e 8º) esperam; os outros seguem saindo.
    if (!(await sequenciaCertificadoPronta("comprar8").catch(() => true))) {
      r.faltaSql = true;
      etapas = etapas.filter(([t]) => !NOVOS.has(t));
    }
    etapas = [...etapas].sort((a, b) => a[1].dias - b[1].dias);
    const agora = Date.now();
    // Com o prazo ligado, quem concluiu antes da regra ainda pode receber: lê desde o início da regra.
    const desdeRegra = cfg.prazo.ligado && cfg.prazo.inicio ? new Date(cfg.prazo.inicio).getTime() - 2 * PRAZO_DIAS * DIA : agora;
    const maisAntigo = new Date(Math.min(agora - (Math.max(...etapas.map(([, e]) => e.dias)) + 30) * DIA, desdeRegra)).toISOString();
    let linhas: RegistroEmailCertificado[];
    let comCertificado: Set<string>, pagos: Set<string>, saiu: Set<string>;
    if (bancoEmDemonstracao) {
      linhas = mem().lista.filter((x) => x.criadoEm >= maisAntigo || x.tipo !== "comprar");
      comCertificado = new Set(); pagos = new Set(); saiu = new Set();
    } else {
      // Tudo de uma vez (antes eram 3 consultas por aluno, e a leitura parava em 1000 linhas).
      [linhas, comCertificado, pagos, saiu] = await Promise.all([
        lerEmPaginas<Record<string, unknown>>((de, ate, contar) => db().from("lembretes_certificado").select("*", contar ? { count: "exact" } : undefined)
          .in("tipo", SEQUENCIA_CERTIFICADO as unknown as string[]).gte("criado_em", maisAntigo).order("id").range(de, ate)).then((l) => l.map(daLinha)),
        paresDaTabela("certificados"), paresDaTabela("certificados_pagos"),
        descadastrados().then((s) => new Set(Array.from(s, norm))),
      ]);
    }
    // Até qual e-mail da sequência cada aluno+curso já chegou (enviado, agendado ou pulado).
    const chegou = new Map<string, number>();
    for (const x of linhas) {
      const k = `${x.email}|${x.cursoId}`;
      chegou.set(k, Math.max(chegou.get(k) ?? 0, numeroDoEmail(x.tipo as TipoSequencia)));
    }
    const cursos = await getCursos();

    // 1) Escolhe no máximo 1 e-mail por aluno e curso.
    const tarefas: { base: RegistroEmailCertificado; tipo: TipoSequencia; vence: number; saiDaConta: Date }[] = [];
    for (const base of linhas.filter((x) => x.tipo === "comprar")) {
      const k = `${base.email}|${base.cursoId}`;
      if (comCertificado.has(k) || pagos.has(k) || saiu.has(base.email)) continue;
      if (!cursos.some((c) => c.id === base.cursoId)) continue;
      const saiDaConta = dataLimite(base.criadoEm, cfg.prazo.inicio ?? new Date(agora).toISOString());
      const ponto = cfg.prazo.ligado ? saiDaConta.getTime() - PRAZO_DIAS * DIA : new Date(base.criadoEm).getTime();
      let escolhido: { tipo: TipoSequencia; vence: number } | null = null;
      for (const [tipo, etapa] of etapas) {
        const vence = ponto + etapa.dias * DIA;
        if (vence > agora + DIA) break;
        if (numeroDoEmail(tipo) <= (chegou.get(k) ?? 1)) continue;
        if (numeroDoEmail(tipo) >= 7 && vence < agora - DIA) continue;
        if (cfg.prazo.ligado && saiDaConta.getTime() <= Math.max(vence, agora) + HORA) continue;
        escolhido = { tipo, vence };
      }
      if (escolhido) tarefas.push({ base, ...escolhido, saiDaConta });
    }
    // Os que estão mais perto de perder a vez primeiro.
    tarefas.sort((a, b) => a.vence - b.vence);

    // 2) Agenda no Resend.
    let extras: ExtrasSequencia | null = null;
    for (let i = 0; i < tarefas.length; i++) {
      if (Date.now() - comecou > tempoMs) {
        r.ficaramParaDepois = tarefas.length - i;
        break;
      }
      const inicioDeste = Date.now();
      const { base, tipo, vence, saiDaConta } = tarefas[i];
      const curso = cursos.find((c) => c.id === base.cursoId)!;
      let semSql = false;
      const id = await reservar(tipo, base.email, base.cursoId, curso.nome, base.nome, () => (semSql = r.faltaSql = true));
      if (semSql) return r;
      if (id === null) continue;
      const atrasado = vence < Date.now();
      const quando = new Date(Math.max(vence, Date.now() + 5 * 60_000)).toISOString();
      extras ??= await extrasDaLoja().catch(() => ({}));
      const venceEm = cfg.prazo.ligado ? saiDaConta.toISOString() : null;
      if (await agendarNoResend(id, tipo, base.email, curso, base.nome ?? "", quando, venceEm, extras)) {
        if (atrasado) r.recuperados++;
        else r.agendados++;
      } else r.erros++;
      await new Promise((ok) => setTimeout(ok, Math.max(0, 550 - (Date.now() - inicioDeste)))); // o Resend aceita até 2 por segundo
    }
  } catch (err) {
    console.error("[email certificado] rodada:", err instanceof Error ? err.message : err);
    r.erros++;
  }
  return r;
}

/**
 * O banco já aceita este tipo de e-mail? (false = falta rodar o SQL: comprar3 = emails-certificado-3.sql,
 * comprar4 = prazo-30-dias.sql, comprar8 = emails-certificado-8.sql)
 */
export async function sequenciaCertificadoPronta(tipo: "comprar3" | "comprar4" | "comprar8" = "comprar3"): Promise<boolean> {
  if (bancoEmDemonstracao) return true;
  const teste = { tipo, email: "__verificacao__", curso_id: "__verificacao__", status: "cancelado" };
  const { error } = await db().from("lembretes_certificado").insert(teste);
  if (error && error.code === "23514") return false;
  await db().from("lembretes_certificado").delete().eq("email", "__verificacao__");
  return true;
}

/** Quando a pessoa concluiu o curso (linha "comprar"), ou null se ainda não há registro. */
export async function conclusaoRegistrada(emailAluno: string, cursoId: string): Promise<string | null> {
  const email = norm(emailAluno);
  if (bancoEmDemonstracao) return mem().lista.find((r) => r.tipo === "comprar" && r.email === email && r.cursoId === cursoId)?.criadoEm ?? null;
  const { data, error } = await db().from("lembretes_certificado").select("criado_em")
    .eq("tipo", "comprar").eq("email", email).eq("curso_id", cursoId).maybeSingle();
  if (error || !data) return null;
  return String(data.criado_em);
}

/** Linhas "comprar" (uma por conclusão sem certificado), para a rodada do prazo de 30 dias. */
export async function conclusoesParaPrazo(desde: string): Promise<RegistroEmailCertificado[]> {
  if (bancoEmDemonstracao) return mem().lista.filter((r) => r.tipo === "comprar" && r.criadoEm >= desde);
  const linhas = await lerEmPaginas<Record<string, unknown>>((de, ate, contar) => db().from("lembretes_certificado")
    .select("*", contar ? { count: "exact" } : undefined).eq("tipo", "comprar").gte("criado_em", desde).order("id").range(de, ate));
  return linhas.map(daLinha);
}

/**
 * O curso saiu da conta pelo prazo: os e-mails dessa conclusão ficam no histórico, mas com o curso marcado
 * como "<id>~saiu-AAAA-MM-DD". Assim, se a pessoa se matricular de novo e concluir, a sequência e o prazo recomeçam.
 */
export async function arquivarSequencia(emailAluno: string, cursoId: string, quando: Date): Promise<void> {
  const email = norm(emailAluno);
  const novo = `${cursoId}~saiu-${quando.toISOString().slice(0, 10)}`;
  if (bancoEmDemonstracao) {
    for (const r of mem().lista) if (r.email === email && r.cursoId === cursoId && r.tipo !== "entrega") r.cursoId = novo;
    return;
  }
  const { error } = await db().from("lembretes_certificado").update({ curso_id: novo, atualizado_em: new Date().toISOString() })
    .eq("email", email).eq("curso_id", cursoId).in("tipo", SEQUENCIA_CERTIFICADO as unknown as string[]);
  if (error) throw error;
}

/** Cancela um e-mail agendado que ainda não saiu (a pessoa comprou). Nunca lança erro. */
async function cancelar(emailAluno: string, cursoId: string) {
  try {
    const email = norm(emailAluno);
    let linhas: RegistroEmailCertificado[];
    if (bancoEmDemonstracao) linhas = mem().lista.filter((r) => r.tipo !== "entrega" && r.email === email && r.cursoId === cursoId);
    else {
      const { data, error } = await db().from("lembretes_certificado").select("*")
        .in("tipo", SEQUENCIA_CERTIFICADO as unknown as string[]).eq("email", email).eq("curso_id", cursoId);
      if (error) return;
      linhas = (data ?? []).map(daLinha);
    }
    for (const r of linhas) {
      if (situacaoReal(r) !== "agendado") continue;
      try {
        if (r.resendId) await cancelarEmailAgendado(r.resendId);
        await atualizar(r.id, { status: "cancelado" });
      } catch (err) {
        await atualizar(r.id, { detalhe: `Não deu para cancelar: ${(err instanceof Error ? err.message : String(err)).slice(0, 400)}` });
      }
    }
  } catch (err) {
    console.error("[email certificado] cancelar:", err instanceof Error ? err.message : err);
  }
}

/** Certificado pago (ou crédito do pacote usado): cancela os e-mails da sequência que ainda não saíram. */
export async function certificadoLiberado(email: string, cursoId: string) {
  await cancelar(email, cursoId);
}

/** Manda o certificado em PDF por e-mail. `forcar` = reenvio pelo painel (manda mesmo se já foi). */
export async function enviarCertificadoPorEmail(cert: Certificado, forcar = false): Promise<void> {
  const email = norm(cert.email);
  const pdf = await pdfDoCertificado(cert);
  const { conclusaoEm } = await comDatasDoCertificado(cert);
  const e = emailCertificadoEmitido({
    nome: cert.nomeAluno, curso: cert.cursoNome, horas: cert.cargaHoraria, codigo: cert.codigo, emitidoEm: conclusaoEm,
    linkPdf: linkPdfCertificado(cert.codigo), linkValidar: linkValidarCertificado(cert.codigo),
  });
  const id = await reservar("entrega", email, cert.cursoId, cert.cursoNome, cert.nomeAluno);
  if (id === null && !forcar) return;
  try {
    const resendId = await enviarEmail({ para: email, ...e, tipo: "cert_pdf", curso: cert.cursoNome, anexos: [{ nome: nomeArquivoCertificado(cert), conteudo: pdf }] });
    if (id !== null) await atualizar(id, { status: "enviado", resend_id: resendId, agendado_para: new Date().toISOString() });
    await registrarEventoMatricula("e-mail do certificado", true, `Certificado ${cert.codigo} enviado para ${email}${forcar ? " (reenvio pelo painel)" : ""}`);
  } catch (err) {
    const msg = (err instanceof Error ? err.message : String(err)).slice(0, 500);
    if (id !== null) await atualizar(id, { status: "erro", detalhe: msg });
    await registrarEventoMatricula("e-mail do certificado", false, `${cert.codigo} para ${email}: ${msg}`);
    throw err;
  }
}

/** Certificado acabou de ser emitido: manda o PDF (se ligado). Nunca lança erro. */
export async function certificadoEmitido(cert: Certificado) {
  try {
    const cfg = (await obterConfigLembretes()).certificado;
    if (!cfg.entrega || !emailConfigurado) return;
    if (norm(cert.email) === EMAIL_DEMO && !bancoEmDemonstracao) return;
    await enviarCertificadoPorEmail(cert);
  } catch (err) {
    console.error("[email certificado] entrega:", err instanceof Error ? err.message : err);
  }
}

/** E-mails de exemplo (prévia e teste do painel). O prazo é contado como se a pessoa tivesse concluído no dia certo. */
export function exemploEmailCertificado(tipo: TipoEmailCertificado, nome: string, emailSair: string, prazo = true, extras: ExtrasSequencia = {}) {
  const base = { nome, curso: "Excel Avançado", horas: 40, aulas: 24 };
  if (tipo !== "entrega") {
    const n = numeroDoEmail(tipo);
    const diasDesde = n === 1 ? 1 / 24 : DIAS_EMAILS_CERTIFICADO[n - 2];
    return emailSequenciaCertificado(n, {
      ...base, link: linkEmitirCertificado("excel-avancado"), linkSair: linkDescadastro(emailSair),
      venceEm: prazo ? new Date(Date.now() + (PRAZO_DIAS - diasDesde) * DIA).toISOString() : null, ...extras,
      oferta: prazo ? extras.oferta : null,
    });
  }
  return emailCertificadoEmitido({
    ...base, codigo: "TP-AB2C-D3EF", emitidoEm: new Date().toISOString(),
    linkPdf: linkPdfCertificado("TP-AB2C-D3EF"), linkValidar: linkValidarCertificado("TP-AB2C-D3EF"),
  });
}
