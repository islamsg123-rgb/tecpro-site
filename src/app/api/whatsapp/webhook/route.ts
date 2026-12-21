import { NextResponse } from "next/server";
import { registrarMensagem } from "@/lib/dados/mensagens";
import { assinaturaValida, celularBonito, enviarTexto } from "@/lib/whatsapp-api";
import { alunoPeloCelular, atualizarStatusWhatsapp, marcarSairWhatsapp } from "@/lib/whatsapp-automatico";

/**
 * Avisos da Meta sobre o número do WhatsApp (cadastrar este endereço no app da Meta > WhatsApp > Configuração > Webhook,
 * com o mesmo WHATSAPP_VERIFY_TOKEN, e assinar o campo "messages").
 *  - Situação de cada mensagem: entregue, lida ou falhou (aparece no painel).
 *  - Resposta do aluno: "SAIR" tira o número da lista; qualquer outra vai para Comunicação > Suporte,
 *    porque ninguém lê esse número no celular.
 */
export const dynamic = "force-dynamic";

/** A Meta confere o endereço uma vez, ao cadastrar. */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const token = process.env.WHATSAPP_VERIFY_TOKEN;
  if (token && u.searchParams.get("hub.mode") === "subscribe" && u.searchParams.get("hub.verify_token") === token) {
    return new Response(u.searchParams.get("hub.challenge") ?? "", { status: 200 });
  }
  return new Response("não autorizado", { status: 403 });
}

const PALAVRAS_SAIR = new Set(["sair", "parar", "pare", "stop", "cancelar", "descadastrar", "nao quero", "não quero", "parar promoções", "parar promocoes"]);

type Mudanca = {
  statuses?: { id: string; status: "sent" | "delivered" | "read" | "failed"; errors?: { title?: string; message?: string; code?: number }[] }[];
  messages?: { from: string; type: string; text?: { body?: string }; button?: { text?: string }; interactive?: { button_reply?: { title?: string } } }[];
  contacts?: { profile?: { name?: string }; wa_id?: string }[];
};

export async function POST(req: Request) {
  const bruto = await req.text();
  if (!assinaturaValida(bruto, req.headers.get("x-hub-signature-256"))) return new Response("assinatura inválida", { status: 401 });
  let corpo: { entry?: { changes?: { field?: string; value?: Mudanca }[] }[] };
  try {
    corpo = JSON.parse(bruto);
  } catch {
    return NextResponse.json({ ok: true });
  }
  for (const entrada of corpo.entry ?? []) {
    for (const m of entrada.changes ?? []) {
      const v = m.value;
      if (!v) continue;
      for (const s of v.statuses ?? []) {
        const e = s.errors?.[0];
        await atualizarStatusWhatsapp(s.id, s.status, e ? `[${e.code ?? ""}] ${e.message ?? e.title ?? ""}`.slice(0, 500) : undefined)
          .catch((err) => console.error("[whatsapp webhook] status", err));
      }
      for (const msg of v.messages ?? []) {
        const texto = (msg.text?.body ?? msg.button?.text ?? msg.interactive?.button_reply?.title ?? "").trim();
        const celular = msg.from;
        try {
          if (PALAVRAS_SAIR.has(texto.toLowerCase().replace(/[.!]/g, "").trim())) {
            await marcarSairWhatsapp(celular, true);
            await enviarTexto(celular, "Pronto, você não vai mais receber avisos por este número. Se precisar de ajuda, é só acessar tecpromultiensino.com.br.").catch(() => {});
            continue;
          }
          const aluno = await alunoPeloCelular(celular);
          const nomeWa = v.contacts?.find((c) => c.wa_id === celular)?.profile?.name ?? null;
          await registrarMensagem({
            origem: "aluno", tipo: "certificado",
            mensagem: `[Resposta no WhatsApp automático] ${texto || `(${msg.type})`}`,
            nome: aluno?.nome ?? nomeWa, email: aluno?.email ?? null, telefone: celularBonito(celular),
            logado: false, pagina: "WhatsApp", cursoNome: null, aulaTitulo: null, navegador: "WhatsApp", print: null, ipHash: null,
          });
          await enviarTexto(celular,
            "Recebemos a sua mensagem! Este número só manda avisos automáticos, mas a nossa equipe vai ler e responder pelo WhatsApp de atendimento ou por e-mail.").catch(() => {});
        } catch (err) {
          console.error("[whatsapp webhook] mensagem", err);
        }
      }
    }
  }
  // A Meta reenvia se não receber 200: sempre responde ok.
  return NextResponse.json({ ok: true });
}
