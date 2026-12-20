"use server";

import { revalidatePath } from "next/cache";
import { redirect, unstable_rethrow } from "next/navigation";
import { cursoDoAluno, cursosDoAluno, exigirAluno } from "@/lib/area-aluno";
import { definirAulaConcluida, marcarEtapa, obterAluno, obterConfigLoja, usarCredito } from "@/lib/dados";
import { registrarPesquisa } from "@/lib/dados/painel";
import { PCT_MINIMO_VIDEO, situacaoDaAula } from "@/lib/regras-aula";
import { emitirCertificado, limparNome, situacaoCertificado } from "@/lib/certificados";
import { corrigir, type EstadoProva } from "@/lib/provas";
import { certificadoLiberado } from "@/lib/lembrete-certificado";
import { salvarAnotacao } from "@/lib/anotacoes";
import { entrarNaPreLista } from "@/lib/carteirinha";
import { certificadosEmitidos } from "@/lib/dados/online";

/** Aula pelo id, só se estiver liberada (as anteriores concluídas). */
async function aulaLiberada(slug: string, aulaId: string) {
  const aluno = await exigirAluno();
  const c = await cursoDoAluno(aluno.email, slug);
  const i = c.aulas.findIndex((a) => a.id === aulaId);
  if (i < 0 || i > c.liberadaAte) return null;
  return { aluno, c, i };
}

/**
 * Conclui a aula (e vai para a próxima). Só conclui se o aluno cumpriu as regras:
 * vídeo assistido (80%) e prova com todas as questões certas. Conferido no servidor.
 */
export async function alternarAula(f: FormData) {
  const slug = String(f.get("slug"));
  const aulaId = String(f.get("aulaId"));
  const irPara = String(f.get("irPara") ?? "");
  const x = await aulaLiberada(slug, aulaId);
  if (!x) return;
  const { aluno, c, i } = x;
  if (!c.concluidas.has(aulaId)) {
    const s = await situacaoDaAula(aluno.email, c, i);
    if (!s.videoOk || !s.provaOk) return;
    await definirAulaConcluida(aluno.email, c.curso.id, aulaId, true);
    revalidatePath("/minha-conta", "layout");
  }
  // ?feita= mostra na próxima aula a faixa "Aula concluída!" com a medalha (CelebracaoAula).
  if (irPara && c.aulas[i + 1]?.id === irPara) redirect(`/minha-conta/cursos/${slug}/aulas/${encodeURIComponent(irPara)}?feita=${encodeURIComponent(aulaId)}`);
}

/** Marca quando o aluno abriu a aula (usado para conferir o tempo mínimo). */
export async function iniciarAula(slug: string, aulaId: string): Promise<void> {
  const x = await aulaLiberada(slug, aulaId);
  if (!x) return;
  await marcarEtapa(x.aluno.email, x.c.curso.id, aulaId, "inicio");
}

/**
 * O player informa quanto do vídeo foi assistido. O servidor confere se é plausível:
 * pelo menos 80% assistido e tempo real desde a abertura da aula compatível
 * (aceita assistir até 2x mais rápido).
 */
export async function registrarVideo(slug: string, aulaId: string, assistidoSeg: number, duracaoSeg: number): Promise<boolean> {
  const x = await aulaLiberada(slug, aulaId);
  if (!x) return false;
  const { aluno, c, i } = x;
  if (!(duracaoSeg > 0) || !(assistidoSeg >= 0)) return false;
  if (assistidoSeg < PCT_MINIMO_VIDEO * duracaoSeg) return false;
  const s = await situacaoDaAula(aluno.email, c, i);
  if (s.tipo !== "panda") return false;
  if (s.videoOk) return true;
  const decorrido = s.inicio ? (Date.now() - s.inicio.getTime()) / 1000 : 0;
  if (decorrido + 5 < (PCT_MINIMO_VIDEO * duracaoSeg) / 2) return false;
  await marcarEtapa(aluno.email, c.curso.id, aulaId, "video");
  return true;
}

/**
 * Emite o certificado com o nome do cadastro. O aluno não pode trocar o nome:
 * se estiver errado, fala com o suporte, que corrige na ficha do aluno no painel.
 */
export async function emitir(f: FormData) {
  const aluno = await exigirAluno();
  const slug = String(f.get("slug"));
  const nome = limparNome((await obterAluno(aluno.email))?.nome ?? "");
  if (nome.split(" ").length < 2) redirect(`/minha-conta/cursos/${slug}?erroNome=1#certificado`);
  const c = await cursoDoAluno(aluno.email, slug);
  await emitirCertificado(aluno.email, c, nome);
  revalidatePath("/minha-conta", "layout");
  redirect(`/minha-conta/cursos/${slug}#certificado`);
}

