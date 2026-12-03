import "server-only";
import { anotarEmail, marcarEmailCancelado, type TipoEmail } from "./dados/emails";
import { marcarLinksDoEmail } from "./origem";

/**
 * E-mails do próprio site, enviados pelo Resend (resend.com).
 * Sem RESEND_API_KEY nada é enviado: o site só registra que pulou o envio.
 */

const CHAVE = process.env.RESEND_API_KEY;
/** Remetente. Precisa ser de um domínio verificado no Resend (ex.: "Tecpro <contato@tecpromultiensino.com.br>"). */
const REMETENTE = process.env.EMAIL_REMETENTE || "Tecpro Multi Ensino <onboarding@resend.dev>";

export const emailConfigurado = Boolean(CHAVE);

export interface Anexo {
  /** Nome do arquivo, ex.: "certificado.pdf" */
  nome: string;
  /** Conteúdo do arquivo */
  conteudo: Uint8Array;
}

/**
 * Manda um e-mail pelo Resend e devolve o id dele no Resend.
 * `agendarPara` (data ISO): o Resend guarda o e-mail e só entrega nesse horário (dá para cancelar antes).
 */
export async function enviarEmail(e: {
  para: string; assunto: string; html: string; texto: string; cabecalhos?: Record<string, string>; agendarPara?: string; anexos?: Anexo[];
  /** Para o histórico na ficha do aluno. */
  tipo?: TipoEmail; curso?: string | null;
  /**
   * Qual e-mail é (ex.: "lembrete-1"). Os links do site no e-mail ganham utm_campaign com esse nome,
   * para o painel "De onde vêm as vendas" saber qual e-mail trouxe a venda. Sem ele, usa o padrão do tipo.
   * E-mails de entrar (link/código), de teste e da equipe não são marcados.
   */
  campanha?: string;
}): Promise<string | null> {
  const campanha = e.campanha ?? (e.tipo ? CAMPANHA_DO_TIPO[e.tipo] : undefined);
  const html = campanha ? marcarLinksDoEmail(e.html, campanha) : e.html;
  const anotar = (resendId: string | null, status: "enviado" | "agendado" | "erro", detalhe?: string) =>
    anotarEmail({ resendId, para: e.para, tipo: e.tipo ?? "outro", assunto: e.assunto, curso: e.curso, status, detalhe, agendadoPara: e.agendarPara ?? null });
  if (!CHAVE) throw new Error("RESEND_API_KEY não configurada na Vercel: e-mail não enviado");
  let resp: Response;
  try {
    resp = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${CHAVE}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: REMETENTE, to: [e.para], subject: e.assunto, html, text: e.texto,
        ...(e.cabecalhos ? { headers: e.cabecalhos } : {}),
        ...(e.agendarPara ? { scheduled_at: e.agendarPara } : {}),
        ...(e.anexos?.length ? { attachments: e.anexos.map((a) => ({ filename: a.nome, content: Buffer.from(a.conteudo).toString("base64") })) } : {}),
      }),
      cache: "no-store",
    });
  } catch (err) {
    await anotar(null, "erro", `Sem conexão com o Resend: ${(err as Error).message}`);
    throw err;
  }
  if (!resp.ok) {
    const msg = `Resend recusou o e-mail (HTTP ${resp.status}): ${(await resp.text()).slice(0, 300)}`;
    await anotar(null, "erro", msg);
    throw new Error(msg);
  }
  const r = (await resp.json().catch(() => null)) as { id?: string } | null;
  await anotar(r?.id ?? null, e.agendarPara ? "agendado" : "enviado");
  return r?.id ?? null;
}

/** Nome do e-mail nos links, quando quem envia não diz (lembretes dizem a etapa: "lembrete-1"...). */
const CAMPANHA_DO_TIPO: Partial<Record<TipoEmail, string>> = {
  boas_vindas: "boas-vindas",
  lembrete: "lembrete-1",
  nunca_comecou: "nunca-comecou-1",
  cert_parabens: "certificado-parabens",
  cert_convite: "certificado-convite",
  cert_ultimo: "certificado-ultimo-aviso",
  cert_prazo: "certificado-prazo-final",
  cert_pdf: "certificado-emitido",
};

/** Cancela um e-mail agendado no Resend (que ainda não saiu). */
export async function cancelarEmailAgendado(id: string): Promise<void> {
  if (!CHAVE) return;
  const resp = await fetch(`https://api.resend.com/emails/${encodeURIComponent(id)}/cancel`, {
    method: "POST", headers: { Authorization: `Bearer ${CHAVE}` }, cache: "no-store",
  });
  if (resp.ok) await marcarEmailCancelado(id);
  if (!resp.ok) throw new Error(`Resend não cancelou o e-mail (HTTP ${resp.status}): ${(await resp.text()).slice(0, 300)}`);
}

const escapar = (t: string) =>
  t.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/**
 * Boas-vindas depois da compra. Não leva senha: o aluno entra no site com o próprio e-mail
 * (link mágico), então nada sensível viaja no e-mail.
 */
export function emailBoasVindas(nome: string, curso: string, siteUrl: string, pago = true) {
  const primeiro = nome.trim().split(/\s+/)[0] || "aluno";
  const link = `${siteUrl.replace(/\/+$/, "")}/entrar`;
  const assunto = `Seu acesso ao curso ${curso} está liberado`;
  const abertura = pago ? "Seu pagamento foi confirmado e o curso" : "Sua matrícula foi feita e o curso";
  const texto = [
    `Olá, ${primeiro}!`,
    ``,
    `${abertura} ${curso} já está liberado.`,
    ``,
    `Para assistir às aulas, entre em ${link} com este mesmo e-mail. No primeiro acesso, você recebe um código neste e-mail e cria a sua senha. Depois é só entrar com e-mail e senha.`,
    ``,
    `Bons estudos!`,
    `Tecpro Multi Ensino`,
  ].join("\n");
  const html = `<!doctype html><html lang="pt-BR"><body style="margin:0;background:#f4f7fe;font-family:Arial,Helvetica,sans-serif;color:#011749">
<table width="100%" cellpadding="0" cellspacing="0" style="padding:32px 16px"><tr><td align="center">
<table width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:16px;overflow:hidden">
<tr><td style="background:#011749;padding:20px 28px;color:#ffffff;font-size:20px;font-weight:bold">TECPRO <span style="color:#FFA500">Multi Ensino</span></td></tr>
<tr><td style="padding:28px">
<p style="font-size:18px;font-weight:bold;margin:0 0 12px">Olá, ${escapar(primeiro)}!</p>
<p style="font-size:15px;line-height:1.6;margin:0 0 12px">${abertura} <strong>${escapar(curso)}</strong> já está liberado.</p>
<p style="font-size:15px;line-height:1.6;margin:0 0 24px">Para assistir às aulas, entre na Área do aluno com este mesmo e-mail. No primeiro acesso, você recebe um código neste e-mail e cria a sua senha. Depois é só entrar com e-mail e senha.</p>
<p style="margin:0 0 24px"><a href="${escapar(link)}" style="display:inline-block;background:#FFA500;color:#011749;text-decoration:none;font-weight:bold;padding:12px 24px;border-radius:999px">Acessar meu curso</a></p>
<p style="font-size:13px;color:#64748b;margin:0">Bons estudos!<br>Tecpro Multi Ensino</p>
</td></tr></table></td></tr></table></body></html>`;
  return { assunto, html, texto };
}

/**
 * Link de acesso à conta (substitui o e-mail do Supabase). Funciona em qualquer navegador e traz
 * também um código para digitar no site, caso o link não abra.
 */
