import { NextResponse } from "next/server";
import { rodadaWhatsapp } from "@/lib/whatsapp-automatico";

/**
 * WhatsApp automático do certificado: chamado pela Vercel de hora em hora, das 8h às 20h (Brasília), conforme vercel.json.
 * Desligado no painel = só lê a configuração e para (quase nada de banco).
 * A Vercel manda "Authorization: Bearer <CRON_SECRET>"; sem essa variável na Vercel, nada roda.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET(req: Request) {
  const segredo = process.env.CRON_SECRET;
  if (!segredo || req.headers.get("authorization") !== `Bearer ${segredo}`) {
    return NextResponse.json({ erro: "não autorizado" }, { status: 401 });
  }
  return NextResponse.json(await rodadaWhatsapp("automatico"));
}
