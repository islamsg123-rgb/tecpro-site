import "server-only";
import { cache } from "react";
import { localidadesDosAlunos } from "@/lib/dados/painel";
import { getCursos, quantasAulas } from "./cursos";
import { listarCertificados, listarCertificadosPagos, listarAlunos, progressoPorAlunoCurso, ultimaAtividadePorAluno } from "./dados";
import { listarCadastrosGratis } from "./dados/links-divulgacao";
import { nomeCampanha } from "./origem";
import { listarCobrancas } from "./pagamentos";
import { financasDaVenda, obterTaxas } from "./taxas";
import { nomeForma } from "@/components/admin/EtiquetaSituacao";

import { diasDesde } from "./dias";
export { diasDesde };

export function dataBR(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso);
  return d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
}

/** Data e hora no horário de Brasília, ex.: "24/11/2026 às 14:35". Se só houver a data, mostra só a data. */
export function dataHoraBR(iso: string | null | undefined): string {
  if (!iso) return "";
  if (iso.length === 10) return dataBR(iso);
  const d = new Date(iso);
  const data = d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
  const hora = d.toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });
  return `${data} às ${hora}`;
}

/** Alunos com a data da última atividade nas aulas. Feito uma vez só por página, mesmo se vários quadros pedirem. */
export const alunosComAtividade = cache(async () => {
  const [alunos, atividade] = await Promise.all([listarAlunos(50_000), ultimaAtividadePorAluno()]);
  return alunos.map((a) => ({ ...a, ultimaAtividade: atividade.get(a.email) ?? null }));
});

/** Tabela para exportar (primeira linha = títulos). */
export async function tabelaParaExportar(tipo: string, url?: URL): Promise<string[][] | null> {
  if (tipo === "anuncios") return alunosDosAnuncios(url);
  if (tipo === "alunos") {
    const [alunos, locais] = await Promise.all([alunosComAtividade(), localidadesDosAlunos()]);
    return [
      ["Nome", "E-mail", "Cidade", "Estado", "Código na Escola Avançada", "Matriculado em", "Última atividade", "Dias sem estudar"],
      ...alunos.map((a) => [
        a.nome ?? "", a.email, locais.get(a.email)?.cidade ?? "", locais.get(a.email)?.estado ?? "",
        a.eaUsuarioId, dataBR(a.criadoEm), dataBR(a.ultimaAtividade),
        String(diasDesde(a.ultimaAtividade) ?? "nunca estudou"),
      ]),
    ];
  }
  if (tipo === "vendas") {
    const [vendas, taxas] = await Promise.all([listarCobrancas(50_000), obterTaxas()]);
    const r = (c: number) => (c / 100).toFixed(2).replace(".", ",");
    return [
      ["Data", "Pago em", "Descrição", "Cliente", "Forma", "Valor (R$)", "Taxa (R$)", "Fica para a Tecpro (R$)", "Taxa estimada?", "Dinheiro disponível em", "Situação", "Código do pagamento"],
      ...vendas.map((v) => {
        const f = v.situacao === "pago" ? financasDaVenda(v, taxas) : null;
        return [
          dataBR(v.criadoEm), v.situacao === "pago" ? dataBR(v.pagoEm) : "", v.descricao ?? "", v.cliente ?? "", nomeForma[v.forma] ?? v.forma,
          r(v.valorCentavos), f ? r(f.taxaCentavos) : "", f ? r(f.liquidoCentavos) : "", f ? (f.estimado ? "sim" : "não") : "",
          f?.liberaEm ? dataBR(f.liberaEm) : "", v.situacao, v.id,
        ];
      }),
    ];
  }
  if (tipo === "certificados") {
    const [emitidos, pagos, cursos] = await Promise.all([listarCertificados(5000), listarCertificadosPagos(), getCursos()]);
    const pago = new Set(pagos.map((p) => `${p.email}|${p.cursoId}`));
    const nomeCurso = (id: string) => cursos.find((c) => c.id === id)?.nome ?? `curso ${id}`;
    const naoEmitidos = pagos.filter((p) => !emitidos.some((e) => e.email === p.email && e.cursoId === p.cursoId));
    return [
      ["Código", "Aluno", "E-mail", "Curso", "Carga horária", "Emitido em", "Pago"],
      ...emitidos.map((c) => [c.codigo, c.nomeAluno, c.email, c.cursoNome, String(c.cargaHoraria), dataBR(c.emitidoEm), pago.has(`${c.email}|${c.cursoId}`) ? "sim" : "grátis"]),
      ...naoEmitidos.map((p) => ["(pago, ainda não emitido)", "", p.email, nomeCurso(p.cursoId), "", "", "sim"]),
    ];
  }
  return null;
}