export function emailLinkAcesso(link: string, codigo: string, paraSenha: boolean) {
  const assunto = paraSenha ? "Crie sua senha na Tecpro Multi Ensino" : "Seu link de acesso à Tecpro Multi Ensino";
  const acao = paraSenha ? "Criar minha senha" : "Entrar na minha conta";
  const intro = paraSenha
    ? "Recebemos um pedido para criar ou trocar a senha da sua conta."
    : "Use o botão abaixo para entrar na Área do aluno.";
  const texto = [
    `Olá!`,
    ``,
    intro,
    ``,
    `${acao}: ${link}`,
    ...(codigo ? [``, `Ou digite este código na tela de entrada do site: ${codigo}`] : []),
    ``,
    `O link e o código valem por 1 hora e só podem ser usados uma vez. Pode abrir em qualquer aparelho ou navegador.`,
    `Se você não pediu este acesso, ignore este e-mail.`,
    ``,
    `Tecpro Multi Ensino`,
  ].join("\n");
  const html = `<!doctype html><html lang="pt-BR"><body style="margin:0;background:#f4f7fe;font-family:Arial,Helvetica,sans-serif;color:#011749">
<table width="100%" cellpadding="0" cellspacing="0" style="padding:32px 16px"><tr><td align="center">
<table width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:16px;overflow:hidden">
<tr><td style="background:#011749;padding:20px 28px;color:#ffffff;font-size:20px;font-weight:bold">TECPRO <span style="color:#FFA500">Multi Ensino</span></td></tr>
<tr><td style="padding:28px">
<p style="font-size:18px;font-weight:bold;margin:0 0 12px">Olá!</p>
<p style="font-size:15px;line-height:1.6;margin:0 0 24px">${escapar(intro)}</p>
<p style="margin:0 0 24px"><a href="${escapar(link)}" style="display:inline-block;background:#FFA500;color:#011749;text-decoration:none;font-weight:bold;padding:12px 24px;border-radius:999px">${acao}</a></p>
${codigo ? `<p style="font-size:14px;line-height:1.6;margin:0 0 8px;color:#475569">Se o botão não abrir, digite este código na tela de entrada do site:</p>
<p style="font-size:30px;font-weight:bold;letter-spacing:6px;margin:0 0 24px;color:#011749">${escapar(codigo)}</p>` : ""}
<p style="font-size:13px;line-height:1.6;color:#64748b;margin:0 0 8px">O link e o código valem por 1 hora e só podem ser usados uma vez. Pode abrir em qualquer aparelho ou navegador.</p>
<p style="font-size:13px;line-height:1.6;color:#64748b;margin:0">Se você não pediu este acesso, ignore este e-mail.</p>
</td></tr></table></td></tr></table></body></html>`;
  return { assunto, html, texto };
}

/**
 * Lembrete para quem parou de estudar (1º, 2º ou 3º). Texto motivacional, progresso do curso
 * e botão para continuar. No fim, link para não receber mais lembretes (LGPD).
 */
export function emailLembrete(d: {
  nome: string; curso: string; pct: number; feitas: number; total: number; dias: number; etapa: number;
  linkContinuar: string; linkSair: string;
}) {
  const primeiro = d.nome.trim().split(/\s+/)[0] || "";
  const ola = primeiro ? `Olá, ${primeiro}!` : "Olá!";
  const faltam = Math.max(d.total - d.feitas, 0);
  const faltamTxt = `${faltam} ${faltam === 1 ? "aula" : "aulas"}`;
  const variacoes = [
    {
      assunto: `${primeiro ? `${primeiro}, s` : "S"}eu curso de ${d.curso} está te esperando`,
      paragrafos: [
        `Faz ${d.dias} dias que você não estuda <strong>${escapar(d.curso)}</strong>. Acontece com todo mundo: a rotina aperta e o curso fica para depois.`,
        `Mas você já começou, e isso é o mais difícil! Que tal separar só 15 minutinhos hoje para assistir à próxima aula? Pequenos passos todo dia levam você até o fim.`,
      ],
    },
    {
      assunto: `Você já fez ${d.pct}% de ${d.curso}. Bora continuar?`,
      paragrafos: [
        `Já faz ${d.dias} dias desde a sua última aula de <strong>${escapar(d.curso)}</strong>, e o que você aprendeu até aqui continua valendo.`,
        `Quem termina um curso sai na frente: tem mais confiança, mais conhecimento para mostrar e mais chances no mercado de trabalho. Faltam ${faltamTxt}, e você consegue!`,
      ],
    },
    {
      assunto: `${primeiro ? `${primeiro}, n` : "N"}ão desista: faltam ${faltamTxt} para terminar ${d.curso}`,
      paragrafos: [
        `Faz ${d.dias} dias que você não estuda <strong>${escapar(d.curso)}</strong>. Sabemos que nem sempre é fácil manter o ritmo, mas não deixe o que você já conquistou se perder.`,
        `Lembra por que você começou? Esse objetivo continua aí. Volte hoje, mesmo que seja por uma aula só: o seu progresso está salvo e você continua exatamente de onde parou.`,
      ],
    },
  ];
  const v = variacoes[Math.min(Math.max(d.etapa, 1), 3) - 1];
  const semTags = (t: string) => t.replace(/<[^>]+>/g, "");
  const texto = [
    ola, ``,
    ...v.paragrafos.map(semTags).flatMap((p) => [p, ``]),
    `Seu progresso: ${d.pct}% (${d.feitas} de ${d.total} aulas).`, ``,
    `Continuar de onde parei: ${d.linkContinuar}`, ``,
    `Bons estudos!`, `Equipe Tecpro Multi Ensino`, ``,
    `Não quer mais receber lembretes de estudo? ${d.linkSair}`,
  ].join("\n");
  const barra = Math.min(Math.max(d.pct, 3), 100);
  const html = `<!doctype html><html lang="pt-BR"><body style="margin:0;background:#f4f7fe;font-family:Arial,Helvetica,sans-serif;color:#011749">
<table width="100%" cellpadding="0" cellspacing="0" style="padding:32px 16px"><tr><td align="center">
<table width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:16px;overflow:hidden">
<tr><td style="background:#011749;padding:20px 28px;color:#ffffff;font-size:20px;font-weight:bold">TECPRO <span style="color:#FFA500">Multi Ensino</span></td></tr>
<tr><td style="padding:28px">
<p style="font-size:18px;font-weight:bold;margin:0 0 12px">${escapar(ola)}</p>
${v.paragrafos.map((p) => `<p style="font-size:15px;line-height:1.6;margin:0 0 12px">${p}</p>`).join("\n")}
<table width="100%" cellpadding="0" cellspacing="0" style="margin:20px 0 8px;background:#f4f7fe;border-radius:12px"><tr><td style="padding:16px 18px">
<p style="font-size:13px;color:#475569;margin:0 0 8px">Seu progresso em <strong style="color:#011749">${escapar(d.curso)}</strong></p>
<table width="100%" cellpadding="0" cellspacing="0" style="background:#dbe3f4;border-radius:999px"><tr><td width="${barra}%" style="background:#FFA500;border-radius:999px;height:12px;font-size:0;line-height:0">&nbsp;</td><td style="font-size:0;line-height:0">&nbsp;</td></tr></table>
<p style="font-size:14px;margin:8px 0 0"><strong>${d.pct}% concluído</strong> <span style="color:#64748b">· ${d.feitas} de ${d.total} aulas</span></p>
</td></tr></table>
<p style="margin:24px 0"><a href="${escapar(d.linkContinuar)}" style="display:inline-block;background:#FFA500;color:#011749;text-decoration:none;font-weight:bold;padding:14px 28px;border-radius:999px;font-size:16px">Continuar de onde parei</a></p>
<p style="font-size:14px;line-height:1.6;margin:0 0 20px;color:#475569">Dica: estudar um pouco todo dia, no mesmo horário, ajuda a criar o hábito. Você pode assistir pelo celular, onde estiver.</p>
<p style="font-size:13px;color:#64748b;margin:0">Bons estudos!<br>Equipe Tecpro Multi Ensino</p>
</td></tr></table>
<p style="max-width:520px;font-size:12px;line-height:1.5;color:#94a3b8;margin:16px auto 0;text-align:center">Você recebeu este e-mail porque está matriculado em um curso da Tecpro Multi Ensino.<br><a href="${escapar(d.linkSair)}" style="color:#94a3b8">Não quero mais receber lembretes de estudo</a></p>
</td></tr></table></body></html>`;
  return { assunto: v.assunto, html, texto };
}

