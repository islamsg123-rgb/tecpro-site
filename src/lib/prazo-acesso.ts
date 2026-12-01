/**
 * Regra do prazo de acesso (pedido do dono, 2026-12-01; está nos Termos de uso, item 5):
 * quem conclui um curso gratuito e não paga o certificado fica com o curso e o progresso por 30 dias.
 * Pagou (ou usou crédito de pacote) = acesso para sempre. Cursos pagos não entram (o certificado é grátis).
 * Quem concluiu antes da regra existir conta os 30 dias a partir do dia em que ela começou a valer.
 */
export const PRAZO_DIAS = 30;
const DIA = 24 * 3_600_000;

/** Marca gravada em cursos_removidos.removido_por quando o curso sai pelo prazo. */
export const REMOVIDO_PELO_PRAZO = "prazo-30-dias";

/** Dia em que o curso sai da conta: 30 dias depois da conclusão (ou do início da regra, o que for mais tarde). */
export function dataLimite(concluidoEm: string | Date, inicioRegra: string | null): Date {
  const concluiu = new Date(concluidoEm).getTime();
  const inicio = inicioRegra ? new Date(inicioRegra).getTime() : Date.now();
  return new Date(Math.max(concluiu, inicio) + PRAZO_DIAS * DIA);
}

export const dataCurta = (d: Date | string) => new Date(d).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
