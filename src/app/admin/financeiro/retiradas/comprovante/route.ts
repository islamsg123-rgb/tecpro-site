import { NextResponse, type NextRequest } from "next/server";
import { eAdmin } from "@/lib/admin";
import { abrirComprovante } from "@/lib/dados/retiradas";

/** Abre o comprovante de uma retirada. Só para quem tem acesso ao Financeiro; o link do arquivo vale 2 minutos. */
export async function GET(req: NextRequest) {
  if (!(await eAdmin("financeiro"))) return new NextResponse("Sem acesso", { status: 403 });
  const caminho = req.nextUrl.searchParams.get("c") ?? "";
  if (!/^\d{4}-\d{2}\/[\w.-]{1,80}$/.test(caminho)) return new NextResponse("Comprovante não encontrado", { status: 404 });
  const r = await abrirComprovante(caminho);
  if (!r) return new NextResponse("Comprovante não encontrado", { status: 404 });
  if ("url" in r) return NextResponse.redirect(r.url);
  return new NextResponse(new Uint8Array(r.dados), { headers: { "content-type": r.tipo, "cache-control": "private, no-store" } });
}