/** Moldura comum dos e-mails de lembrete (topo azul, botão laranja, link para sair da lista no rodapé). */
function moldura(d: { ola: string; paragrafos: string[]; meio?: string; botao: string; link: string; dica: string; linkSair: string; motivo: string }) {
  return `<!doctype html><html lang="pt-BR"><body style="margin:0;background:#f4f7fe;font-family:Arial,Helvetica,sans-serif;color:#011749">
<table width="100%" cellpadding="0" cellspacing="0" style="padding:32px 16px"><tr><td align="center">
<table width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:16px;overflow:hidden">
<tr><td style="background:#011749;padding:20px 28px;color:#ffffff;font-size:20px;font-weight:bold">TECPRO <span style="color:#FFA500">Multi Ensino</span></td></tr>
<tr><td style="padding:28px">
<p style="font-size:18px;font-weight:bold;margin:0 0 12px">${escapar(d.ola)}</p>
${d.paragrafos.map((p) => `<p style="font-size:15px;line-height:1.6;margin:0 0 12px">${p}</p>`).join("\n")}
${d.meio ?? ""}
<p style="margin:24px 0"><a href="${escapar(d.link)}" style="display:inline-block;background:#FFA500;color:#011749;text-decoration:none;font-weight:bold;padding:14px 28px;border-radius:999px;font-size:16px">${escapar(d.botao)}</a></p>
<p style="font-size:14px;line-height:1.6;margin:0 0 20px;color:#475569">${d.dica}</p>
<p style="font-size:13px;color:#64748b;margin:0">Bons estudos!<br>Equipe Tecpro Multi Ensino</p>
</td></tr></table>
<p style="max-width:520px;font-size:12px;line-height:1.5;color:#94a3b8;margin:16px auto 0;text-align:center">${escapar(d.motivo)}<br><a href="${escapar(d.linkSair)}" style="color:#94a3b8">Não quero mais receber lembretes de estudo</a></p>
</td></tr></table></body></html>`;
}

const semTagsTexto = (t: string) => t.replace(/<[^>]+>/g, "");

function textoSimples(ola: string, paragrafos: string[], botao: string, link: string, linkSair: string) {
  return [ola, ``, ...paragrafos.map(semTagsTexto).flatMap((p) => [p, ``]), `${botao}: ${link}`, ``, `Bons estudos!`, `Equipe Tecpro Multi Ensino`, ``,
    `Não quer mais receber lembretes de estudo? ${linkSair}`].join("\n");
}

/** Matriculado que ainda não abriu nenhuma aula do curso (1º, 2º ou 3º lembrete). */
export function emailNuncaComecou(d: { nome: string; curso: string; dias: number; etapa: number; link: string; linkSair: string }) {
  const primeiro = d.nome.trim().split(/\s+/)[0] || "";
  const ola = primeiro ? `Olá, ${primeiro}!` : "Olá!";
  const c = `<strong>${escapar(d.curso)}</strong>`;
  const variacoes = [
    {
      assunto: `${primeiro ? `${primeiro}, s` : "S"}eu curso de ${d.curso} já está liberado`,
      paragrafos: [
        `Seu curso ${c} já está liberado e esperando por você! A primeira aula é o passo mais importante.`,
        `As aulas são em vídeo, curtas e você assiste quando e onde quiser, até pelo celular. Seu progresso fica salvo e você continua de onde parou.`,
      ],
    },
    {
      assunto: `A primeira aula de ${d.curso} está te esperando`,
      paragrafos: [
        `Faz ${d.dias} dias que você se matriculou em ${c}, mas ainda não assistiu à primeira aula.`,
        `Que tal começar hoje? Separe só 15 minutinhos: em poucos dias você já vai perceber a diferença no que sabe.`,
      ],
    },
    {
      assunto: `${primeiro ? `${primeiro}, a` : "A"}inda dá tempo de começar ${d.curso}`,
      paragrafos: [
        `Você deu o primeiro passo quando se matriculou em ${c}. Agora falta só começar!`,
        `Quem estuda um pouco todo dia termina o curso sem perceber, e sai com mais conhecimento e mais chances no mercado de trabalho. Seu acesso continua liberado.`,
      ],
    },
  ];
  const v = variacoes[Math.min(Math.max(d.etapa, 1), 3) - 1];
  const botao = "Começar meu curso";
  return {
    assunto: v.assunto,
    texto: textoSimples(ola, v.paragrafos, botao, d.link, d.linkSair),
    html: moldura({
      ola, paragrafos: v.paragrafos, botao, link: d.link, linkSair: d.linkSair,
      dica: "Para entrar, use este mesmo e-mail. Se não lembrar a senha, o site manda um link de acesso na hora.",
      motivo: "Você recebeu este e-mail porque está matriculado em um curso da Tecpro Multi Ensino.",
    }),
  };
}

/* ---------- Certificado ---------- */

const topo = `<!doctype html><html lang="pt-BR"><body style="margin:0;background:#f4f7fe;font-family:Arial,Helvetica,sans-serif;color:#011749">
<table width="100%" cellpadding="0" cellspacing="0" style="padding:32px 16px"><tr><td align="center">
<table width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:16px;overflow:hidden">
<tr><td style="background:#011749;padding:20px 28px;color:#ffffff;font-size:20px;font-weight:bold">TECPRO <span style="color:#FFA500">Multi Ensino</span></td></tr>`;

const botaoLaranja = (link: string, rotulo: string) =>
  `<a href="${escapar(link)}" style="display:inline-block;background:#FFA500;color:#011749;text-decoration:none;font-weight:bold;padding:15px 32px;border-radius:999px;font-size:17px">${escapar(rotulo)}</a>`;

/** Desenho de um certificado com o nome do aluno (só HTML, funciona em qualquer leitor de e-mail). */
function miniCertificado(nome: string, curso: string, horas: number, selo: string) {
  return `<table width="100%" cellpadding="0" cellspacing="0" style="margin:22px 0;border:3px solid #011749;border-radius:12px;background:#fffdf7"><tr><td style="padding:6px">
<table width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #FFA500;border-radius:8px"><tr><td align="center" style="padding:22px 18px">
<p style="margin:0;font-size:11px;letter-spacing:3px;color:#FFA500;font-weight:bold">CERTIFICADO DE CONCLUSÃO</p>
<p style="margin:12px 0 4px;font-size:12px;color:#64748b">Certificamos que</p>
<p style="margin:0;font-size:22px;font-weight:bold;color:#011749;font-family:Georgia,'Times New Roman',serif">${escapar(nome)}</p>
<p style="margin:10px 0 0;font-size:13px;line-height:1.5;color:#475569">concluiu com êxito o curso online<br><strong style="color:#011749;font-size:15px">${escapar(curso)}</strong>${horas ? `<br>Carga horária: ${horas} horas` : ""}</p>
<p style="margin:14px 0 0"><span style="display:inline-block;background:#011749;color:#ffffff;font-size:11px;font-weight:bold;padding:5px 12px;border-radius:999px">${escapar(selo)}</span></p>
</td></tr></table></td></tr></table>`;
}

const rodapeSair = (linkSair: string) =>
  `<p style="max-width:560px;font-size:12px;line-height:1.5;color:#94a3b8;margin:16px auto 0;text-align:center">Você recebeu este e-mail porque concluiu um curso na Tecpro Multi Ensino.<br><a href="${escapar(linkSair)}" style="color:#94a3b8">Não quero mais receber lembretes</a></p>`;

/** Aviso discreto do prazo de 30 dias (1º, 2º e 3º e-mails do certificado), em letra pequena e cinza. */
const NOTA_PRAZO = "Importante: o curso e o seu progresso ficam disponíveis por 30 dias depois da conclusão. Emitindo o certificado, o acesso passa a ser para sempre.";
/** Quadrinho suave logo antes do botão (pedido do dono: visível desde o 1º e-mail, sem exagero). */
const notaPrazo = (ligado?: boolean) =>
  ligado
    ? `<table width="100%" cellpadding="0" cellspacing="0" style="margin:18px 0 0;background:#f4f7fe;border-left:4px solid #FFA500;border-radius:8px"><tr><td style="padding:12px 16px;font-size:14px;line-height:1.55;color:#334155">⏳ <strong style="color:#011749">Importante:</strong> o curso e o seu progresso ficam disponíveis por <strong style="color:#011749">30 dias</strong> depois da conclusão. Emitindo o certificado, o acesso passa a ser para sempre.</td></tr></table>\n`
    : "";

