import { NextResponse } from "next/server";
import { rodarCertificado } from "@/lib/rodada-certificado";

/**
 * Rodada do certificado: chamada pela Vercel às 9h, 12h, 15h e 18h (horário de Brasília), conforme vercel.json.
 * E-mails 2 a 8 de quem concluiu e não emitiu o certificado + prazo de 30 dias.
 * Separada dos lembretes de estudo para ter os 5 minutos só para ela.
 * A Vercel manda "Authorization: Bearer <CRON_SECRET>"; sem essa variável na Vercel, nada roda.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET(req: Request) {
  const segredo = process.env.CRON_SECRET;
  if (!segredo || req.headers.get("authorization") !== `Bearer ${segredo}`) {
    return NextResponse.json({ erro: "não autorizado" }, { status: 401 });
  }
  const u = await rodarCertificado("automatico");
  return NextResponse.json(u, { status: u.erroGeral ? 500 : 200 });
}