/** CSV que o Excel brasileiro abre direto (separador ";" e acentos certos). */
export function paraCsv(linhas: string[][]): string {
  const cel = (v: string) => (/[";\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  // Evita que o Excel execute fórmulas vindas de dados digitados por alunos.
  const seguro = (v: string) => (/^[=+\-@]/.test(v) ? `'${v}` : v);
  return "﻿" + linhas.map((l) => l.map((v) => cel(seguro(v))).join(";")).join("\r\n");
}

/** Dia no horário de Brasília (AAAA-MM-DD), somando dias. */
function diaBRMais(dias: number): string {
  return new Date(Date.now() + dias * 86400000).toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
}

/**
 * Alunos que se matricularam num curso grátis vindo de um anúncio, entre ?de= e ?ate= (dias, horário de Brasília).
 * Sem datas: os últimos 7 dias até ontem. Uma linha por aluno e curso, com o que fez depois.
 */
async function alunosDosAnuncios(url?: URL): Promise<string[][]> {
  const dia = /^\d{4}-\d{2}-\d{2}$/;
  const de = url?.searchParams.get("de") ?? "";
  const ate = url?.searchParams.get("ate") ?? "";
  const inicio = dia.test(de) ? de : diaBRMais(-7);
  const fim = dia.test(ate) ? ate : diaBRMais(-1);
  const desde = new Date(`${inicio}T00:00:00-03:00`).toISOString();
  const antes = new Date(new Date(`${fim}T00:00:00-03:00`).getTime() + 86400000).toISOString();
  const [cadastros, alunos, progresso, pagos, cursos] = await Promise.all([
    listarCadastrosGratis(desde), listarAlunos(50_000), progressoPorAlunoCurso(), listarCertificadosPagos(), getCursos(),
  ]);
  const doAnuncio = cadastros.filter((c) => c.origem?.anuncio && c.em >= desde && c.em < antes).sort((a, b) => a.em.localeCompare(b.em));
  const nome = new Map(alunos.map((a) => [a.email.trim().toLowerCase(), a.nome ?? ""]));
  const pago = new Map(pagos.map((p) => [`${p.email.trim().toLowerCase()}|${p.cursoId}`, p.pagoEm]));
  const pagouAlgum = new Map<string, string>();
  for (const p of pagos) {
    const e = p.email.trim().toLowerCase();
    if (!pagouAlgum.has(e) || p.pagoEm < pagouAlgum.get(e)!) pagouAlgum.set(e, p.pagoEm);
  }
  const ids = [...new Set(doAnuncio.map((c) => c.cursoId))];
  const total = new Map<string, number>();
  for (let i = 0; i < ids.length; i += 8) {
    await Promise.all(ids.slice(i, i + 8).map(async (id) => total.set(id, await quantasAulas(id).catch(() => 0))));
  }
  const nomeCurso = (id: string) => cursos.find((c) => c.id === id)?.nome ?? `curso ${id}`;
  const seteDias = new Date(Date.now() - 7 * 86400000).toISOString();
  const vistos = new Set<string>();
  const linhas: string[][] = [];
  for (const c of doAnuncio) {
    const e = c.email.trim().toLowerCase();
    const k = `${e}|${c.cursoId}`;
    if (vistos.has(k)) continue;
    vistos.add(k);
    const p = progresso.get(k);
    const feitas = p?.aulas.size ?? 0;
    const t = total.get(c.cursoId) ?? 0;
    const situacao = t > 0 && feitas >= t ? "Concluiu" : !feitas ? "Não começou" : p && p.ultima >= seteDias ? "Estudando" : "Parou";
    const outro = !pago.has(k) && pagouAlgum.has(e);
    linhas.push([
      dataHoraBR(c.em), nome.get(e) ?? "", e, c.origem?.campanha ? nomeCampanha(c.origem.campanha) : "anúncio", nomeCurso(c.cursoId),
      String(feitas), t ? String(t) : "", t ? `${Math.min(100, Math.round((feitas / t) * 100))}%` : "", situacao, p?.ultima ? dataHoraBR(p.ultima) : "",
      pago.has(k) ? "sim" : outro ? "sim, de outro curso" : "não", dataHoraBR(pago.get(k) ?? (outro ? pagouAlgum.get(e) : "")),
    ]);
  }
  return [
    ["Matriculou em", "Nome", "E-mail", "Campanha", "Curso", "Aulas feitas", "Aulas do curso", "Progresso", "Situação", "Última aula", "Pagou certificado", "Pagou em"],
    ...linhas,
  ];
}
