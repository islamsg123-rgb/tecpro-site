import { NextResponse } from "next/server";
import { acessoPainel } from "@/lib/admin";
import { gaTempoRealConfigurado, onlineDoGA } from "@/lib/ga-tempo-real";

/**
 * "Online agora" do painel, lido do Google Analytics (tempo real).
 * Os visitantes não avisam mais o nosso servidor: só o painel pergunta aqui
 * (1 vez por minuto com a aba aberta, ou no botão Atualizar com ?agora=1).
 */
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (!(await acessoPainel())) return NextResponse.json({ erro: "sem acesso" }, { status: 403 });
  const semCache = { headers: { "Cache-Control": "no-store" } };
  if (!gaTempoRealConfigurado()) return NextResponse.json({ configurado: false }, semCache);
  try {
    const dados = await onlineDoGA(new URL(req.url).searchParams.has("agora"), req.headers.get("x-vercel-oidc-token"));
    return NextResponse.json({ configurado: true, ...dados }, semCache);
  } catch (e) {
    console.error("[online-ga]", e instanceof Error ? e.message : e);
    return NextResponse.json({ configurado: true, erro: "Não deu para falar com o Google Analytics agora." }, { status: 502, ...semCache });
  }
}
