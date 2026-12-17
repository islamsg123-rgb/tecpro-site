import { eAdmin } from "@/lib/admin";
import { emailDeExemplo, NOME_TIPO, obterConfigLembretes, QTD_NUNCA, QTD_PARADO, QTD_PROXIMO, type TipoLembrete } from "@/lib/lembretes";
import { exemploEmailCertificado, extrasDaLoja, NOME_EMAIL_CERTIFICADO, type TipoEmailCertificado } from "@/lib/lembrete-certificado";

/** Mostra no navegador como fica cada e-mail de lembrete (tipo e número do e-mail), com dados de exemplo. */
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (!(await eAdmin("alunos"))) return new Response("Não encontrado", { status: 404 });
  const q = new URL(req.url).searchParams;
  const tipoCert = q.get("certificado") as TipoEmailCertificado | null;
  if (tipoCert && tipoCert in NOME_EMAIL_CERTIFICADO) {
    const prazo = (await obterConfigLembretes()).certificado.prazo.ligado;
    const e = exemploEmailCertificado(tipoCert, "Maria Souza", "maria@exemplo.com", prazo, await extrasDaLoja().catch(() => ({})));
    const faixa = `<div style="font-family:Arial;background:#011749;color:#fff;padding:10px 16px;font-size:14px">${NOME_EMAIL_CERTIFICADO[tipoCert]} · Assunto: <strong>${e.assunto.replace(/</g, "&lt;")}</strong></div>`;
    return new Response(e.html.replace(/(<body[^>]*>)/, `$1${faixa}`), { headers: { "Content-Type": "text/html; charset=utf-8" } });
  }
  const tipo = (["parado", "nunca", "proximo"].includes(q.get("tipo") ?? "") ? q.get("tipo") : "parado") as TipoLembrete;
  const etapa = Math.min(Math.max(Number(q.get("etapa")) || 1, 1), tipo === "nunca" ? QTD_NUNCA : tipo === "proximo" ? QTD_PROXIMO : QTD_PARADO);
  const e = await emailDeExemplo(tipo, etapa, await obterConfigLembretes(), "Maria Souza", "maria@exemplo.com");
  const topo = `<div style="font-family:Arial;background:#011749;color:#fff;padding:10px 16px;font-size:14px">${NOME_TIPO[tipo]} · ${etapa}º e-mail · Assunto: <strong>${e.assunto.replace(/</g, "&lt;")}</strong></div>`;
  return new Response(e.html.replace(/(<body[^>]*>)/, `$1${topo}`), { headers: { "Content-Type": "text/html; charset=utf-8" } });
}
