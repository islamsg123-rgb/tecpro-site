"use server";

import { redirect } from "next/navigation";
import { exigirAdmin } from "@/lib/admin";
import { celularWhatsapp } from "@/lib/whatsapp-api";
import { obterConfigWhatsapp, rodadaWhatsapp, salvarConfigWhatsapp, testeWhatsapp } from "@/lib/whatsapp-automatico";

const PAGINA = "/admin/mensagens/whatsapp";
const inteiro = (v: FormDataEntryValue | null, min: number, max: number) => {
  const n = Number(String(v ?? "").trim());
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
};

export async function salvarWhatsapp(f: FormData) {
  await exigirAdmin("mensagens");
  const h1 = inteiro(f.get("e1"), 1, 72);
  const d2 = inteiro(f.get("e2"), 1, 28);
  const d3 = inteiro(f.get("e3"), 1, 28);
  const max = inteiro(f.get("max"), 1, 100_000);
  if (!h1 || !d2 || !d3 || d3 <= d2) redirect(`${PAGINA}?erro=dias#config`);
  if (!max) redirect(`${PAGINA}?erro=max#config`);
  const atual = await obterConfigWhatsapp();
  await salvarConfigWhatsapp({
    ...atual,
    ligado: f.get("ligado") === "on",
    maxPorDia: max,
    etapas: [
      { ligado: f.get("l1") === "on", depois: h1 },
      { ligado: f.get("l2") === "on", depois: d2 },
      { ligado: f.get("l3") === "on", depois: d3 },
    ],
  });
  redirect(`${PAGINA}?salvo=1`);
}

export async function testarWhatsapp(f: FormData) {
  const a = await exigirAdmin("mensagens");
  const cel = celularWhatsapp(String(f.get("celular") ?? ""));
  if (!cel) redirect(`${PAGINA}?erroTeste=${encodeURIComponent("Celular inválido. Use DDD + número, ex.: (11) 91234-5678.")}#teste`);
  try {
    await testeWhatsapp(cel, a.nome ?? "");
  } catch (e) {
    redirect(`${PAGINA}?erroTeste=${encodeURIComponent(e instanceof Error ? e.message.slice(0, 300) : "erro")}#teste`);
  }
  redirect(`${PAGINA}?teste=1#teste`);
}

export async function rodarWhatsappAgora() {
  await exigirAdmin("mensagens");
  await rodadaWhatsapp("painel");
  redirect(`${PAGINA}?rodou=1#rodada`);
}
