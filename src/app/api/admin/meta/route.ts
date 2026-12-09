import { NextResponse } from "next/server";
import { acessoPainel } from "@/lib/admin";
import { obterMetaMensal, salvarMetaMensal } from "@/lib/dados/meta";
import { cobrancasParaRelatorio } from "@/lib/painel-resumo";
import type { Cobranca } from "@/lib/pagamentos/tipos";

/** Meta do mês (cantinho do menu do Financeiro): quanto já foi vendido no mês e a meta combinada. */
export const dynamic = "force-dynamic";
const semCache = { headers: { "Cache-Control": "no-store" } };

async function podeVer() {
  const a = await acessoPainel();
  return Boolean(a?.permissoes.includes("financeiro"));
}

export async function GET() {
  if (!(await podeVer())) return NextResponse.json({ erro: "sem acesso" }, { status: 403 });
  const mes = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" }).slice(0, 7);
  const [meta, cobrancas] = await Promise.all([obterMetaMensal().catch(() => 0), cobrancasParaRelatorio().catch(() => [] as Cobranca[])]);
  const vendido = cobrancas.filter((c) => c.situacao === "pago" && (c.pagoEm ?? "").startsWith(mes)).reduce((s, c) => s + c.valorCentavos, 0);
  return NextResponse.json({ meta, vendido, mes }, semCache);
}

export async function POST(req: Request) {
  if (!(await podeVer())) return NextResponse.json({ erro: "sem acesso" }, { status: 403 });
  const corpo = (await req.json().catch(() => null)) as { reais?: unknown } | null;
  const reais = Number(String(corpo?.reais ?? "").replace(/\./g, "").replace(",", "."));
  if (!Number.isFinite(reais) || reais < 0 || reais > 100_000_000) return NextResponse.json({ erro: "valor inválido" }, { status: 400 });
  await salvarMetaMensal(reais * 100);
  return NextResponse.json({ ok: true }, semCache);
}