const fim = (extra = "") => `</td></tr></table>${extra}</td></tr></table></body></html>`;

/**
 * Concluiu um curso com certificado pago e não emitiu: parabéns + por que o certificado é importante.
 * Não fala de preço. Técnicas: reconhecimento da conquista, certificado já com o nome da pessoa
 * (sensação de que ele já é dela), o que ela perde sem ele e como é rápido.
 */
export function emailParabensCertificado(d: { nome: string; curso: string; horas: number; link: string; linkSair: string; prazo?: boolean }) {
  const nomeCompleto = d.nome.trim().replace(/\s+/g, " ");
  const primeiro = nomeCompleto.split(" ")[0] || "";
  const assunto = `${primeiro ? `${primeiro}, p` : "P"}arabéns! Seu certificado de ${d.curso} está quase pronto`;
  const beneficios = [
    ["Comprova o que você aprendeu", "no currículo, no LinkedIn e em entrevistas de emprego."],
    ["Faz você se destacar", "na hora em que a empresa compara candidatos parecidos."],
    ["Tem validade fácil de conferir", "com código e QR Code que qualquer empresa confere no nosso site."],
    ["Fica com você para sempre", "em PDF, para imprimir ou mandar quando precisar."],
  ];
  const html = `${topo}
<tr><td style="padding:28px">
<p style="font-size:26px;margin:0 0 6px">🎉</p>
<p style="font-size:20px;font-weight:bold;margin:0 0 12px">Parabéns${primeiro ? `, ${escapar(primeiro)}` : ""}!</p>
<p style="font-size:15px;line-height:1.6;margin:0 0 12px">Você concluiu o curso <strong>${escapar(d.curso)}</strong>. Assistiu às aulas, fez as atividades e chegou até o fim. Muita gente começa um curso e para no meio; <strong>você terminou</strong>. Isso mostra dedicação e vontade de crescer.</p>
<p style="font-size:15px;line-height:1.6;margin:0 0 4px">Agora falta só um passo para transformar esse esforço em algo que você pode mostrar para o mundo: <strong>o seu certificado</strong>.</p>
${miniCertificado(nomeCompleto || "Seu nome aqui", d.curso, d.horas, "Falta só emitir")}
<p style="font-size:15px;font-weight:bold;margin:0 0 10px">Com o certificado em mãos, você:</p>
<table width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 18px">
${beneficios.map(([t, s]) => `<tr><td width="28" valign="top" style="padding:5px 0;font-size:16px;color:#16a34a">✔</td><td style="padding:5px 0;font-size:14px;line-height:1.5"><strong>${t}</strong> ${s}</td></tr>`).join("\n")}
</table>
<p style="font-size:15px;line-height:1.6;margin:0 0 4px">Sem o certificado, todo o tempo que você dedicou fica sem comprovação. Com ele, o seu esforço vira <strong>oportunidade</strong>.</p>
${notaPrazo(d.prazo)}<p style="margin:24px 0 10px;text-align:center">${botaoLaranja(d.link, "Emitir meu certificado")}</p>
<p style="font-size:13px;line-height:1.5;margin:0 0 22px;color:#64748b;text-align:center">Leva menos de 2 minutos. Você baixa o PDF na hora e recebe uma cópia por e-mail.</p>
<p style="font-size:14px;line-height:1.6;margin:0 0 16px;color:#475569">Tem alguma dúvida? Fale com a gente pelo botão de ajuda no site.</p>
<p style="font-size:13px;color:#64748b;margin:0">Um abraço e parabéns de novo!<br>Equipe Tecpro Multi Ensino</p>
</td></tr>${fim(rodapeSair(d.linkSair))}`;
  const texto = [
    `Parabéns${primeiro ? `, ${primeiro}` : ""}!`, ``,
    `Você concluiu o curso ${d.curso}. Muita gente começa um curso e para no meio; você terminou. Isso mostra dedicação e vontade de crescer.`, ``,
    `Agora falta só um passo: emitir o seu certificado. Com ele você:`,
    ...beneficios.map(([t, s]) => `- ${t} ${s}`), ``,
    `Sem o certificado, o tempo que você dedicou fica sem comprovação. Com ele, o seu esforço vira oportunidade.`, ``,
    ...(d.prazo ? [NOTA_PRAZO, ``] : []),
    `Emitir meu certificado: ${d.link}`, ``,
    `Leva menos de 2 minutos. Você baixa o PDF na hora e recebe uma cópia por e-mail.`, ``,
    `Equipe Tecpro Multi Ensino`, ``,
    `Não quer mais receber lembretes? ${d.linkSair}`,
  ].join("\n");
  return { assunto, html, texto };
}

/**
 * 2º e-mail do certificado (padrão: 1 dia depois de concluir, se ainda não emitiu).
 * Mais persuasivo: mostra para que o certificado serve no dia a dia e como é rápido. Sem preço.
 */
export function emailConviteCertificado(d: { nome: string; curso: string; horas: number; link: string; linkSair: string; prazo?: boolean }) {
  const nomeCompleto = d.nome.trim().replace(/\s+/g, " ");
  const primeiro = nomeCompleto.split(" ")[0] || "";
  const assunto = `${primeiro ? `${primeiro}, s` : "S"}eu certificado de ${d.curso} está esperando por você`;
  const usos = [
    ["No currículo:", "um curso com certificado vale muito mais do que escrever \u201cconhecimento em\u201d sem comprovar."],
    ["No LinkedIn:", "adicione em \u201cLicenças e certificados\u201d e apareça mais para os recrutadores."],
    ["Na entrevista:", "você mostra o documento e não precisa só dizer que sabe."],
    ["Na faculdade ou no trabalho:", "pode contar como horas complementares ou de capacitação, conforme as regras de cada lugar."],
  ];
  const horas = d.horas ? `${d.horas} horas` : "muitas horas";
  const html = `${topo}
<tr><td style="padding:28px">
<p style="font-size:20px;font-weight:bold;margin:0 0 12px">${primeiro ? `${escapar(primeiro)}, você` : "Você"} já fez a parte mais difícil 💪</p>
<p style="font-size:15px;line-height:1.6;margin:0 0 12px">Você concluiu o curso <strong>${escapar(d.curso)}</strong>: foram <strong>${horas}</strong> de estudo até a última aula. Mas, para quem vai te contratar, o que conta é o que você consegue <strong>comprovar</strong>.</p>
<p style="font-size:15px;line-height:1.6;margin:0 0 4px">O seu certificado já está pronto, com o seu nome. Só falta emitir:</p>
${miniCertificado(nomeCompleto || "Seu nome aqui", d.curso, d.horas, "Pronto para emitir")}
<p style="font-size:15px;font-weight:bold;margin:0 0 10px">Onde o certificado faz diferença:</p>
<table width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 18px">
${usos.map(([t, s]) => `<tr><td width="28" valign="top" style="padding:5px 0;font-size:16px;color:#16a34a">✔</td><td style="padding:5px 0;font-size:14px;line-height:1.5"><strong>${t}</strong> ${s}</td></tr>`).join("\n")}
</table>
<table width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 6px;background:#f4f7fe;border-radius:12px"><tr><td style="padding:14px 18px;font-size:14px;line-height:1.6">
<strong>Qualquer empresa confere em segundos</strong> se o seu certificado é verdadeiro, pelo código e pelo QR Code impressos nele.
</td></tr></table>
${notaPrazo(d.prazo)}<p style="margin:24px 0 10px;text-align:center">${botaoLaranja(d.link, "Emitir meu certificado")}</p>
<p style="font-size:13px;line-height:1.5;margin:0 0 22px;color:#64748b;text-align:center">Você confere o seu nome e baixa o PDF na hora. Vai fazer outros cursos? Nos pacotes, cada certificado sai mais barato.</p>
<p style="font-size:13px;color:#64748b;margin:0">Um abraço,<br>Equipe Tecpro Multi Ensino</p>
</td></tr>${fim(rodapeSair(d.linkSair))}`;
  const texto = [
    `${primeiro ? `${primeiro}, você` : "Você"} já fez a parte mais difícil!`, ``,
    `Você concluiu o curso ${d.curso}: foram ${horas} de estudo. Mas, para quem vai te contratar, o que conta é o que você consegue comprovar.`, ``,
    `O seu certificado já está pronto, com o seu nome. Onde ele faz diferença:`,
    ...usos.map(([t, s]) => `- ${t} ${s}`), ``,
    `Qualquer empresa confere se ele é verdadeiro pelo código e pelo QR Code.`, ``,
    ...(d.prazo ? [NOTA_PRAZO, ``] : []),
    `Emitir meu certificado: ${d.link}`, ``,
    `Equipe Tecpro Multi Ensino`, ``,
    `Não quer mais receber lembretes? ${d.linkSair}`,
  ].join("\n");
  return { assunto, html, texto };
}

