"use server";

import { revalidatePath } from "next/cache";
import { eAdmin } from "@/lib/admin";
import { removerLinkDivulgacao, salvarLinkDivulgacao, type LinkDivulgacao } from "@/lib/dados/links-divulgacao";
import { LUGARES, limparCampanha } from "@/lib/lugares-divulgacao";

const CAMINHO = "/admin/financeiro/origem";

/** Botão "Salvar na minha lista" do gerador de links. */
export async function salvarLink(dados: { nome: string; lugarId: string; caminho: string; paginaNome: string }): Promise<{ link?: LinkDivulgacao; erro?: string }> {
  if (!(await eAdmin("financeiro"))) return { erro: "Sem permissão." };
  const nome = String(dados.nome ?? "").replace(/\s+/g, " ").trim().slice(0, 60);
  const campanha = limparCampanha(nome);
  if (!campanha) return { erro: "Dê um nome ao link (ex.: Bio do Instagram) para saber de onde veio cada pessoa." };
  const lugar = LUGARES.find((l) => l.id === dados.lugarId);
  const caminho = String(dados.caminho ?? "/");
  if (!lugar || !caminho.startsWith("/") || caminho.startsWith("//")) return { erro: "Escolha onde vai postar e a página." };
  try {
    const link = await salvarLinkDivulgacao({
      nome, canal: lugar.fonte, anuncio: lugar.anuncio, campanha, lugar: lugar.rotulo,
      caminho: caminho.slice(0, 200), paginaNome: String(dados.paginaNome ?? "").slice(0, 120),
    });
    revalidatePath(CAMINHO);
    return { link };
  } catch (e) {
    console.error("[links-divulgacao]", e instanceof Error ? e.message : e);
    return { erro: "Não consegui salvar agora. Tente de novo em instantes." };
  }
}

/** "Tirar da lista": as visitas, cadastros e compras continuam contando, só o link sai da lista. */
export async function removerLink(id: string): Promise<boolean> {
  if (!(await eAdmin("financeiro"))) return false;
  try {
    await removerLinkDivulgacao(String(id));
    revalidatePath(CAMINHO);
    return true;
  } catch (e) {
    console.error("[links-divulgacao]", e instanceof Error ? e.message : e);
    return false;
  }
}
