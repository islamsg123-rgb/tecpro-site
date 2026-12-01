"use server";

import { redirect } from "next/navigation";
import { exigirAdmin } from "@/lib/admin";
import { enviarEmail } from "@/lib/email";
import { obterConfigLembretes, salvarConfigLembretes } from "@/lib/lembretes";
import { PRAZO_DIAS } from "@/lib/prazo-acesso";
import { exemploEmailCertificado, NOME_EMAIL_CERTIFICADO, type TipoEmailCertificado } from "@/lib/lembrete-certificado";

const PAGINA = "/admin/mensagens/emails";
const inteiro = (v: FormDataEntryValue | null, min: number, max: number) => {
  const n = Number(String(v ?? "").trim());
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
};

/** Salva os e-mails do certificado (o resto da configuração de lembretes fica como está). */
export async function salvarEmailsCertificado(f: FormData) {
  await exigirAdmin("mensagens");
  const horas = inteiro(f.get("cHoras"), 1, 72);
  if (!horas) redirect(`${PAGINA}?erro=horas#certificado`);
  const dias2 = inteiro(f.get("c2Dias"), 1, 60), dias3 = inteiro(f.get("c3Dias"), 1, 60), dias4 = inteiro(f.get("c4Dias"), 1, PRAZO_DIAS - 1);
  if (!dias2 || !dias3 || !dias4 || dias3 <= dias2 || dias4 <= dias3) redirect(`${PAGINA}?erro=diasCert#certificado`);
  const cfg = await obterConfigLembretes();
  await salvarConfigLembretes({
    ...cfg,
    certificado: {
      ligado: f.get("cLigado") === "on", horas, entrega: f.get("cEntrega") === "on",
      segundo: { ligado: f.get("c2Ligado") === "on", dias: dias2 },
      terceiro: { ligado: f.get("c3Ligado") === "on", dias: dias3 },
      quarto: { ligado: f.get("c4Ligado") === "on", dias: dias4 },
      // Desligar e ligar de novo não muda o dia em que a regra começou.
      prazo: { ...cfg.certificado.prazo, ligado: f.get("prazoLigado") === "on" },
    },
  });
  redirect(`${PAGINA}?salvo=1`);
}

const CAMPANHA_TESTE: Record<TipoEmailCertificado, string> = {
  comprar: "certificado-parabens", comprar2: "certificado-convite", comprar3: "certificado-ultimo-aviso", comprar4: "certificado-prazo-final", entrega: "certificado-emitido",
};

/** Manda os 5 e-mails do certificado (com dados de exemplo) para quem está no painel. */
export async function testeCertificado() {
  const a = await exigirAdmin("mensagens");
  try {
    const prazo = (await obterConfigLembretes()).certificado.prazo.ligado;
    for (const tipo of ["comprar", "comprar2", "comprar3", "comprar4", "entrega"] as TipoEmailCertificado[]) {
      const e = exemploEmailCertificado(tipo, a.nome ?? "Maria Souza", a.email, prazo);
      await enviarEmail({ para: a.email, ...e, assunto: `[TESTE ${NOME_EMAIL_CERTIFICADO[tipo]}] ${e.assunto}`, tipo: "teste",
        // Links iguais aos do e-mail de verdade (com a marca de qual e-mail é).
        campanha: CAMPANHA_TESTE[tipo] });
      await new Promise((ok) => setTimeout(ok, 600));
    }
  } catch (e) {
    redirect(`${PAGINA}?erroTeste=${encodeURIComponent(e instanceof Error ? e.message.slice(0, 200) : "erro")}#certificado`);
  }
  redirect(`${PAGINA}?teste=${encodeURIComponent(a.email)}#certificado`);
}
