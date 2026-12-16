import { eAdmin } from "@/lib/admin";
import { paraCsv, tabelaParaExportar } from "@/lib/admin-relatorios";

export const dynamic = "force-dynamic";

/** Baixa alunos, vendas ou certificados em planilha (CSV que abre no Excel). */
export async function GET(req: Request, { params }: { params: Promise<{ tipo: string }> }) {
  const { tipo } = await params;
  const secao = tipo === "vendas" || tipo === "anuncios" ? "financeiro" : "alunos";
  if (!(await eAdmin(secao))) return new Response("Não encontrado", { status: 404 });
  const linhas = await tabelaParaExportar(tipo, new URL(req.url));
  if (!linhas) return new Response("Não encontrado", { status: 404 });
  const hoje = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
  return new Response(paraCsv(linhas), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="tecpro-${tipo}-${hoje}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
