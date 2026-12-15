import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * WhatsApp oficial da Meta (WhatsApp Cloud API).
 * Variáveis na Vercel:
 *  - WHATSAPP_TOKEN: token permanente do "usuário do sistema" (Business Manager > Usuários do sistema).
 *  - WHATSAPP_PHONE_ID: "Identificação do número de telefone" (WhatsApp > Configuração da API).
 *  - WHATSAPP_APP_SECRET: "Chave secreta do aplicativo" (app > Configurações > Básico), para conferir os avisos da Meta.
 *  - WHATSAPP_VERIFY_TOKEN: uma senha qualquer, a mesma digitada no campo "Verificar token" do webhook.
 * Sem WHATSAPP_TOKEN e WHATSAPP_PHONE_ID nenhuma mensagem sai.
 */

const VERSAO = process.env.WHATSAPP_API_VERSION || "v23.0";
export const whatsappConfigurado = Boolean(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_ID);
export const webhookConfigurado = Boolean(process.env.WHATSAPP_APP_SECRET && process.env.WHATSAPP_VERIFY_TOKEN);

/**
 * Celular brasileiro no formato da Meta (55 + DDD + 9 dígitos). null = não é um celular válido.
 * Aceita "(11) 91234-5678", "11912345678", "5511912345678", "+55 11 9...".
 */
export function celularWhatsapp(telefone: string | null | undefined): string | null {
  let n = String(telefone ?? "").replace(/\D/g, "").replace(/^0+/, "");
  if (n.length === 11) n = `55${n}`;
  if (!/^55[1-9][1-9]9\d{8}$/.test(n)) return null;
  return n;
}

/** Mostra o celular como (11) 91234-5678. */
export const celularBonito = (n: string) => {
  const m = n.replace(/^55/, "").match(/^(\d{2})(\d{5})(\d{4})$/);
  return m ? `(${m[1]}) ${m[2]}-${m[3]}` : n;
};

/** A Meta não aceita quebra de linha, tab nem mais de 4 espaços seguidos dentro de uma variável. */
const limpar = (t: string) => t.replace(/[\r\n\t]+/g, " ").replace(/ {2,}/g, " ").trim().slice(0, 900) || "-";

export class ErroWhatsapp extends Error {
  constructor(msg: string, public codigo: number | null) {
    super(msg);
  }
  /** Token vencido, sem permissão ou conta sem pagamento: não adianta continuar a rodada. */
  get travaTudo() {
    return this.codigo === 190 || this.codigo === 10 || this.codigo === 200 || this.codigo === 131042 || this.codigo === 131031;
  }
}

async function chamar(corpo: Record<string, unknown>): Promise<string> {
  if (!whatsappConfigurado) throw new ErroWhatsapp("WhatsApp não configurado na Vercel (WHATSAPP_TOKEN e WHATSAPP_PHONE_ID).", null);
  const r = await fetch(`https://graph.facebook.com/${VERSAO}/${process.env.WHATSAPP_PHONE_ID}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", recipient_type: "individual", ...corpo }),
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  const j = (await r.json().catch(() => ({}))) as { messages?: { id: string }[]; error?: { message?: string; code?: number; error_data?: { details?: string } } };
  if (!r.ok || !j.messages?.[0]?.id) {
    const e = j.error;
    const texto = [e?.message, e?.error_data?.details].filter(Boolean).join(" - ") || `HTTP ${r.status}`;
    throw new ErroWhatsapp(`${e?.code ? `[${e.code}] ` : ""}${texto}`, e?.code ?? null);
  }
  return j.messages[0].id;
}

/**
 * Manda um modelo aprovado pela Meta. `corpo` = valores de {{1}}, {{2}}... na ordem.
 * `botao` = o final do link do botão (a parte {{1}} do endereço cadastrado no modelo).
 * Devolve o id da mensagem na Meta (wamid), usado para saber se foi entregue/lida.
 */
export function enviarModelo(d: { para: string; modelo: string; corpo: string[]; botao?: string; idioma?: string }): Promise<string> {
  const components: Record<string, unknown>[] = [
    { type: "body", parameters: d.corpo.map((t) => ({ type: "text", text: limpar(t) })) },
  ];
  if (d.botao) components.push({ type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: d.botao }] });
  return chamar({ to: d.para, type: "template", template: { name: d.modelo, language: { code: d.idioma ?? "pt_BR" }, components } });
}

/** Texto livre: só funciona até 24h depois de a pessoa mandar uma mensagem para o número. */
export function enviarTexto(para: string, texto: string): Promise<string> {
  return chamar({ to: para, type: "text", text: { body: texto, preview_url: false } });
}

/** Confere se o aviso veio mesmo da Meta (cabeçalho X-Hub-Signature-256). */
export function assinaturaValida(corpoBruto: string, assinatura: string | null): boolean {
  const segredo = process.env.WHATSAPP_APP_SECRET;
  if (!segredo || !assinatura?.startsWith("sha256=")) return false;
  const esperado = createHmac("sha256", segredo).update(corpoBruto, "utf8").digest("hex");
  const a = Buffer.from(assinatura.slice(7), "hex");
  const b = Buffer.from(esperado, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}
