import "server-only";
import { anotarEmail, anotarEmailsEnviados, marcarEmailCancelado, type TipoEmail } from "./dados/emails";
import { marcarLinksDoEmail } from "./origem";
import { emailEntregavel } from "./validacao";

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

export interface EmailDoLote {
  para: string; assunto: string; html: string; texto: string; cabecalhos?: Record<string, string>;
  tipo?: TipoEmail; curso?: string | null; campanha?: string;
}

/**
 * Manda vários e-mails de uma vez (até 100 por chamada ao Resend), sem anexo e sem agendamento.
 * Um envio por vez fica preso no limite do Resend (2 chamadas por segundo); em lote, 300 e-mails saem em poucos segundos.
 * Devolve, na mesma ordem, o id do Resend de cada e-mail ou o erro dele.
 * Endereço escrito errado nem vai para o lote: um só fazia o Resend recusar os outros 99 (HTTP 422).
 * Se mesmo assim um lote for recusado por causa de um e-mail, ele é dividido ao meio até isolar o problema.
 * Outras falhas mandam aquele lote um por um. Tudo até `prazo` (horário em ms).
 */
export async function enviarEmailsEmLote(lista: EmailDoLote[], prazo = Infinity): Promise<({ id: string | null } | { erro: string } | null)[]> {
  if (!CHAVE) throw new Error("RESEND_API_KEY não configurada na Vercel: e-mail não enviado");
  const out: ({ id: string | null } | { erro: string } | null)[] = lista.map(() => null);
  const bons: number[] = [];
  lista.forEach((e, i) => {
    if (emailEntregavel(e.para)) bons.push(i);
    else out[i] = { erro: "Endereço de e-mail escrito errado: não dá para enviar." };
  });
  // Cada lote é uma lista de posições em `lista`.
  const lotes: number[][] = [];
  for (let i = 0; i < bons.length; i += 100) lotes.push(bons.slice(i, i + 100));
  while (lotes.length) {
    if (Date.now() > prazo) break;
    const lote = lotes.shift()!;
    const corpo = lote.map((i) => {
      const e = lista[i];
      const campanha = e.campanha ?? (e.tipo ? CAMPANHA_DO_TIPO[e.tipo] : undefined);
      return {
        from: REMETENTE, to: [e.para], subject: e.assunto, html: campanha ? marcarLinksDoEmail(e.html, campanha) : e.html, text: e.texto,
        ...(e.cabecalhos ? { headers: e.cabecalhos } : {}),
      };
    });
    let ids: (string | null)[] | null = null;
    let falha = "";
    let recusado = false;
    try {
      const resp = await fetch("https://api.resend.com/emails/batch", {
        method: "POST",
        headers: { Authorization: `Bearer ${CHAVE}`, "Content-Type": "application/json" },
        body: JSON.stringify(corpo),
        cache: "no-store",
      });
      if (resp.ok) {
        const r = (await resp.json().catch(() => null)) as { data?: { id?: string }[] } | null;
        ids = lote.map((_, j) => r?.data?.[j]?.id ?? null);
      } else {
        recusado = resp.status === 422;
        falha = `HTTP ${resp.status}: ${(await resp.text()).slice(0, 200)}`;
      }
    } catch (err) {
      falha = (err as Error).message;
    }
    if (ids) {
      const certos = ids;
      lote.forEach((i, j) => { out[i] = { id: certos[j] }; });
      await anotarEmailsEnviados(lote.map((i, j) => {
        const e = lista[i];
        return { resendId: certos[j], para: e.para, tipo: e.tipo ?? "outro", assunto: e.assunto, curso: e.curso };
      }));
      // Respeita o limite do Resend entre uma chamada e outra.
      await new Promise((ok) => setTimeout(ok, 600));
      continue;
    }
    if (recusado && lote.length > 1) {
      console.warn("[email] lote recusado, dividindo ao meio:", falha);
      const meio = Math.ceil(lote.length / 2);
      lotes.unshift(lote.slice(0, meio), lote.slice(meio));
      await new Promise((ok) => setTimeout(ok, 600));
      continue;
    }
    console.error("[email] lote recusado, mandando um por um:", falha);
    for (const i of lote) {
      if (Date.now() > prazo) break;
      const comecou = Date.now();
      try {
        out[i] = { id: await enviarEmail(lista[i]) };
      } catch (err) {
        out[i] = { erro: (err as Error).message };
      }
      await new Promise((ok) => setTimeout(ok, Math.max(0, 550 - (Date.now() - comecou))));
    }
  }
  return out;
}

