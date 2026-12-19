import { NextResponse } from "next/server";
import { chaveWidgetConfere, numerosDoDia } from "@/lib/widget";

/**
 * Números do dia para o widget do celular: matrículas, alunos novos, faturamento e vendas de hoje.
 * Endereço aberto com chave secreta longa no caminho (ver src/lib/widget.ts). Guardado por 5 minutos
 * (no servidor e na rede da Vercel) para não gastar banco nem Mercado Pago.
 */
export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ chave: string }> }) {
  const { chave } = await params;
  if (!chaveWidgetConfere(chave)) return new NextResponse("Não encontrado", { status: 404, headers: { "Cache-Control": "no-store" } });
  try {
    const numeros = await numerosDoDia();
    return NextResponse.json(numeros, {
      headers: {
        "Cache-Control": "public, max-age=60, s-maxage=300, stale-while-revalidate=60",
        "X-Robots-Tag": "noindex",
      },
    });
  } catch (e) {
    console.error("[widget]", e instanceof Error ? e.message : e);
    return NextResponse.json({ erro: "Não consegui ler os números agora" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