/**
 * 3º e-mail do certificado (padrão: 7 dias depois de concluir, se ainda não emitiu). Tom firme,
 * só com coisas verdadeiras (CDC art. 37). Não diz que é o último: o último é o 4º (prazo de 30 dias).
 */
export function emailUltimoAvisoCertificado(d: { nome: string; curso: string; horas: number; link: string; linkSair: string; prazo?: boolean }) {
  const nomeCompleto = d.nome.trim().replace(/\s+/g, " ");
  const primeiro = nomeCompleto.split(" ")[0] || "";
  const assunto = `Aviso importante: seu certificado de ${d.curso} ainda não foi emitido`;
  const horas = d.horas ? `${d.horas} horas` : "horas";
  const html = `${topo}
<tr><td style="padding:28px">
<p style="margin:0 0 14px"><span style="display:inline-block;background:#fee2e2;color:#b91c1c;font-size:12px;font-weight:bold;padding:5px 12px;border-radius:999px">AVISO IMPORTANTE</span></p>
<p style="font-size:20px;font-weight:bold;margin:0 0 12px">${primeiro ? `${escapar(primeiro)}, n` : "N"}ão deixe o seu esforço sem comprovação</p>
<p style="font-size:15px;line-height:1.6;margin:0 0 12px">Você estudou <strong>${horas}</strong> e concluiu o curso <strong>${escapar(d.curso)}</strong>, mas o seu certificado <strong>ainda não foi emitido</strong>.</p>
<p style="font-size:15px;line-height:1.6;margin:0 0 12px">Pense em todo o tempo que você dedicou. Sem o certificado, nada disso aparece no seu currículo. E uma boa vaga pode aparecer amanhã: quem já tem o certificado em mãos se candidata na hora; quem deixou para depois fica para trás.</p>
${miniCertificado(nomeCompleto || "Seu nome aqui", d.curso, d.horas, "Ainda não emitido")}
<table width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 6px;background:#fff7ed;border:1px solid #fed7aa;border-radius:12px"><tr><td style="padding:14px 18px;font-size:14px;line-height:1.6">
<strong>Não deixe para depois.</strong> Resolva agora: leva menos de 2 minutos.
</td></tr></table>
${notaPrazo(d.prazo)}<p style="margin:24px 0 10px;text-align:center">${botaoLaranja(d.link, "Emitir meu certificado agora")}</p>
<p style="font-size:13px;line-height:1.5;margin:0 0 22px;color:#64748b;text-align:center">O PDF sai na hora e você recebe uma cópia por e-mail.</p>
<p style="font-size:13px;color:#64748b;margin:0">Equipe Tecpro Multi Ensino</p>
</td></tr>${fim(rodapeSair(d.linkSair))}`;
  const texto = [
    `AVISO IMPORTANTE`, ``,
    `${primeiro ? `${primeiro}, n` : "N"}ão deixe o seu esforço sem comprovação.`, ``,
    `Você estudou ${horas} e concluiu o curso ${d.curso}, mas o seu certificado ainda não foi emitido.`,
    `Sem ele, nada disso aparece no seu currículo. Uma boa vaga pode aparecer amanhã: quem já tem o certificado se candidata na hora.`, ``,
    `Não deixe para depois. Leva menos de 2 minutos:`,
    ...(d.prazo ? [NOTA_PRAZO, ``] : []),
    `Emitir meu certificado agora: ${d.link}`, ``,
    `Equipe Tecpro Multi Ensino`, ``,
    `Não quer mais receber lembretes? ${d.linkSair}`,
  ].join("\n");
  return { assunto, html, texto };
}

/**
 * 4º e-mail do certificado (padrão: 25 dias depois de concluir): o ÚLTIMO. Avisa a data em que o curso e o
 * progresso saem da conta (prazo de 30 dias, regra real dos termos, ver prazo-certificado.ts). Sem preço.
 */
export function emailPrazoFinalCertificado(d: { nome: string; curso: string; horas: number; link: string; linkSair: string; venceEm: string }) {
  const nomeCompleto = d.nome.trim().replace(/\s+/g, " ");
  const primeiro = nomeCompleto.split(" ")[0] || "";
  const data = new Date(d.venceEm).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
  const assunto = `Último aviso: emita seu certificado de ${d.curso} até ${data}`;
  const html = `${topo}
<tr><td style="padding:28px">
<p style="margin:0 0 14px"><span style="display:inline-block;background:#fee2e2;color:#b91c1c;font-size:12px;font-weight:bold;padding:5px 12px;border-radius:999px">ÚLTIMO AVISO</span></p>
<p style="font-size:20px;font-weight:bold;margin:0 0 12px">${primeiro ? `${escapar(primeiro)}, esta` : "Esta"} é a última chamada para o seu certificado</p>
<p style="font-size:15px;line-height:1.6;margin:0 0 12px">Você concluiu o curso <strong>${escapar(d.curso)}</strong>, mas o seu certificado <strong>ainda não foi emitido</strong>.</p>
<table width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 16px;background:#fef2f2;border:1px solid #fecaca;border-radius:12px"><tr><td style="padding:14px 18px;font-size:14px;line-height:1.6">
O curso e todo o seu progresso ficam disponíveis só até <strong>${data}</strong>. Se o certificado não for emitido até lá, o curso sai da sua conta e <strong>todas as aulas feitas são apagadas</strong>. Para ter o certificado depois, seria preciso se matricular de novo e <strong>refazer o curso inteiro</strong>, desde a primeira aula.
</td></tr></table>
<p style="font-size:15px;line-height:1.6;margin:0 0 4px">Emitindo agora, você garante a comprovação de tudo o que aprendeu e fica com o curso e o seu progresso <strong>para sempre</strong>.</p>
${miniCertificado(nomeCompleto || "Seu nome aqui", d.curso, d.horas, "Última chance de emitir")}
<p style="margin:24px 0 10px;text-align:center">${botaoLaranja(d.link, "Emitir meu certificado agora")}</p>
<p style="font-size:13px;line-height:1.5;margin:0 0 22px;color:#64748b;text-align:center">Leva menos de 2 minutos. O PDF sai na hora e você recebe uma cópia por e-mail.</p>
<table width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 18px;background:#fff7ed;border:1px solid #fed7aa;border-radius:12px"><tr><td style="padding:14px 18px;font-size:14px;line-height:1.6">
<strong>Este é o último e-mail que vamos mandar sobre este certificado.</strong>
</td></tr></table>
<p style="font-size:13px;color:#64748b;margin:0">Equipe Tecpro Multi Ensino</p>
</td></tr>${fim(rodapeSair(d.linkSair))}`;
  const texto = [
    `ÚLTIMO AVISO`, ``,
    `${primeiro ? `${primeiro}, esta` : "Esta"} é a última chamada para o seu certificado.`, ``,
    `Você concluiu o curso ${d.curso}, mas o seu certificado ainda não foi emitido.`, ``,
    `O curso e todo o seu progresso ficam disponíveis só até ${data}. Se o certificado não for emitido até lá, o curso sai da sua conta e todas as aulas feitas são apagadas. Para ter o certificado depois, seria preciso se matricular de novo e refazer o curso inteiro.`, ``,
    `Emitindo agora, você garante a comprovação do que aprendeu e fica com o curso e o seu progresso para sempre.`, ``,
    `Emitir meu certificado agora: ${d.link}`, ``,
    `Este é o último e-mail que vamos mandar sobre este certificado.`, ``,
    `Equipe Tecpro Multi Ensino`, ``,
    `Não quer mais receber lembretes? ${d.linkSair}`,
  ].join("\n");
  return { assunto, html, texto };
}