/** Nome do e-mail nos links, quando quem envia não diz (lembretes dizem a etapa: "lembrete-1"...). */
const CAMPANHA_DO_TIPO: Partial<Record<TipoEmail, string>> = {
  boas_vindas: "boas-vindas",
  lembrete: "lembrete-1",
  nunca_comecou: "nunca-comecou-1",
  proximo_curso: "proximo-curso-1",
  cert_parabens: "certificado-parabens",
  cert_convite: "certificado-convite",
  cert_ultimo: "certificado-ultimo-aviso",
  cert_prazo: "certificado-prazo-final",
  cert_previa: "certificado-3", cert_duvidas: "certificado-5", cert_pacotes: "certificado-6", cert_ultimo_aviso: "certificado-8",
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
 * Lembrete para quem parou de estudar no meio do curso: sequência de 6 e-mails (padrão 1, 3, 5, 7, 9 e 25 dias
 * sem estudar), cada um com um motivo novo, a barra de progresso e a próxima aula. O botão leva direto para a
 * aula que falta. Nenhum fala em prazo: o acesso a curso não concluído não vence.
 */
export function emailLembrete(d: {
  nome: string; curso: string; pct: number; feitas: number; total: number; dias: number; etapa: number;
  proximaAula?: string | null; linkContinuar: string; linkSair: string;
}) {
  const primeiro = d.nome.trim().split(/\s+/)[0] || "";
  const ola = primeiro ? `Olá, ${primeiro}!` : "Olá!";
  const voc = (resto: string) => (primeiro ? `${primeiro}, ${resto}` : resto.charAt(0).toUpperCase() + resto.slice(1));
  const curso = `<strong>${escapar(d.curso)}</strong>`;
  const faltam = Math.max(d.total - d.feitas, 1);
  const faltamTxt = `${faltam} ${faltam === 1 ? "aula" : "aulas"}`;
  const diasTxt = d.dias === 1 ? "ontem" : `há ${d.dias} dias`;
  const proxima = d.proximaAula?.trim() || "";
  const proximaHtml = proxima ? `<strong>“${escapar(proxima)}”</strong>` : "a próxima aula";
  // Ritmo sugerido no 5º e-mail: 1 aula por dia (ou 2/3 em curso grande) e a data em que a pessoa termina.
  const ritmo = faltam <= 15 ? 1 : faltam <= 40 ? 2 : 3;
  const terminaEm = new Date(Date.now() + Math.ceil(faltam / ritmo) * 86_400_000)
    .toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", day: "numeric", month: "long" });

  const variacoes: { assunto: string; paragrafos: string[]; lista?: string[]; depois?: string[]; botao: string; dica: string }[] = [
    {
      assunto: voc(`sua próxima aula de ${d.curso} já está pronta`),
      paragrafos: [
        `Você parou de estudar ${curso} ${diasTxt}, e a sua próxima aula já está esperando por você: ${proximaHtml}.`,
        `Quem estuda um pouquinho todo dia aprende mais e chega ao fim do curso. Que tal assistir hoje e não perder o ritmo?`,
      ],
      botao: "Assistir à próxima aula",
      dica: "Dica: deixe o curso aberto no celular. Na fila, no ônibus ou no intervalo do trabalho já dá para assistir a uma aula.",
    },
    {
      assunto: `Você já fez ${d.pct}% de ${d.curso}. Bora continuar?`,
      paragrafos: [
        `Você já concluiu ${d.feitas} ${d.feitas === 1 ? "aula" : "aulas"} de ${curso}. Isso mostra que você é capaz, e o que você aprendeu até aqui continua valendo.`,
        `Quem termina um curso sai na frente: tem mais confiança, mais conhecimento para mostrar e mais chances no mercado de trabalho. Faltam só ${faltamTxt}!`,
      ],
      botao: "Continuar de onde parei",
      dica: "Ao concluir todas as aulas, você pode emitir o seu certificado na área do aluno.",
    },
    {
      assunto: voc(`15 minutinhos hoje e você avança em ${d.curso}`),
      paragrafos: [
        `Sabemos que a rotina é corrida. Por isso, separamos 3 dicas simples para você voltar a estudar ${curso} sem complicação:`,
      ],
      lista: [
        `<strong>Escolha um horário fixo</strong>: depois do almoço, antes de dormir ou no caminho para o trabalho.`,
        `<strong>Comece pequeno</strong>: uma aula por dia já é um ótimo ritmo.`,
        `<strong>Use o celular</strong>: as aulas funcionam no celular e no computador, onde você estiver.`,
      ],
      depois: [`Hoje, a sua aula é ${proximaHtml}. Bora?`],
      botao: "Começar meus 15 minutos",
      dica: "",
    },
    {
      assunto: `${d.curso}: o seu progresso continua salvo`,
      paragrafos: [
        `Faz uma semana que você não estuda ${curso}, mas não se preocupe: tudo o que você já fez continua salvo.`,
        `Você não precisa recomeçar do zero. É só clicar no botão abaixo e você cai direto em ${proximaHtml}, exatamente de onde parou.`,
      ],
      botao: "Voltar para a minha aula",
      dica: "Teve alguma dificuldade para assistir ou fazer a prova? Abra a aula e toque no botão de suporte, no canto da tela.",
    },
    {
      assunto: voc(`faltam ${faltamTxt} para você terminar ${d.curso}`),
      paragrafos: [
        `Você está mais perto do fim do que imagina. Faltam ${faltamTxt} para concluir ${curso}.`,
        `Fazendo ${ritmo === 1 ? "1 aula" : `${ritmo} aulas`} por dia, você termina até <strong>${escapar(terminaEm)}</strong>. Imagine a satisfação de dizer “eu terminei o curso”!`,
      ],
      botao: "Quero terminar o curso",
      dica: "Quem conclui um curso pode emitir o certificado e colocar no currículo. Esse objetivo está ao seu alcance.",
    },
    {
      assunto: voc(`ainda dá tempo de terminar ${d.curso}`),
      paragrafos: [
        `Faz ${d.dias} dias que você não estuda ${curso}. Este é o último lembrete que vamos mandar sobre este curso.`,
        `Lembra por que você começou? Esse objetivo continua aí, e o seu progresso também: ${d.pct}% já feito. Volte hoje, mesmo que seja por uma aula só, e você continua exatamente de onde parou.`,
      ],
      botao: "Voltar a estudar hoje",
      dica: "Torcemos por você! Se precisar de ajuda, abra a aula e toque no botão de suporte, no canto da tela.",
    },
  ];
  const v = variacoes[Math.min(Math.max(d.etapa, 1), variacoes.length) - 1];
  const barra = Math.min(Math.max(d.pct, 3), 100);
  const progresso = `<table width="100%" cellpadding="0" cellspacing="0" style="margin:20px 0 8px;background:#f4f7fe;border-radius:12px"><tr><td style="padding:16px 18px">
<p style="font-size:13px;color:#475569;margin:0 0 8px">Seu progresso em <strong style="color:#011749">${escapar(d.curso)}</strong></p>
<table width="100%" cellpadding="0" cellspacing="0" style="background:#dbe3f4;border-radius:999px"><tr><td width="${barra}%" style="background:#FFA500;border-radius:999px;height:12px;font-size:0;line-height:0">&nbsp;</td><td style="font-size:0;line-height:0">&nbsp;</td></tr></table>
<p style="font-size:14px;margin:8px 0 0"><strong>${d.pct}% concluído</strong> <span style="color:#64748b">· ${d.feitas} de ${d.total} aulas</span></p>
${proxima ? `<p style="font-size:14px;margin:8px 0 0;color:#475569">Próxima aula: <strong style="color:#011749">${escapar(proxima)}</strong></p>` : ""}
</td></tr></table>`;
  const html = moldura({
    ola, paragrafos: v.paragrafos, meio: (v.lista ? listaEmail(v.lista) : "") + progresso, depois: v.depois,
    botao: v.botao, link: d.linkContinuar, dica: v.dica, linkSair: d.linkSair,
    motivo: "Você recebeu este e-mail porque está matriculado em um curso da Tecpro Multi Ensino.",
  });
  const texto = [
    ola, ``,
    ...v.paragrafos.map(semTagsTexto).flatMap((p) => [p, ``]),
    ...(v.lista ? [...v.lista.map((i) => `- ${semTagsTexto(i)}`), ``] : []),
    `Seu progresso: ${d.pct}% (${d.feitas} de ${d.total} aulas).${proxima ? ` Próxima aula: ${proxima}.` : ""}`, ``,
    ...(v.depois ?? []).map(semTagsTexto).flatMap((p) => [p, ``]),
    `${v.botao}: ${d.linkContinuar}`, ``,
    ...(v.dica ? [semTagsTexto(v.dica), ``] : []),
    `Bons estudos!`, `Equipe Tecpro Multi Ensino`, ``,
    `Não quer mais receber lembretes de estudo? ${d.linkSair}`,
  ].join("\n");
  return { assunto: v.assunto, html, texto };
}

/** Moldura comum dos e-mails de lembrete (topo azul, botão laranja, link para sair da lista no rodapé). */
function moldura(d: { ola: string; paragrafos: string[]; meio?: string; depois?: string[]; botao: string; link: string; dica: string; linkSair: string; motivo: string }) {
  return `<!doctype html><html lang="pt-BR"><body style="margin:0;background:#f4f7fe;font-family:Arial,Helvetica,sans-serif;color:#011749">
<table width="100%" cellpadding="0" cellspacing="0" style="padding:32px 16px"><tr><td align="center">
<table width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:16px;overflow:hidden">
<tr><td style="background:#011749;padding:20px 28px;color:#ffffff;font-size:20px;font-weight:bold">TECPRO <span style="color:#FFA500">Multi Ensino</span></td></tr>
<tr><td style="padding:28px">
<p style="font-size:18px;font-weight:bold;margin:0 0 12px">${escapar(d.ola)}</p>
${d.paragrafos.map((p) => `<p style="font-size:15px;line-height:1.6;margin:0 0 12px">${p}</p>`).join("\n")}
${d.meio ?? ""}
${(d.depois ?? []).map((p) => `<p style="font-size:15px;line-height:1.6;margin:0 0 12px">${p}</p>`).join("\n")}
<p style="margin:24px 0"><a href="${escapar(d.link)}" style="display:inline-block;background:#FFA500;color:#011749;text-decoration:none;font-weight:bold;padding:14px 28px;border-radius:999px;font-size:16px">${escapar(d.botao)}</a></p>
${d.dica ? `<p style="font-size:14px;line-height:1.6;margin:0 0 20px;color:#475569">${d.dica}</p>` : ""}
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

/** Lista (com marcadores ou números) no corpo dos e-mails de lembrete. */
function listaEmail(itens: string[], numerada = false) {
  const tag = numerada ? "ol" : "ul";
  return `<${tag} style="font-size:15px;line-height:1.6;margin:0 0 14px;padding-left:22px">${itens.map((i) => `<li style="margin:0 0 4px">${i}</li>`).join("")}</${tag}>`;
}

/**
 * Matriculado que ainda não abriu nenhuma aula do curso: sequência de 8 e-mails, cada um com um motivo novo.
 * Nenhum fala em prazo: o acesso a curso não concluído não vence.
 */
export function emailNuncaComecou(d: {
  nome: string; curso: string; etapa: number; link: string; linkCatalogo: string; linkSair: string;
  /** Títulos das aulas, em ordem (podem faltar: aí o texto fica sem os nomes) */
  aulas: string[]; horas: number; gratuito: boolean;
}) {
  const primeiro = d.nome.trim().split(/\s+/)[0] || "";
  const ola = primeiro ? `Olá, ${primeiro}!` : "Olá!";
  const voce = (t: string) => (primeiro ? `${primeiro}, ${t.charAt(0).toLowerCase()}${t.slice(1)}` : t);
  const c = `<strong>${escapar(d.curso)}</strong>`;
  const titulos = d.aulas.filter(Boolean);
  const total = d.aulas.length;
  const aula1 = titulos[0] ?? "";
  const aspas = (t: string) => `"${escapar(t)}"`;
  const nAulas = (n: number) => `${n} ${n === 1 ? "aula" : "aulas"}`;
  const nDias = (n: number) => `${n} ${n === 1 ? "dia" : "dias"}`;
  const horas = d.horas > 0 ? `${d.horas} horas` : "";

  type Variacao = { assunto: string; paragrafos: string[]; lista?: string[]; numerada?: boolean; depois?: string[]; botao: string };
  const variacoes: Variacao[] = [
    {
      assunto: `Seu curso de ${d.curso} já está liberado`,
      paragrafos: [`Seu curso ${c} já está liberado e esperando por você.`, `Entrar é simples:`],
      lista: ["Toque no botão abaixo.", "Digite este mesmo e-mail.", "Se não lembrar a senha, o site manda um link de acesso na hora."],
      numerada: true,
      depois: [`Seu progresso fica salvo, e você continua de onde parou.`],
      botao: "Assistir à 1ª aula",
    },
    aula1
      ? {
          assunto: voce(`A 1ª aula se chama "${aula1}"`),
          paragrafos: [
            `A primeira aula de ${c} é ${aspas(aula1)}. É por ela que tudo começa.`,
            titulos.length >= 3
              ? `Depois dela vêm ${aspas(titulos[1])} e ${aspas(titulos[2])}. Uma aula por vez, no seu ritmo.`
              : `Uma aula por vez, no seu ritmo.`,
          ],
          botao: "Ver a 1ª aula",
        }
      : {
          assunto: voce(`A 1ª aula de ${d.curso} está te esperando`),
          paragrafos: [`A primeira aula de ${c} está pronta para você. É por ela que tudo começa.`, `Uma aula por vez, no seu ritmo.`],
          botao: "Ver a 1ª aula",
        },
    {
      assunto: "Dá para estudar pelo celular, sim",
      paragrafos: [
        `Muita gente acha que precisa de computador para fazer o curso. Não precisa.`,
        `As aulas de ${c} são em vídeo e funcionam no celular. Dá para assistir no ônibus, na fila ou antes de dormir. Se parar no meio, o site lembra onde você estava.`,
      ],
      botao: "Abrir no celular",
    },
    total > 1
      ? {
          assunto: `Seu plano para terminar ${d.curso}`,
          paragrafos: [`Montamos um plano simples para você:`],
          lista: [
            `<strong>1 aula por dia</strong>: você termina as ${nAulas(total)} em ${nDias(total)}.`,
            `<strong>2 aulas por dia</strong>: termina em ${nDias(Math.ceil(total / 2))}.`,
          ],
          depois: [`Escolha um horário fixo, como depois do almoço, e comece hoje pela 1ª aula.`],
          botao: "Começar meu plano hoje",
        }
      : {
          assunto: `Seu plano para terminar ${d.curso}`,
          paragrafos: [`Escolha um horário fixo, como depois do almoço, e comece hoje pela 1ª aula de ${c}.`],
          botao: "Começar meu plano hoje",
        },
    {
      assunto: "Teve algum problema para entrar?",
      paragrafos: [`Vimos que você ainda não abriu nenhuma aula de ${c}. Às vezes é só um problema para entrar.`],
      lista: [
        `<strong>Esqueceu a senha?</strong> Na tela de entrar, peça o link de acesso. Ele chega neste e-mail na hora.`,
        `<strong>O vídeo não abre?</strong> Tente outro navegador, como o Chrome, ou o celular.`,
        `<strong>Não conseguiu entrar?</strong> No site, toque em "Relatar problema", no canto da tela, e a gente te ajuda.`,
      ],
      botao: "Tentar entrar de novo",
    },
    {
      assunto: `O que você vai saber no fim de ${d.curso}`,
      paragrafos: [titulos.length ? `Olha o que tem no seu curso ${c}:` : `Seu curso ${c} tem ${nAulas(total || 1)} esperando por você.`],
      lista: titulos.length
        ? [...titulos.slice(0, 3).map(escapar), ...(total > 3 ? [`… e mais ${nAulas(total - 3)}`] : [])]
        : undefined,
      depois: [
        [
          horas ? `São ${horas} de conteúdo.` : "",
          d.gratuito
            ? `Ao concluir${total ? ` as ${nAulas(total)}` : ""}, você tem a opção de emitir o certificado${horas ? ` de ${horas}` : ""} na área do aluno.`
            : `Ao concluir, o certificado${horas ? ` de ${horas}` : ""} já está incluído.`,
        ].filter(Boolean).join(" "),
      ],
      botao: "Começar agora",
    },
    {
      assunto: "Esse curso ainda é o certo para você?",
      paragrafos: [
        `Você se matriculou em ${c} e ainda não começou. Tudo bem, acontece.`,
        `Se este curso ainda é o que você quer, ele continua liberado. Se mudou de ideia, temos outros cursos grátis em várias áreas. Você pode escolher outro e começar hoje mesmo.`,
      ],
      botao: `Voltar para ${d.curso}`,
    },
    {
      assunto: `Vamos parar de te lembrar de ${d.curso}`,
      paragrafos: [
        `Este é o último lembrete sobre o curso ${c}. Não queremos lotar sua caixa de e-mails.`,
        `Seu acesso continua liberado. Quando quiser começar, é só entrar com este e-mail.`,
      ],
      botao: "Começar quando eu quiser",
    },
  ];
  const etapa = Math.min(Math.max(d.etapa, 1), variacoes.length);
  const v = variacoes[etapa - 1];
  const catalogo = etapa === 7;
  // E-mails 1 e 5 já explicam como entrar no próprio texto: sem a dica repetida embaixo do botão.
  const dica = catalogo
    ? `<a href="${escapar(d.linkCatalogo)}" style="color:#011749;font-weight:bold">Ver outros cursos grátis</a>`
    : etapa === 1 || etapa === 5 ? "" : "Para entrar, use este mesmo e-mail. Se não lembrar a senha, o site manda um link de acesso na hora.";
  const linhasLista = (v.lista ?? []).map((t, i) => `${v.numerada ? `${i + 1}.` : "-"} ${semTagsTexto(t)}`);
  const paragrafosTexto = [...v.paragrafos, ...(linhasLista.length ? [linhasLista.join("\n")] : []), ...(v.depois ?? [])];
  let texto = textoSimples(ola, paragrafosTexto, v.botao, d.link, d.linkSair);
  if (catalogo) texto = texto.replace(`${v.botao}: ${d.link}`, `${v.botao}: ${d.link}\n\nVer outros cursos grátis: ${d.linkCatalogo}`);
  return {
    assunto: v.assunto,
    texto,
    html: moldura({
      ola, paragrafos: v.paragrafos, meio: v.lista ? listaEmail(v.lista, v.numerada) : undefined, depois: v.depois,
      botao: v.botao, link: d.link, linkSair: d.linkSair, dica,
      motivo: "Você recebeu este e-mail porque está matriculado em um curso da Tecpro Multi Ensino.",
    }),
  };
}

/** Curso indicado no e-mail "Próximo curso". */
export interface CursoIndicado {
  nome: string;
  link: string;
  capaUrl: string | null;
  horas: number;
  gratuito: boolean;
  resumo: string;
  area: string;
}

/** Nomes curtos dos 3 e-mails "Próximo curso" (painel). */
export const TEMAS_PROXIMO_CURSO = ["Seu próximo curso", "Mais um no currículo", "Novidades para você"];

/**
 * Quem concluiu um curso e emitiu o certificado (pedido do dono, 2026-12-17): 3 e-mails (2, 15 e 30 dias depois)
 * indicando cursos da mesma área, para a pessoa voltar à escola. Não fala em preço nem promete emprego.
 */
export function emailProximoCurso(d: {
  nome: string; cursoFeito: string; area: string; etapa: number; cursos: CursoIndicado[]; linkArea: string; linkSair: string;
}) {
  const primeiro = d.nome.trim().split(/\s+/)[0] || "";
  const ola = primeiro ? `Olá, ${primeiro}!` : "Olá!";
  const c = `<strong>${escapar(d.cursoFeito)}</strong>`;
  // Quando a área não tem cursos suficientes, entram cursos de outras áreas: aí o texto não fala em área.
  const daArea = d.cursos.every((k) => k.area === d.area);
  const area = daArea ? `cursos de <strong>${escapar(d.area)}</strong>` : "cursos";
  type Variacao = { assunto: string; paragrafos: string[]; depois: string; botao: string };
  const variacoes: Variacao[] = [
    {
      assunto: primeiro ? `${primeiro}, qual vai ser o seu próximo curso?` : "Qual vai ser o seu próximo curso?",
      paragrafos: [
        `Parabéns mais uma vez pelo certificado de ${c}! Você estudou até o fim, e isso é para poucos.`,
        `Quem termina um curso costuma aproveitar o embalo para começar o próximo. Separamos estes ${area} que combinam com o que você acabou de estudar:`,
      ],
      depois: "É o mesmo jeito de estudar que você já conhece: pelo celular ou computador, no seu ritmo.",
      botao: `Ver cursos de ${d.area}`,
    },
    {
      assunto: "Que tal mais um certificado no seu currículo?",
      paragrafos: [
        `Faz duas semanas que você concluiu ${c}. Cada curso concluído é mais um conhecimento para mostrar no seu currículo.`,
        `Estes ${area} são um bom próximo passo:`,
      ],
      depois: "Para entrar, use este mesmo e-mail. Seu acesso e seus certificados continuam guardados na sua conta.",
      botao: `Ver cursos de ${d.area}`,
    },
    {
      assunto: primeiro ? `${primeiro}, separamos novos cursos para você` : "Separamos novos cursos para você",
      paragrafos: [
        `Já faz um mês que você concluiu ${c}. Você mostrou que consegue ir até o fim, então por que não continuar?`,
        `Separamos mais estes ${area} para você:`,
      ],
      depois: "Escolha um, comece pela 1ª aula e vá no seu ritmo.",
      botao: "Ver todos os cursos",
    },
  ];
  const etapa = Math.min(Math.max(d.etapa, 1), variacoes.length);
  const v = variacoes[etapa - 1];
  const cartoes = d.cursos.map((k) => {
    const detalhe = [k.gratuito ? "Curso gratuito" : "", k.horas ? `${k.horas} horas` : ""].filter(Boolean).join(" · ");
    const resumo = k.resumo.length > 170 ? `${k.resumo.slice(0, 167).trimEnd()}...` : k.resumo;
    const capa = k.capaUrl
      ? `<img src="${escapar(k.capaUrl)}" width="72" height="72" alt="" style="display:block;width:72px;height:72px;border-radius:12px;object-fit:cover;background:#011749">`
      : `<div style="width:72px;height:72px;border-radius:12px;background:#011749"></div>`;
    return `<tr><td style="padding:0 0 12px"><a href="${escapar(k.link)}" style="text-decoration:none;color:#011749;display:block">
<table width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e2e8f0;border-radius:14px"><tr>
<td width="88" style="padding:12px 0 12px 12px;vertical-align:top">${capa}</td>
<td style="padding:12px;vertical-align:top">
<p style="margin:0;font-size:16px;font-weight:bold;color:#011749">${escapar(k.nome)}</p>
${detalhe ? `<p style="margin:3px 0 0;font-size:12px;font-weight:bold;color:#c2410c">${escapar(detalhe)}</p>` : ""}
${resumo ? `<p style="margin:5px 0 0;font-size:13px;line-height:1.45;color:#475569">${escapar(resumo)}</p>` : ""}
<p style="margin:6px 0 0;font-size:13px;font-weight:bold;color:#011749;text-decoration:underline">Conhecer o curso</p>
</td></tr></table></a></td></tr>`;
  }).join("\n");
  const meio = `<table width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 8px">${cartoes}</table>`;
  const linkBotao = etapa === 3 ? d.linkArea.replace(/\?.*$/, "") : d.linkArea;
  const texto = [ola, "", ...v.paragrafos.map(semTagsTexto), "",
    ...d.cursos.flatMap((k) => [`- ${k.nome}${k.horas ? ` (${k.horas} horas)` : ""}: ${k.link}`]), "",
    semTagsTexto(v.depois), "", `${v.botao}: ${linkBotao}`, "", "Bons estudos!", "Equipe Tecpro Multi Ensino", "",
    `Não quer mais receber estes e-mails? ${d.linkSair}`].join("\n");
  return {
    assunto: v.assunto,
    texto,
    html: moldura({
      ola, paragrafos: v.paragrafos, meio, depois: [v.depois], botao: v.botao, link: linkBotao, linkSair: d.linkSair, dica: "",
      motivo: "Você recebeu este e-mail porque concluiu um curso na Tecpro Multi Ensino.",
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
const fim = (extra = "") => `</td></tr></table>${extra}</td></tr></table></body></html>`;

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
  /** Quantas aulas o curso tem (e-mail 3 fala do verso com o conteúdo). */
  aulas?: number;
  /** Desconto dos e-mails 5 a 8 (preço final do Certificado Individual, em centavos). null = sem desconto. */
  oferta?: { precoCentavos: number } | null;
}

/** Assunto e tema de cada e-mail, na ordem (o painel mostra estes nomes). */
export const TEMAS_SEQUENCIA_CERTIFICADO = [
  "Comemoração", "Para que serve", "Prévia do certificado", "Onde usar", "Desconto liberado", "Desconto ainda ativo", "Faltam 5 dias", "Último aviso",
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

/** Preço com desconto (e-mails 5 a 8): R$ cheio riscado, R$ com desconto e a data até quando vale. */
const quadroOferta = (cheio: number, oferta: number, data: string | null) =>
  `<table width="100%" cellpadding="0" cellspacing="0" style="margin:18px 0 6px;background:#fff7ed;border:2px dashed #FFA500;border-radius:14px"><tr><td align="center" style="padding:20px 16px">
<p style="margin:0;font-size:12px;letter-spacing:2px;color:#c2410c;font-weight:bold">DESCONTO SÓ PARA VOCÊ</p>
<p style="margin:10px 0 0;font-size:15px;color:#64748b">de <span style="text-decoration:line-through">${reais(cheio)}</span> por</p>
<p style="margin:2px 0 0;font-size:38px;font-weight:bold;color:#011749;line-height:1.1">${reais(oferta)}</p>
<p style="margin:8px 0 0;font-size:13px;color:#475569">Certificado Individual${data ? ` · vale até <strong>${data}</strong>` : ""}</p>
<p style="margin:6px 0 0;font-size:12px;color:#64748b">O desconto já entra sozinho ao clicar no botão. Não precisa digitar cupom.</p>
</td></tr></table>`;

/** Linha de preço sem desconto (e-mails 2 a 4): transparente, para não ser surpresa na hora de pagar. */
const linhaPreco = (preco: number, horas: number) => {
  const porHora = horas ? preco / horas : 0;
  const barato = porHora > 0 && porHora < 150 ? ` Dá menos de <strong>${reais(Math.ceil(porHora))} por hora</strong> de curso.` : "";
  return `<table width="100%" cellpadding="0" cellspacing="0" style="margin:16px 0 0;background:#f0fdf4;border-radius:10px"><tr><td style="padding:12px 16px;font-size:14px;line-height:1.55;color:#14532d">💳 O certificado custa <strong>${reais(preco)}</strong>, no Pix, cartão ou boleto.${barato} No Pix, ele é liberado em poucos minutos.</td></tr></table>`;
};

/**
 * Um dos 8 e-mails da sequência do certificado (n = 1 a 8: 1h, 1, 3, 7, 14, 20, 25 e 28 dias depois de concluir).
 * Só coisas verdadeiras (CDC art. 37): nada de "chegou"/"está aqui" (o certificado ainda não foi emitido),
 * o preço riscado é o preço real e o desconto vale de verdade até a data escrita.
 * Versão 2 (2026-12-09): pré-cabeçalho, preço às claras nos e-mails 2 a 4 e desconto do 5º ao 8º.
 */
export function emailSequenciaCertificado(n: number, d: DadosSequenciaCertificado) {
  const nomeCompleto = d.nome.trim().replace(/\s+/g, " ");
  const primeiro = nomeCompleto.split(" ")[0] || "";
  const ola = (resto: string, sem: string) => (primeiro ? `${escapar(primeiro)}, ${resto}` : sem);
  const vc = (resto: string) => (primeiro ? `${primeiro}, ${resto}` : resto.charAt(0).toUpperCase() + resto.slice(1));
  const curso = escapar(d.curso);
  const data = d.venceEm ? diaMes(d.venceEm) : null;
  const horasTxt = d.horas ? `${d.horas} horas` : "todas as horas";
  const faltam = d.venceEm
    ? Math.max(1, Math.round((new Date(d.venceEm).getTime() - new Date(d.enviaEm ?? Date.now()).getTime()) / 86_400_000))
    : 0;
  const nomeCert = nomeCompleto || "Seu nome aqui";
  const cheio = d.precos?.individual ?? 0;
  const oferta = n >= 5 && d.oferta && cheio > d.oferta.precoCentavos ? d.oferta.precoCentavos : 0;
  const economia = oferta ? reais(cheio - oferta) : "";
  const verso = d.aulas ? `No verso, vai a lista das <strong>${d.aulas} aulas</strong> que você estudou, para quem for contratar ver o que você aprendeu.` : "No verso, vai a lista das aulas que você estudou, para quem for contratar ver o que você aprendeu.";
  let assunto = "";
  let previa = "";
  let corpo = "";
  let rotulo = "Emitir meu certificado";
  let abaixo = "Leva menos de 2 minutos. Você baixa o PDF na hora e recebe uma cópia por e-mail.";
  let fimTexto = "";
  let ps = "";

  switch (n) {
    case 1:
      assunto = `🎉 ${vc(`você concluiu ${d.curso}!`)}`;
      previa = `Você chegou até o fim. O seu certificado de ${d.horas ? `${d.horas} horas ` : ""}já pode ser emitido.`;
      corpo = `<p style="font-size:26px;margin:0 0 6px">🎉</p>
${titulo(`Parabéns${primeiro ? `, ${escapar(primeiro)}` : ""}!`)}
${p(`Você concluiu o curso <strong>${curso}</strong>. Assistiu às aulas, fez as provas e chegou até o fim. Muita gente começa um curso e para no meio; <strong>você terminou</strong>.`)}
${miniCertificado(nomeCert, d.curso, d.horas, "Pronto para emitir")}
${p(`O seu certificado já pode ser emitido, com o seu nome, ${d.horas ? `as <strong>${d.horas} horas</strong>` : "a carga horária"} do curso e um QR Code que qualquer empresa usa para conferir que ele é verdadeiro.`, ";margin-bottom:4px")}`;
      break;
    case 2:
      assunto = d.horas ? `${vc(`seu currículo pode ganhar ${d.horas} horas hoje`)}` : `${vc("seu currículo pode ganhar um curso novo hoje")}`;
      previa = `Quem contrata olha o que você consegue comprovar. O certificado de ${d.curso} já pode ser emitido.`;
      corpo = `${titulo(`${ola("o seu", "O seu")} esforço merece ser comprovado`)}
${p(`Você estudou <strong>${horasTxt}</strong> de <strong>${curso}</strong>. Para quem vai contratar, conta o que você consegue <strong>comprovar</strong>. Veja onde o certificado faz diferença:`)}
${listaChecks([
  ["No currículo:", "um curso com certificado vale mais do que escrever “conhecimento em” sem comprovar."],
  ["No LinkedIn:", "você adiciona em “Licenças e certificados”, com o código de validação."],
  ["Em processos seletivos:", "muitas vagas pedem cursos na área, e você anexa o PDF na inscrição."],
  ["Na faculdade ou no trabalho:", "pode contar como horas complementares ou de capacitação, conforme as regras de cada lugar."],
])}
${cheio ? linhaPreco(cheio, d.horas) : ""}`;
      break;
    case 3:
      assunto = `Veja como fica o seu certificado de ${d.curso}`;
      previa = `Com o seu nome, ${d.horas ? `${d.horas} horas, ` : ""}QR Code de validação e a lista das aulas no verso.`;
      corpo = `${titulo(`${ola("veja", "Veja")} como fica o seu certificado`)}
${p(`O seu certificado de <strong>${curso}</strong> já pode ser emitido. Ele sai assim:`, ";margin-bottom:0")}
${certificadoPrevia(nomeCert, d.curso, d.horas)}
${listaChecks([
  ["Seu nome:", `exatamente como está no seu cadastro${nomeCompleto ? ` (${escapar(nomeCompleto)})` : ""}. Confira antes de emitir.`],
  ["Carga horária:", d.horas ? `${d.horas} horas.` : "a do curso."],
  ["Conteúdo no verso:", verso],
  ["QR Code e código:", "qualquer empresa confere na hora, pelo celular, que o certificado é verdadeiro."],
])}
${cheio ? linhaPreco(cheio, d.horas) : ""}`;
      break;
    case 4: {
      assunto = `5 lugares para usar o seu certificado de ${d.curso}`;
      previa = `Currículo, LinkedIn, vagas, faculdade e trabalho: veja como colocar em cada um.`;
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
])}
${cheio ? linhaPreco(cheio, d.horas) : ""}`;
      break;
    }
    case 5:
      if (oferta) {
        assunto = `${vc(`liberamos um desconto só seu: certificado por ${reais(oferta)}`)}`;
        previa = `Era ${reais(cheio)}. O desconto vale${data ? ` até ${data}` : ""} e já entra sozinho no botão.`;
        corpo = `${titulo(`${ola("um presente para quem terminou", "Um presente para quem terminou")}`)}
${p(`Você concluiu <strong>${curso}</strong> e ainda não emitiu o certificado. Para facilitar, liberamos um desconto <strong>só para você</strong>:`, ";margin-bottom:0")}
${quadroOferta(cheio, oferta, data)}
${listaChecks([
  ["Pix:", "liberado em poucos minutos."],
  ["Cartão:", "à vista ou parcelado (as parcelas aparecem antes de confirmar)."],
  ["Boleto:", "liberado quando compensar, em até 3 dias úteis."],
])}`;
        rotulo = `Emitir por ${reais(oferta)}`;
        ps = `P.S.: você economiza ${economia}. O desconto vale só para o Certificado Individual deste curso${data ? ` e termina em ${data}` : ""}.`;
      } else {
        assunto = `Seu certificado de ${d.curso}: tire suas dúvidas`;
        previa = "Pix, cartão, boleto e como receber o PDF.";
        corpo = `${titulo(`${ola("separamos", "Separamos")} as dúvidas mais comuns`)}
${p(`O seu certificado de <strong>${curso}</strong> já pode ser emitido. Pague no Pix (liberado em minutos), cartão ou boleto. Depois, confira o seu nome e clique em emitir: o PDF sai na hora.`)}`;
      }
      break;
    case 6:
      if (oferta) {
        assunto = `${vc(`seu desconto de ${economia} ainda está ativo`)}`;
        previa = `O certificado de ${d.curso} por ${reais(oferta)}${data ? `, até ${data}` : ""}.`;
        corpo = `${titulo(`${ola("o seu desconto continua valendo", "O seu desconto continua valendo")}`)}
${p(`O certificado de <strong>${curso}</strong> ainda não foi emitido, e o seu desconto continua ativo:`, ";margin-bottom:0")}
${quadroOferta(cheio, oferta, data)}
${miniCertificado(nomeCert, d.curso, d.horas, "Pronto para emitir")}
${p(`Com ele, você comprova as <strong>${horasTxt}</strong> que estudou no currículo, no LinkedIn e em processos seletivos.`, ";margin-bottom:4px")}`;
        rotulo = `Emitir por ${reais(oferta)}`;
      } else {
        assunto = `${vc(`o certificado de ${d.curso} continua esperando por você`)}`;
        previa = "Leva menos de 2 minutos para emitir.";
        corpo = `${titulo(`${ola("falta só um passo", "Falta só um passo")}`)}
${miniCertificado(nomeCert, d.curso, d.horas, "Pronto para emitir")}`;
      }
      break;
    case 7:
      assunto = oferta
        ? `Faltam ${faltam} dias: certificado de ${d.curso} por ${reais(oferta)}`
        : `Faltam ${faltam} dias para emitir o seu certificado de ${d.curso}`;
      previa = `Depois de ${data}, o curso e o seu progresso saem da sua conta.`;
      corpo = `${etiqueta(`FALTAM ${faltam} DIAS`)}
${titulo(`${ola(`faltam ${faltam} dias`, `Faltam ${faltam} dias`)}`)}
${p(`O curso <strong>${curso}</strong> e todo o seu progresso ficam disponíveis até <strong>${data}</strong>. Se o certificado não for emitido até lá, o curso sai da sua conta e as aulas feitas são apagadas. Para ter o certificado depois, seria preciso se matricular de novo e refazer o curso desde a primeira aula.`)}
${oferta ? quadroOferta(cheio, oferta, data) : miniCertificado(nomeCert, d.curso, d.horas, "Pronto para emitir")}
${p(`Emitindo agora, você fica com o certificado, o curso e o seu progresso <strong>para sempre</strong>.`, ";margin-bottom:4px")}`;
      rotulo = oferta ? `Emitir agora por ${reais(oferta)}` : "Emitir meu certificado agora";
      break;
    default:
      assunto = oferta
        ? `Último aviso: seu curso e seu desconto terminam em ${data}`
        : `Último aviso: emita seu certificado de ${d.curso} até ${data}`;
      previa = `Faltam ${faltam} dias. Depois disso, seria preciso refazer o curso inteiro.`;
      corpo = `${etiqueta("ÚLTIMO AVISO")}
${titulo(`${ola(`faltam ${faltam} dias`, `Faltam ${faltam} dias`)}`)}
${p(`Você concluiu o curso <strong>${curso}</strong>, mas o seu certificado <strong>ainda não foi emitido</strong>.`)}
<table width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 6px;background:#fef2f2;border:1px solid #fecaca;border-radius:12px"><tr><td style="padding:14px 18px;font-size:14px;line-height:1.6">
O curso e todo o seu progresso ficam disponíveis só até <strong>${data}</strong>. Depois disso, o curso sai da sua conta, <strong>as aulas feitas são apagadas</strong>${oferta ? ", <strong>o desconto termina</strong>" : ""} e, para ter o certificado, seria preciso <strong>refazer o curso inteiro</strong>.
</td></tr></table>
${oferta ? quadroOferta(cheio, oferta, data) : miniCertificado(nomeCert, d.curso, d.horas, "Última chance de emitir")}`;
      rotulo = oferta ? `Emitir agora por ${reais(oferta)}` : "Emitir meu certificado agora";
      fimTexto = "Este é o último e-mail que vamos mandar sobre este certificado.";
  }

  // Pré-cabeçalho: a linha cinza que aparece ao lado do assunto na caixa de entrada (fica escondida no e-mail aberto).
  const preCabecalho = previa
    ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">${escapar(previa)}${"&nbsp;&zwnj;".repeat(60)}</div>`
    : "";
  const html = `${topo.replace(/(<body[^>]*>)/, `$1${preCabecalho}`)}
<tr><td style="padding:28px">
${corpo}
${quadroData(d.curso, data)}<p style="margin:24px 0 10px;text-align:center">${botaoLaranja(d.link, rotulo)}</p>
<p style="font-size:13px;line-height:1.5;margin:0 0 22px;color:#64748b;text-align:center">${abaixo}</p>
${fimTexto ? `<table width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 18px;background:#fff7ed;border:1px solid #fed7aa;border-radius:12px"><tr><td style="padding:14px 18px;font-size:14px;line-height:1.6"><strong>${fimTexto}</strong></td></tr></table>\n` : ""}<p style="font-size:14px;line-height:1.6;margin:0 0 16px;color:#475569">Tem alguma dúvida? Fale com a gente pelo botão de ajuda no site.</p>
<p style="font-size:13px;color:#64748b;margin:0">Um abraço,<br>Equipe Tecpro Multi Ensino</p>
${ps ? `<p style="font-size:13px;line-height:1.5;color:#475569;margin:16px 0 0"><strong>${escapar(ps)}</strong></p>\n` : ""}</td></tr>${fim(rodapeSair(d.linkSair))}`;

  const texto = [
    tirarTags(corpo.replace(/<\/(p|tr|table)>/g, "\n").replace(/<br>/g, "\n")).split("\n").map((l) => l.trim()).filter(Boolean).join("\n"), ``,
    ...textoData(d.curso, data),
    `${rotulo}: ${d.link}`, ``,
    ...(fimTexto ? [fimTexto, ``] : []),
    `Equipe Tecpro Multi Ensino`, ``,
    ...(ps ? [ps, ``] : []),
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
${linha("Conclusão", data)}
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
    `Código: ${d.codigo}`, `Conclusão: ${data}`, ...(d.horas ? [`Carga horária: ${d.horas} horas`] : []), ``,
    `Baixar certificado (PDF): ${d.linkPdf}`,
    `Página de validação: ${d.linkValidar}`, ``,
    `Dica: no LinkedIn, vá em Licenças e certificados, use a organização Tecpro Multi Ensino, o código ${d.codigo} e o link de validação acima.`, ``,
    `Equipe Tecpro Multi Ensino`,
  ].join("\n");
  return { assunto, html, texto };
}
