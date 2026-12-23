import "server-only";
import { bancoEmDemonstracao, db } from "./dados";
import { rodadaEmailsCertificado, type RodadaCertificado } from "./lembrete-certificado";
import { garantirInicioDoPrazo, rodadaPrazo, type RodadaPrazo } from "./prazo-certificado";

/**
 * Rodada própria do certificado (separada dos lembretes de estudo desde 2026-12-09, porque a rodada única
 * das 10h era cortada em 5 minutos antes de chegar nos e-mails do certificado e no prazo de 30 dias).
 * Roda pelo cron /api/cron/certificado (9h, 12h, 15h e 18h, horário de Brasília) e pelo botão "Rodar agora"
 * em Mensagens > E-mails. Faz: e-mails 2 a 8 do certificado e depois o prazo de 30 dias.
 */

export interface UltimaRodadaCertificado {
  quando: string;
  origem: "automatico" | "painel";
  certificado: RodadaCertificado;
  prazo: RodadaPrazo;
  erroGeral: string | null;
}

const CHAVE = "certificado_ultima_rodada";
const gMem = globalThis as unknown as { __rodadaCertDemo?: UltimaRodadaCertificado };

export async function ultimaRodadaCertificado(): Promise<UltimaRodadaCertificado | null> {
  if (bancoEmDemonstracao) return gMem.__rodadaCertDemo ?? null;
  const { data } = await db().from("configuracoes_loja").select("valor").eq("chave", CHAVE).maybeSingle();
  return (data?.valor as UltimaRodadaCertificado) ?? null;
}

export async function rodarCertificado(origem: UltimaRodadaCertificado["origem"]): Promise<UltimaRodadaCertificado> {
  let erroGeral: string | null = null;
  // Na 1ª rodada depois de publicar o prazo, grava o dia em que ele começou a valer.
  await garantirInicioDoPrazo().catch((e) => (erroGeral = e instanceof Error ? e.message : String(e)));
  // E-mails primeiro (até ~3min50s), depois o prazo de 30 dias, que é rápido.
  const certificado = await rodadaEmailsCertificado();
  const prazo = await rodadaPrazo();
  const u: UltimaRodadaCertificado = { quando: new Date().toISOString(), origem, certificado, prazo, erroGeral };
  if (bancoEmDemonstracao) gMem.__rodadaCertDemo = u;
  else {
    await db().from("configuracoes_loja")
      .upsert({ chave: CHAVE, valor: u, atualizado_em: u.quando }, { onConflict: "chave" })
      .then(({ error }) => error && console.error("[rodada certificado] guardar", error.message));
  }
  return u;
}