/* ---------- Sequência de 8 e-mails do certificado (pedido do dono, 2026-12-03) ---------- */

/** Dados de um dos 8 e-mails para quem concluiu um curso grátis e ainda não emitiu o certificado. */
export interface DadosSequenciaCertificado {
  nome: string;
  curso: string;
  horas: number;
  link: string;
  linkSair: string;
  /** Dia em que o curso sai da conta (prazo de 30 dias). null = prazo desligado: sem quadrinho e sem e-mails 7 e 8. */
  venceEm: string | null;
  /** Quando o e-mail sai (para contar "faltam N dias"). Padrão: agora. */
  enviaEm?: string;
  /** Preços em centavos (e-mail 6), vindos das Configurações da loja. */
  precos?: { individual: number; essencial: number; profissional: number };
  /** Depoimentos REAIS ativos (e-mail 4). Vazio = dicas de onde usar. */
  depoimentos?: { nome: string; detalhe: string | null; texto: string }[];
}

/** Assunto e tema de cada e-mail, na ordem (o painel mostra estes nomes). */
export const TEMAS_SEQUENCIA_CERTIFICADO = [
  "Comemoração", "Para que serve", "Prévia do certificado", "Onde usar", "Perguntas frequentes", "Pacotes", "Faltam 5 dias", "Último aviso",
] as const;

