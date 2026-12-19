import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { bancoEmDemonstracao, db } from "@/lib/dados";
import { matriculasEntre } from "@/lib/dados/matriculas";
import { cobrancasParaRelatorio } from "@/lib/painel-resumo";
import { diaBR, inicioDoDia, somaDias } from "@/lib/periodo-painel";
import type { Cobranca } from "@/lib/pagamentos/tipos";

/**
 * Números do dia para o widget do celular (tela inicial do iPhone).
 * O widget não guarda senha, então o endereço é aberto, mas tem uma chave longa e secreta no caminho
 * (/api/w/<chave>). A chave NÃO fica no código (o repositório é público): vem de WIDGET_CHAVE, ou é
 * calculada a partir da chave secreta do banco. O endereço completo aparece só para o dono, em Configurações.
 * Só números somados do dia: nenhum nome, e-mail ou valor de pessoa.
 */

export interface NumerosDoDia {
  data: string;
  matriculas: number;
  alunosNovos: number;
  faturamento: number;
  vendas: number;
  atualizadoEm: number;
}

export function chaveWidget(): string | null {
  const fixa = process.env.WIDGET_CHAVE?.trim();
  if (fixa && fixa.length >= 24) return fixa;
  const segredo = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!segredo) return bancoEmDemonstracao ? "demonstracao-widget-tecpro" : null;
  return createHmac("sha256", segredo).update("tecpro-widget-numeros-do-dia-v1").digest("base64url").slice(0, 32);
}

export function chaveWidgetConfere(recebida: string): boolean {
  const certa = chaveWidget();
  if (!certa) return false;
  const a = Buffer.from(recebida);
  const b = Buffer.from(certa);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Conta linhas no banco sem trazer as linhas (barato). */
async function contar(tabela: "alunos" | "carrinhos", de: string, ate: string): Promise<number> {
  let q = db().from(tabela).select("*", { count: "exact", head: true });
  if (tabela === "alunos") q = q.gte("criado_em", de).lt("criado_em", ate);
  else q = q.eq("tipo", "curso").in("etapa", ["pago", "matriculado"]).gte("atualizado_em", de).lt("atualizado_em", ate);
  const { count, error } = await q;
  if (error) throw error;
  return count ?? 0;
}

const CINCO_MIN = 5 * 60_000;
const g = globalThis as unknown as { __numerosWidget?: { em: number; v: NumerosDoDia } };

/** Os mesmos números do painel (Matrículas por período e Financeiro > Vendas por período), guardados por 5 minutos. */
export async function numerosDoDia(): Promise<NumerosDoDia> {
  const hoje = diaBR();
  const guardado = g.__numerosWidget;
  if (guardado && guardado.v.data === hoje && Date.now() - guardado.em < CINCO_MIN) return guardado.v;

  const de = inicioDoDia(hoje);
  const ate = inicioDoDia(somaDias(hoje, 1));
  const [matr, cobrancas] = await Promise.all([
    bancoEmDemonstracao
      ? matriculasEntre(de, ate).then((m) => ({ matriculas: m.inscricoes.length, alunosNovos: m.alunosNovos.length }))
      : Promise.all([contar("carrinhos", de, ate), contar("alunos", de, ate)]).then(([matriculas, alunosNovos]) => ({ matriculas, alunosNovos })),
    cobrancasParaRelatorio().catch(() => null as Cobranca[] | null),
  ]);
  const pagasHoje = (cobrancas ?? []).filter((c) => c.situacao === "pago" && (c.pagoEm ?? "").slice(0, 10) === hoje);
  const centavos = pagasHoje.reduce((s, c) => s + c.valorCentavos, 0);

  const v: NumerosDoDia = {
    data: hoje,
    ...matr,
    // Se o Mercado Pago falhar agora, mantém o último faturamento do dia em vez de mostrar zero.
    faturamento: cobrancas ? centavos / 100 : guardado?.v.data === hoje ? guardado.v.faturamento : 0,
    vendas: cobrancas ? pagasHoje.length : guardado?.v.data === hoje ? guardado.v.vendas : 0,
    atualizadoEm: Date.now(),
  };
  g.__numerosWidget = { em: Date.now(), v };
  return v;
}
