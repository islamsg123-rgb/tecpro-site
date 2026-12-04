"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exigirAdmin } from "@/lib/admin";
import {
  apagarRetirada, guardarComprovante, MAX_COMPROVANTE, obterConfigRetiradas, salvarConfigRetiradas, salvarRetirada,
  TIPOS, TIPOS_COMPROVANTE, type Comprovante, type TipoRetirada,
} from "@/lib/dados/retiradas";

const ehDia = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T12:00:00Z`));
const texto = (v: FormDataEntryValue | null, max: number) => String(v ?? "").trim().replace(/\s+/g, " ").slice(0, max);

/** "1.234,56", "1234,56" ou "1234.56" -> centavos. */
function centavos(v: FormDataEntryValue | null): number {
  let s = String(v ?? "").replace(/[R$\s]/g, "");
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  const n = Number(s);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : 0;
}

/** Volta para a lista mantendo o período que estava aberto. */
function voltar(f: FormData, extra: string) {
  const q = new URLSearchParams(String(f.get("voltar") ?? ""));
  for (const [k, v] of new URLSearchParams(extra)) q.set(k, v);
  redirect(`/admin/financeiro/retiradas?${q.toString()}`);
}

export async function lancarRetiradaAcao(f: FormData) {
  const quem = await exigirAdmin("financeiro");
  const tipo = String(f.get("tipo")) as TipoRetirada;
  const dia = String(f.get("dia") ?? "");
  const valorCentavos = centavos(f.get("valor"));
  const destino = texto(tipo === "socio" ? f.get("socio") : f.get("destino"), 80);
  if (!(tipo in TIPOS) || !ehDia(dia) || !valorCentavos || valorCentavos > 100_000_000) return voltar(f, "erro=dados");
  if (tipo === "socio" && !destino) return voltar(f, "erro=socio");

  let comprovante: Comprovante | null = null;
  const arq = f.get("comprovante");
  if (arq instanceof File && arq.size > 0) {
    if (!TIPOS_COMPROVANTE.includes(arq.type)) return voltar(f, "erro=arquivo");
    if (arq.size > MAX_COMPROVANTE) return voltar(f, "erro=grande");
    try {
      comprovante = await guardarComprovante(arq, dia);
    } catch (e) {
      console.error("[retiradas] comprovante", e instanceof Error ? e.message : e);
      return voltar(f, "erro=envio");
    }
  }

  await salvarRetirada({ dia, valorCentavos, tipo, destino, obs: texto(f.get("obs"), 300), comprovante, lancadoPor: quem.email });
  revalidatePath("/admin/financeiro/retiradas");
  voltar(f, "salvo=1");
}

export async function apagarRetiradaAcao(f: FormData) {
  await exigirAdmin("financeiro");
  const dia = String(f.get("dia") ?? "");
  const id = String(f.get("id") ?? "");
  if (ehDia(dia) && /^[\w-]{1,40}$/.test(id)) await apagarRetirada(dia, id);
  revalidatePath("/admin/financeiro/retiradas");
  voltar(f, "apagado=1");
}

/** Salva os nomes dos sócios e a divisão combinada (a soma precisa dar 100%). */
export async function salvarDivisaoAcao(f: FormData) {
  await exigirAdmin("financeiro");
  const pct = (v: FormDataEntryValue | null) => {
    const n = Number(String(v ?? "").replace("%", "").replace(",", ".").trim());
    return Number.isFinite(n) && n >= 0 && n <= 100 ? Math.round(n * 100) / 100 : NaN;
  };
  const nomes = f.getAll("socioNome").map((v) => texto(v, 40));
  const pcts = f.getAll("socioPct").map(pct);
  const socios = nomes.map((nome, i) => ({ nome, pct: pcts[i] })).filter((s) => s.nome);
  const escolaPct = pct(f.get("escolaPct"));
  if (!socios.length || socios.some((s) => Number.isNaN(s.pct)) || Number.isNaN(escolaPct)) redirect("/admin/financeiro/retiradas/divisao?erro=dados");
  const soma = socios.reduce((s, x) => s + x.pct, 0) + escolaPct;
  if (Math.abs(soma - 100) > 0.01) redirect(`/admin/financeiro/retiradas/divisao?erro=soma&soma=${soma}`);
  const atual = await obterConfigRetiradas();
  await salvarConfigRetiradas({ ...atual, socios, escolaPct, definida: true });
  revalidatePath("/admin/financeiro/retiradas", "layout");
  redirect("/admin/financeiro/retiradas/divisao?salvo=1");
}
