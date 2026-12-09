"use server";

import { redirect } from "next/navigation";
import { exigirAdmin } from "@/lib/admin";
import { obterConfigLoja } from "@/lib/dados";
import { enviarEmail } from "@/lib/email";
import { obterConfigLembretes, salvarConfigLembretes } from "@/lib/lembretes";
import { PRAZO_DIAS } from "@/lib/prazo-acesso";
import { rodarCertificado } from "@/lib/rodada-certificado";
import {
  exemploEmailCertificado, extrasDaLoja, NOME_EMAIL_CERTIFICADO, numeroDoEmail, SEQUENCIA_CERTIFICADO, type TipoEmailCertificado,
} from "@/lib/lembrete-certificado";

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
  // E-mails 2 a 8: dias um depois do outro; o 7º e o 8º antes do 30º dia (falam do prazo).
  const emails = [2, 3, 4, 5, 6, 7, 8].map((n) => ({ ligado: f.get(`e${n}Ligado`) === "on", dias: inteiro(f.get(`e${n}Dias`), 1, n >= 7 ? PRAZO_DIAS - 1 : 60) }));
  if (emails.some((e, i) => !e.dias || (i > 0 && e.dias <= emails[i - 1].dias!))) redirect(`${PAGINA}?erro=diasCert#certificado`);
  const t = String(f.get("descontoPreco") ?? "").replace(/[R$\s]/g, "");
  const preco = Math.round(Number(t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : t) * 100);
  const loja = await obterConfigLoja();
  if (!Number.isFinite(preco) || preco < 500 || preco >= loja.precoCertIndividual) redirect(`${PAGINA}?erro=desconto#certificado`);
  const cfg = await obterConfigLembretes();
  await salvarConfigLembretes({
    ...cfg,
    certificado: {
      ligado: f.get("cLigado") === "on", horas, entrega: f.get("cEntrega") === "on",
      emails: emails.map((e) => ({ ligado: e.ligado, dias: e.dias! })),
      // Desligar e ligar de novo não muda o dia em que a regra começou.
      prazo: { ...cfg.certificado.prazo, ligado: f.get("prazoLigado") === "on" },
      desconto: { ligado: f.get("descontoLigado") === "on", precoCentavos: preco },
    },
  });
  redirect(`${PAGINA}?salvo=1`);
}

/** Manda os 9 e-mails do certificado (os 8 avisos e o PDF, com dados de exemplo) para quem está no painel. */
export async function testeCertificado() {
  const a = await exigirAdmin("mensagens");
  try {
    const [prazo, extras] = await Promise.all([obterConfigLembretes().then((c) => c.certificado.prazo.ligado), extrasDaLoja()]);
    for (const tipo of [...SEQUENCIA_CERTIFICADO, "entrega"] as TipoEmailCertificado[]) {
      const e = exemploEmailCertificado(tipo, a.nome ?? "Maria Souza", a.email, prazo, extras);
      await enviarEmail({ para: a.email, ...e, assunto: `[TESTE ${NOME_EMAIL_CERTIFICADO[tipo]}] ${e.assunto}`, tipo: "teste",
        // Links iguais aos do e-mail de verdade (com a marca de qual e-mail é).
        campanha: tipo === "entrega" ? "certificado-emitido" : `certificado-${numeroDoEmail(tipo)}` });
      await new Promise((ok) => setTimeout(ok, 600));
    }
  } catch (e) {
    redirect(`${PAGINA}?erroTeste=${encodeURIComponent(e instanceof Error ? e.message.slice(0, 200) : "erro")}#certificado`);
  }
  redirect(`${PAGINA}?teste=${encodeURIComponent(a.email)}#certificado`);
}

/** Botão "Rodar agora": e-mails 2 a 8 do certificado e prazo de 30 dias, sem esperar as 9h/15h. */
export async function rodarCertificadoAgora() {
  await exigirAdmin("mensagens");
  await rodarCertificado("painel");
  redirect(`${PAGINA}?rodou=1#rodada`);
}