/** Corrige a prova de uma aula no servidor (o gabarito não vai para o navegador). */
export async function corrigirProva(_anterior: EstadoProva, f: FormData): Promise<EstadoProva> {
  const slug = String(f.get("slug"));
  const aulaId = String(f.get("aulaId"));
  const total = Number(f.get("total")) || 0;
  const respostas = Array.from({ length: Math.min(total, 200) }, (_, k) => {
    const v = f.get(`q${k}`);
    return v === null ? -1 : Number(v);
  });
  try {
    const x = await aulaLiberada(slug, aulaId);
    if (!x) return { erro: "Esta aula ainda não está liberada. Atualize a página e tente de novo.", respostas };
    const { aluno, c, i } = x;
    const r = corrigir(c.curso.nome, i, c.aulas[i].titulo, respostas);
    if (!r) return { erro: "Não encontramos a prova desta aula. Atualize a página e tente de novo.", respostas };
    if (r.aprovado) await marcarEtapa(aluno.email, c.curso.id, aulaId, "prova");
    return r;
  } catch (e) {
    // Login vencido etc.: o Next precisa desse "erro" para redirecionar.
    unstable_rethrow(e);
    // Escola Avançada ou banco fora do ar por um instante: avisa o aluno em vez de derrubar a página.
    console.error("[prova] falha ao corrigir:", e instanceof Error ? e.message : e);
    return { erro: "Não conseguimos corrigir agora (a conexão falhou). Suas respostas continuam marcadas: clique em Corrigir de novo.", respostas };
  }
}

/* ---------- Pesquisa de satisfação (opcional, botão nas aulas) ---------- */

export async function enviarPesquisa(_: { ok?: boolean; erro?: string }, f: FormData): Promise<{ ok?: boolean; erro?: string }> {
  const aluno = await exigirAluno();
  const nota = Number(f.get("nota"));
  if (!Number.isInteger(nota) || nota < 1 || nota > 5) return { erro: "Escolha de 1 a 5 estrelas." };
  const rec = String(f.get("recomenda") ?? "");
  const recomenda = rec === "" ? null : Number(rec);
  const slug = String(f.get("slug") ?? "");
  const aulaId = String(f.get("aulaId") ?? "");
  try {
    const c = slug ? await cursoDoAluno(aluno.email, slug) : null;
    const registro = await obterAluno(aluno.email);
    await registrarPesquisa({
      email: aluno.email,
      nome: registro?.nome ?? null,
      cursoId: c?.curso.id ?? null,
      cursoNome: c?.curso.nome ?? null,
      aulaTitulo: c?.aulas.find((a) => a.id === aulaId)?.titulo ?? null,
      nota,
      recomenda: recomenda !== null && Number.isInteger(recomenda) && recomenda >= 0 && recomenda <= 10 ? recomenda : null,
      comentario: String(f.get("comentario") ?? "").trim().slice(0, 1500) || null,
    });
    return { ok: true };
  } catch (e) {
    console.error("[pesquisa]", e instanceof Error ? e.message : e);
    return { erro: "Não conseguimos enviar agora. Tente de novo mais tarde." };
  }
}

/* ---------- Usar um certificado do pacote comprado ---------- */

export async function usarCreditoCertificado(f: FormData) {
  const aluno = await exigirAluno();
  const slug = String(f.get("slug") ?? "");
  const c = await cursoDoAluno(aluno.email, slug);
  const s = await situacaoCertificado(aluno.email, c);
  // Só vale para curso concluído que está esperando o pagamento do certificado.
  if (s.estado === "aguardando_pagamento" && (await usarCredito(aluno.email, c.curso.id))) await certificadoLiberado(aluno.email, c.curso.id);
  revalidatePath(`/minha-conta/cursos/${slug}`);
  redirect(`/minha-conta/cursos/${slug}#certificado`);
}

/** Salva as anotações do aluno nesta aula (bloco "Minhas anotações"). Devolve false se não conseguiu. */
export async function guardarAnotacao(slug: string, aulaId: string, texto: string): Promise<boolean> {
  try {
    const aluno = await exigirAluno();
    const c = await cursoDoAluno(aluno.email, slug);
    if (!c.aulas.some((a) => a.id === aulaId)) return false;
    await salvarAnotacao(aluno.email, c.curso.id, aulaId, String(texto ?? ""));
    return true;
  } catch (e) {
    unstable_rethrow(e);
    console.error("anotacao", e);
    return false;
  }
}

/** Botão "Quero a minha" da carteirinha: coloca o aluno na pré-lista (com o que ele já cumpre hoje). */
export async function quererCarteirinha(): Promise<boolean> {
  try {
    const aluno = await exigirAluno();
    if ((await obterConfigLoja())?.carteirinhaLigada === false) return false;
    const [registro, cursos, certificados] = await Promise.all([
      obterAluno(aluno.email).catch(() => null),
      cursosDoAluno(aluno.email).catch(() => []),
      certificadosEmitidos([aluno.email.trim().toLowerCase()]).catch(() => new Set<string>()),
    ]);
    await entrarNaPreLista({
      email: aluno.email,
      nome: registro?.nome ?? null,
      tinhaCertificado: certificados.size > 0,
      estavaEstudando: cursos.some((c) => c.pct < 100),
    });
    revalidatePath("/minha-conta");
    return true;
  } catch (e) {
    unstable_rethrow(e);
    console.error("carteirinha", e);
    return false;
  }
}