const diaMes = (d: string) => new Date(d).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit" });
const reais = (c: number) => (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/** Quadrinho do prazo com a data exata (vai em todos os 8 e-mails, antes do botão). */
const quadroData = (curso: string, data: string | null) =>
  data
    ? `<table width="100%" cellpadding="0" cellspacing="0" style="margin:18px 0 0;background:#f4f7fe;border-left:4px solid #FFA500;border-radius:8px"><tr><td style="padding:12px 16px;font-size:14px;line-height:1.55;color:#334155">⏳ <strong style="color:#011749">Importante:</strong> o curso ${escapar(curso)} e o seu progresso ficam disponíveis até <strong style="color:#011749">${data}</strong>. Emitindo o certificado até lá, o acesso passa a ser para sempre.</td></tr></table>\n`
    : "";
const textoData = (curso: string, data: string | null) =>
  data ? [`Importante: o curso ${curso} e o seu progresso ficam disponíveis até ${data}. Emitindo o certificado até lá, o acesso passa a ser para sempre.`, ``] : [];

const listaChecks = (itens: string[][]) =>
  `<table width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 8px">
${itens.map(([t, s]) => `<tr><td width="28" valign="top" style="padding:5px 0;font-size:16px;color:#16a34a">✔</td><td style="padding:5px 0;font-size:14px;line-height:1.5"><strong>${t}</strong> ${s}</td></tr>`).join("\n")}
</table>`;
const listaNumeros = (itens: string[][]) =>
  `<table width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 8px">
${itens.map(([t, s], i) => `<tr><td width="34" valign="top" style="padding:7px 0"><span style="display:inline-block;width:24px;height:24px;line-height:24px;text-align:center;border-radius:999px;background:#011749;color:#ffffff;font-size:12px;font-weight:bold">${i + 1}</span></td><td style="padding:7px 0;font-size:14px;line-height:1.5"><strong>${t}</strong> ${s}</td></tr>`).join("\n")}
</table>`;
const p = (html: string, extra = "") => `<p style="font-size:15px;line-height:1.6;margin:0 0 12px${extra}">${html}</p>`;
const titulo = (html: string) => `<p style="font-size:20px;font-weight:bold;margin:0 0 12px">${html}</p>`;
const etiqueta = (t: string) =>
  `<p style="margin:0 0 14px"><span style="display:inline-block;background:#fee2e2;color:#b91c1c;font-size:12px;font-weight:bold;padding:5px 12px;border-radius:999px">${t}</span></p>`;
const tirarTags = (t: string) => t.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&gt;/g, ">").replace(/&lt;/g, "<").replace(/&quot;/g, '"').replace(/&#39;/g, "'");

/** Certificado de prévia (e-mail 3): nome, curso, horas e o código que nasce na emissão. */
function certificadoPrevia(nome: string, curso: string, horas: number) {
  return `<table width="100%" cellpadding="0" cellspacing="0" style="margin:22px 0;border:3px solid #011749;border-radius:12px;background:#fffdf7"><tr><td style="padding:6px">
<table width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #FFA500;border-radius:8px"><tr><td align="center" style="padding:26px 18px">
<p style="margin:0;font-size:12px;letter-spacing:3px;color:#FFA500;font-weight:bold">CERTIFICADO DE CONCLUSÃO</p>
<p style="margin:14px 0 4px;font-size:12px;color:#64748b">Certificamos que</p>
<p style="margin:0;font-size:24px;font-weight:bold;color:#011749;font-family:Georgia,'Times New Roman',serif">${escapar(nome)}</p>
<p style="margin:10px 0 0;font-size:13px;line-height:1.5;color:#475569">concluiu com êxito o curso online<br><strong style="color:#011749;font-size:16px">${escapar(curso)}</strong></p>
<table cellpadding="0" cellspacing="0" style="margin:18px auto 0;border-top:1px solid #e2e8f0"><tr>
<td style="padding:12px 14px 0;text-align:center"><p style="margin:0;font-size:10px;letter-spacing:1px;color:#64748b">CARGA HORÁRIA</p><p style="margin:4px 0 0;font-size:14px;font-weight:bold;color:#011749">${horas ? `${horas} horas` : "—"}</p></td>
<td style="padding:12px 14px 0;text-align:center"><p style="margin:0;font-size:10px;letter-spacing:1px;color:#64748b">CÓDIGO DE VALIDAÇÃO</p><p style="margin:4px 0 0;font-size:14px;font-weight:bold;color:#011749;font-family:'Courier New',monospace">TP-••••-••••</p></td>
</tr></table>
<p style="margin:14px 0 0;font-size:11px;color:#94a3b8">O código e o QR Code são criados na hora da emissão.</p>
</td></tr></table></td></tr></table>`;
}

/**
 * Um dos 8 e-mails da sequência do certificado (n = 1 a 8: 1h, 1, 3, 7, 14, 20, 25 e 28 dias depois de concluir).
 * Só coisas verdadeiras (CDC art. 37): os assuntos chamam atenção, mas o texto sempre diz "já pode ser emitido".
 */
export function emailSequenciaCertificado(n: number, d: DadosSequenciaCertificado) {
  const nomeCompleto = d.nome.trim().replace(/\s+/g, " ");
  const primeiro = nomeCompleto.split(" ")[0] || "";
  const ola = (resto: string, sem: string) => (primeiro ? `${escapar(primeiro)}, ${resto}` : sem);
  const curso = escapar(d.curso);
  const data = d.venceEm ? diaMes(d.venceEm) : null;
  const horasTxt = d.horas ? `${d.horas} horas` : "todas as horas";
  const faltam = d.venceEm
    ? Math.max(1, Math.round((new Date(d.venceEm).getTime() - new Date(d.enviaEm ?? Date.now()).getTime()) / 86_400_000))
    : 0;
  const nomeCert = nomeCompleto || "Seu nome aqui";
  let assunto = "";
  let corpo = "";
  let rotulo = "Emitir meu certificado";
  let abaixo = "Leva menos de 2 minutos. Você baixa o PDF na hora e recebe uma cópia por e-mail.";
  let fimTexto = "";

  switch (n) {
    case 1:
      assunto = `Seu certificado de ${d.curso} está aqui 🎉`;
      corpo = `<p style="font-size:26px;margin:0 0 6px">🎉</p>
${titulo(`Parabéns${primeiro ? `, ${escapar(primeiro)}` : ""}!`)}
${p(`Você concluiu o curso <strong>${curso}</strong>. Assistiu às aulas, fez as atividades e chegou até o fim. Muita gente começa um curso e para no meio; <strong>você terminou</strong>. Isso mostra dedicação e vontade de crescer.`)}
${miniCertificado(nomeCert, d.curso, d.horas, "Pronto para emitir")}
${p(`O seu certificado já pode ser emitido, com o seu nome e ${d.horas ? `as <strong>${d.horas} horas</strong>` : "a carga horária"} do curso. Falta só um clique.`, ";margin-bottom:4px")}`;
      break;
    case 2:
      assunto = `Chegou o certificado do seu curso de ${d.curso}`;
      corpo = `${titulo(`${ola("o seu", "O seu")} esforço merece ser comprovado`)}
${p(`Você estudou <strong>${horasTxt}</strong> de <strong>${curso}</strong>. Para quem vai contratar, conta o que você consegue <strong>comprovar</strong>. Veja onde o certificado faz diferença:`)}
${listaChecks([
  ["No currículo:", "um curso com certificado vale mais do que escrever “conhecimento em” sem comprovar."],
  ["No LinkedIn:", "você adiciona em “Licenças e certificados”, com o código de validação, e aparece mais para recrutadores."],
  ["Em processos seletivos:", "muitas vagas pedem cursos na área, e você anexa o PDF na inscrição."],
  ["Na entrevista:", "você mostra o documento em vez de só dizer que sabe."],
  ["Na faculdade ou no trabalho:", "pode contar como horas complementares ou de capacitação, conforme as regras de cada lugar."],
])}`;
      break;
    case 3:
      assunto = `Finalmente! O certificado de ${d.curso} já pode ser emitido`;
      corpo = `${titulo(`${ola("veja", "Veja")} como fica o seu certificado`)}
${p(`O seu certificado de <strong>${curso}</strong> já pode ser emitido. Ele sai assim:`, ";margin-bottom:0")}
${certificadoPrevia(nomeCert, d.curso, d.horas)}
${listaChecks([
  ["Nome:", `sai exatamente como está no seu cadastro${nomeCompleto ? ` (${escapar(nomeCompleto)})` : ""}. Confira antes de emitir. Se estiver errado, fale com a gente pelo botão de ajuda no site.`],
  ["Carga horária:", d.horas ? `${d.horas} horas.` : "a do curso."],
  ["Código de validação:", "cada certificado ganha um código único e um QR Code na hora da emissão. Qualquer empresa digita o código na página Validar certificado e confere na hora que ele é verdadeiro."],
])}`;
      break;
    case 4: {
      assunto = `${primeiro ? `${primeiro}, s` : "S"}eu certificado está aqui: veja onde usar`;
      const deps = (d.depoimentos ?? []).slice(0, 2);
      const blocoDeps = deps.length
        ? `<p style="font-size:15px;font-weight:bold;margin:0 0 10px">O que dizem alunos da Tecpro</p>
${deps.map((x) => `<table width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 10px;background:#f4f7fe;border-radius:12px"><tr><td style="padding:14px 18px;font-size:14px;line-height:1.6">“${escapar(x.texto)}”<br><strong style="font-size:13px">${escapar(x.nome)}</strong>${x.detalhe ? `<span style="font-size:13px;color:#64748b"> · ${escapar(x.detalhe)}</span>` : ""}</td></tr></table>`).join("\n")}
`
        : "";
      corpo = `${titulo(`5 lugares para usar o seu certificado`)}
${p(`O seu certificado de <strong>${curso}</strong> já pode ser emitido. Depois de baixar o PDF, use ele aqui:`)}
${blocoDeps}${listaNumeros([
  ["Currículo:", "na parte “Cursos e certificações”, escreva o nome do curso, Tecpro Multi Ensino, a carga horária e o ano."],
  ["LinkedIn:", "em “Adicionar seção &gt; Licenças e certificados”, use a organização Tecpro Multi Ensino e cole o código e o link de validação."],
  ["Inscrições em vagas e estágios:", "anexe o PDF quando o formulário pedir cursos ou comprovantes."],
  ["Faculdade:", "veja se o seu curso aceita como hora complementar."],
  ["No trabalho:", "entregue uma cópia ao RH para registrar a capacitação."],
])}`;
      break;
    }
    case 5: {
      assunto = `Seu certificado de ${d.curso} está liberado: tire suas dúvidas`;
      const faq: string[][] = [
        ["Posso pagar com Pix?", "Sim. O certificado é liberado assim que o pagamento é confirmado, normalmente em poucos minutos."],
        ["E no cartão?", "Sim, à vista ou parcelado. As parcelas e os juros aparecem na tela antes de você confirmar."],
        ["E no boleto?", "Sim. O boleto leva até 3 dias úteis para compensar, e o certificado é liberado depois disso."],
        ["Depois de pagar, como recebo?", "Na área do aluno, você confere o seu nome e clica em emitir. O PDF sai na hora e uma cópia vai para o seu e-mail."],
        ...(data ? [["Até quando posso emitir?", `Até <strong>${data}</strong>. Depois disso, o curso e o seu progresso saem da sua conta. Se você pagar com Pix ou boleto perto dessa data, esperamos até 4 dias pela confirmação do pagamento.`]] : []),
        ["Meu nome está errado. E agora?", "Fale com a gente pelo botão de ajuda no site antes de emitir."],
      ];
      corpo = `${titulo(`${ola("separamos", "Separamos")} as dúvidas mais comuns`)}
${p(`O seu certificado de <strong>${curso}</strong> já pode ser emitido. Veja as respostas:`)}
${faq.map(([q, r]) => `<table width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 10px;border:1px solid #e2e8f0;border-radius:12px"><tr><td style="padding:12px 16px"><p style="margin:0 0 4px;font-size:14px;font-weight:bold;color:#011749">${q}</p><p style="margin:0;font-size:14px;line-height:1.55;color:#475569">${r}</p></td></tr></table>`).join("\n")}`;
      break;
    }
    case 6: {
      assunto = "Chegou o seu certificado, e os próximos podem sair mais em conta";
      const pr = d.precos ?? { individual: 3790, essencial: 8990, profissional: 12990 };
      const linhas: [string, number, number, string | null][] = [
        ["Individual", 1, pr.individual, null],
        ["Pacote Essencial", 3, pr.essencial, null],
        ["Pacote Profissional", 5, pr.profissional, "Melhor custo-benefício"],
      ];
      corpo = `${titulo(`${ola("vai", "Vai")} fazer outros cursos grátis?`)}
${p(`O seu certificado de <strong>${curso}</strong> já pode ser emitido. Se você pretende fazer outros cursos grátis da Tecpro, os pacotes saem mais em conta:`)}
${linhas.map(([nome, q, c, selo]) => `<table width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 10px;border:${selo ? "2px solid #FFA500" : "1px solid #e2e8f0"};border-radius:12px${selo ? ";background:#fff7ed" : ""}"><tr>
<td style="padding:14px 16px"><p style="margin:0;font-size:15px;font-weight:bold;color:#011749">${nome}${selo ? ` <span style="display:inline-block;margin-left:4px;background:#FFA500;color:#011749;font-size:11px;padding:2px 8px;border-radius:999px">${selo}</span>` : ""}</p><p style="margin:2px 0 0;font-size:13px;color:#64748b">${q} certificado${q > 1 ? "s" : ""}${q > 1 ? ` · ${reais(Math.round(c / q))} cada` : ""}</p></td>
<td align="right" style="padding:14px 16px;font-size:18px;font-weight:bold;color:#011749;white-space:nowrap">${reais(c)}</td></tr></table>`).join("\n")}
${p(`Você usa 1 agora em ${curso}, e os outros ficam guardados na sua conta para os próximos cursos grátis que você concluir.`, ";margin-top:8px;margin-bottom:4px")}`;
      abaixo = "Na tela do certificado você escolhe a opção e paga por Pix, cartão ou boleto.";
      break;
    }
    case 7:
      assunto = `Faltam ${faltam} dias: seu certificado de ${d.curso} está aqui até ${data}`;
      corpo = `${etiqueta(`FALTAM ${faltam} DIAS`)}
${titulo(`${ola(`faltam ${faltam} dias`, `Faltam ${faltam} dias`)}`)}
${p(`O curso <strong>${curso}</strong> e todo o seu progresso ficam disponíveis até <strong>${data}</strong>. Se o certificado não for emitido até lá, o curso sai da sua conta e as aulas feitas são apagadas. Para ter o certificado depois, seria preciso se matricular de novo e refazer o curso desde a primeira aula.`)}
${miniCertificado(nomeCert, d.curso, d.horas, "Pronto para emitir")}
${p(`Emitindo agora, você fica com o certificado, o curso e o seu progresso <strong>para sempre</strong>.`, ";margin-bottom:4px")}`;
      rotulo = "Emitir meu certificado agora";
      break;
    default:
      assunto = `Último aviso: emita seu certificado de ${d.curso} até ${data}`;
      corpo = `${etiqueta("ÚLTIMO AVISO")}
${titulo(`${ola(`faltam ${faltam} dias`, `Faltam ${faltam} dias`)}`)}
${p(`Você concluiu o curso <strong>${curso}</strong>, mas o seu certificado <strong>ainda não foi emitido</strong>.`)}
<table width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 6px;background:#fef2f2;border:1px solid #fecaca;border-radius:12px"><tr><td style="padding:14px 18px;font-size:14px;line-height:1.6">
O curso e todo o seu progresso ficam disponíveis só até <strong>${data}</strong>. Depois disso, o curso sai da sua conta, <strong>as aulas feitas são apagadas</strong> e, para ter o certificado, seria preciso <strong>refazer o curso inteiro</strong>.
</td></tr></table>
${miniCertificado(nomeCert, d.curso, d.horas, "Última chance de emitir")}`;
      rotulo = "Emitir meu certificado agora";
      fimTexto = "Este é o último e-mail que vamos mandar sobre este certificado.";
  }

  const html = `${topo}
<tr><td style="padding:28px">
${corpo}
${quadroData(d.curso, data)}<p style="margin:24px 0 10px;text-align:center">${botaoLaranja(d.link, rotulo)}</p>
<p style="font-size:13px;line-height:1.5;margin:0 0 22px;color:#64748b;text-align:center">${abaixo}</p>
${fimTexto ? `<table width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 18px;background:#fff7ed;border:1px solid #fed7aa;border-radius:12px"><tr><td style="padding:14px 18px;font-size:14px;line-height:1.6"><strong>${fimTexto}</strong></td></tr></table>\n` : ""}<p style="font-size:14px;line-height:1.6;margin:0 0 16px;color:#475569">Tem alguma dúvida? Fale com a gente pelo botão de ajuda no site.</p>
<p style="font-size:13px;color:#64748b;margin:0">Um abraço,<br>Equipe Tecpro Multi Ensino</p>
</td></tr>${fim(rodapeSair(d.linkSair))}`;

  const texto = [
    tirarTags(corpo.replace(/<\/(p|tr|table)>/g, "\n").replace(/<br>/g, "\n")).split("\n").map((l) => l.trim()).filter(Boolean).join("\n"), ``,
    ...textoData(d.curso, data),
    `${rotulo}: ${d.link}`, ``,
    ...(fimTexto ? [fimTexto, ``] : []),
    `Equipe Tecpro Multi Ensino`, ``,
    `Não quer mais receber lembretes? ${d.linkSair}`,
  ].join("\n");
  return { assunto, html, texto };
}

/** Certificado emitido: vai em PDF anexo, com link permanente para baixar de novo e para validar. */
export function emailCertificadoEmitido(d: {
  nome: string; curso: string; horas: number; codigo: string; emitidoEm: string; linkPdf: string; linkValidar: string;
}) {
  const nomeCompleto = d.nome.trim().replace(/\s+/g, " ");
  const primeiro = nomeCompleto.split(" ")[0] || "";
  const data = new Date(d.emitidoEm).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
  const assunto = `Seu certificado de ${d.curso} chegou 🎓`;
  const linha = (rotulo: string, valor: string) =>
    `<tr><td style="padding:6px 0;font-size:13px;color:#64748b;width:130px">${rotulo}</td><td style="padding:6px 0;font-size:14px;font-weight:bold;color:#011749">${valor}</td></tr>`;
  const html = `${topo}
<tr><td style="padding:28px">
<p style="font-size:26px;margin:0 0 6px">🎓</p>
<p style="font-size:20px;font-weight:bold;margin:0 0 12px">Parabéns${primeiro ? `, ${escapar(primeiro)}` : ""}! Seu certificado está aqui.</p>
<p style="font-size:15px;line-height:1.6;margin:0 0 4px">O seu certificado de <strong>${escapar(d.curso)}</strong> foi emitido. <strong>O PDF está anexado a este e-mail</strong>: guarde esta mensagem, assim ele fica sempre com você.</p>
${miniCertificado(nomeCompleto, d.curso, d.horas, "Emitido ✓")}
<table width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px;background:#f4f7fe;border-radius:12px"><tr><td style="padding:12px 18px">
<table width="100%" cellpadding="0" cellspacing="0">
${linha("Código", `<span style="font-family:'Courier New',monospace">${escapar(d.codigo)}</span>`)}
${linha("Emitido em", data)}
${d.horas ? linha("Carga horária", `${d.horas} horas`) : ""}
</table></td></tr></table>
<p style="margin:0 0 12px;text-align:center">${botaoLaranja(d.linkPdf, "Baixar certificado (PDF)")}</p>
<p style="margin:0 0 24px;text-align:center;font-size:14px"><a href="${escapar(d.linkValidar)}" style="color:#1d4ed8;font-weight:bold">Ver página de validação</a></p>
<p style="font-size:15px;font-weight:bold;margin:0 0 8px">Dica: coloque no LinkedIn</p>
<p style="font-size:14px;line-height:1.6;margin:0 0 20px;color:#475569">No seu perfil, vá em <em>Adicionar seção &gt; Licenças e certificados</em>. Em organização, escreva <strong>Tecpro Multi Ensino</strong>; em código da credencial, <strong>${escapar(d.codigo)}</strong>; e em URL da credencial, cole o link de validação: <span style="word-break:break-all">${escapar(d.linkValidar)}</span></p>
<p style="font-size:14px;line-height:1.6;margin:0 0 16px;color:#475569">Qualquer empresa pode conferir que o certificado é verdadeiro pelo QR Code ou pelo link de validação.</p>
<p style="font-size:13px;color:#64748b;margin:0">Sucesso na sua caminhada!<br>Equipe Tecpro Multi Ensino</p>
</td></tr>${fim()}`;
  const texto = [
    `Parabéns${primeiro ? `, ${primeiro}` : ""}! Seu certificado está aqui.`, ``,
    `O seu certificado de ${d.curso} foi emitido. O PDF está anexado a este e-mail: guarde esta mensagem.`, ``,
    `Código: ${d.codigo}`, `Emitido em: ${data}`, ...(d.horas ? [`Carga horária: ${d.horas} horas`] : []), ``,
    `Baixar certificado (PDF): ${d.linkPdf}`,
    `Página de validação: ${d.linkValidar}`, ``,
    `Dica: no LinkedIn, vá em Licenças e certificados, use a organização Tecpro Multi Ensino, o código ${d.codigo} e o link de validação acima.`, ``,
    `Equipe Tecpro Multi Ensino`,
  ].join("\n");
  return { assunto, html, texto };
}
