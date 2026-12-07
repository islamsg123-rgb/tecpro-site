"use server";

import { redirect } from "next/navigation";
import { exigirAdmin } from "@/lib/admin";
import { enviarEmail } from "@/lib/email";
import {
  CONFIG_LEMBRETES_PADRAO, emailDeExemplo, MENSAGEM_WHATSAPP_NUNCA, MENSAGEM_WHATSAPP_PADRAO, NOME_TIPO,
  obterConfigLembretes, QTD_NUNCA, QTD_PARADO, rodarLembretes, salvarConfigLembretes, type TipoLembrete,
} from "@/lib/lembretes";
import { SITE_OFICIAL } from "@/lib/site";
import { rodadaEmailsCertificado } from "@/lib/lembrete-certificado";
import { garantirInicioDoPrazo } from "@/lib/prazo-certificado";

const inteiro = (v: FormDataEntryValue | null, min: number, max: number) => {
  const n = Number(String(v ?? "").trim());
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
};

/** Lê os dias de um grupo (prefixo "d" ou "n"). null = inválido (precisam ser crescentes). */
function lerDias(f: FormData, p: string, qtd: number): number[] | null {
  const d = Array.from({ length: qtd }, (_, i) => inteiro(f.get(`${p}${i + 1}`), 1, 120));
  if (d.some((x) => x === null)) return null;
  const n = d as number[];
  return n.every((x, i) => i === 0 || x > n[i - 1]) ? n : null;
}

const texto = (f: FormData, nome: string, padrao: string) => String(f.get(nome) ?? "").trim().slice(0, 1500) || padrao;

export async function salvarLembretes(f: FormData) {
  await exigirAdmin("alunos");
  const dias = lerDias(f, "d", QTD_PARADO), diasN = lerDias(f, "n", QTD_NUNCA);
  const limite = inteiro(f.get("limite"), 1, 365), maximo = inteiro(f.get("maximo"), 1, 1000);
  if (!dias || !diasN) redirect("/admin/lembretes?erro=dias#config");
  if (!limite || limite < Math.max(dias[QTD_PARADO - 1], diasN[QTD_NUNCA - 1])) redirect("/admin/lembretes?erro=limite#config");
  if (!maximo) redirect("/admin/lembretes?erro=maximo#config");
  await salvarConfigLembretes({
    ...CONFIG_LEMBRETES_PADRAO,
    ligado: f.get("ligado") === "on",
    dias,
    limiteDias: limite,
    maximoPorDia: maximo,
    mensagemWhatsapp: texto(f, "mensagemWhatsapp", MENSAGEM_WHATSAPP_PADRAO),
    nuncaComecou: { ligado: f.get("nLigado") === "on", dias: diasN, mensagemWhatsapp: texto(f, "nMensagem", MENSAGEM_WHATSAPP_NUNCA) },
    // Os e-mails do certificado ficam em Mensagens > E-mails (não mexe neles aqui)
    certificado: (await obterConfigLembretes()).certificado,
  });
  redirect("/admin/lembretes?salvo=1");
}

/** Manda os modelos de um tipo de lembrete (6 ou 8) para o e-mail de quem está no painel, com dados de exemplo. */
async function enviarTeste(tipo: TipoLembrete) {
  const a = await exigirAdmin("alunos");
  const cfg = await obterConfigLembretes();
  try {
    const qtd = tipo === "nunca" ? QTD_NUNCA : QTD_PARADO;
    for (let etapa = 1; etapa <= qtd; etapa++) {
      const e = emailDeExemplo(tipo, etapa, cfg, a.nome ?? "Maria", a.email);
      await enviarEmail({ para: a.email, ...e, assunto: `[TESTE ${NOME_TIPO[tipo]} ${etapa}º] ${e.assunto}`, tipo: "teste",
        // Links iguais aos do e-mail de verdade (com a marca de qual e-mail é).
        campanha: `${tipo === "nunca" ? "nunca-comecou" : "lembrete"}-${etapa}` });
      await new Promise((ok) => setTimeout(ok, 600));
    }
  } catch (e) {
    redirect(`/admin/lembretes?erroTeste=${encodeURIComponent(e instanceof Error ? e.message.slice(0, 200) : "erro")}`);
  }
  redirect(`/admin/lembretes?teste=${encodeURIComponent(a.email)}`);
}

export async function rodarAgora() {
  await exigirAdmin("alunos");
  await rodarLembretes("painel", SITE_OFICIAL);
  await garantirInicioDoPrazo().catch(() => undefined);
  await rodadaEmailsCertificado();
  redirect("/admin/lembretes?rodou=1#rodada");
}

export async function testeParado() {
  await enviarTeste("parado");
}
export async function testeNunca() {
  await enviarTeste("nunca");
}
