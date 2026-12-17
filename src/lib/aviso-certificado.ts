import "server-only";
import type { CursoDoAluno } from "./area-aluno";
import { situacaoCertificado } from "./certificados";
import { saldoCreditos } from "./dados";
import { conclusaoRegistrada, descontoDoCertificado } from "./lembrete-certificado";
import { obterConfigLembretes } from "./lembretes";
import { pacotesCertificado, type IdPacote } from "./pacotes-certificado";
import { dataCurta, dataLimite } from "./prazo-acesso";

/**
 * Aviso (janela) na área do aluno para quem concluiu curso gratuito e ainda não emitiu o certificado.
 * Pedido do dono (2026-12-17): quem volta à área do aluno costuma começar outro curso, então é a hora de lembrar.
 * Aparece no máximo 1 vez por dia (controle no navegador, ver AvisoCertificado.tsx).
 *
 * Pacote indicado pelo número de cursos concluídos sem certificado:
 *  1 = Individual (e sugere o Essencial para os próximos); 2 ou 3 = Essencial; 4 ou mais = Profissional.
 * Preços sempre os reais da loja; o Individual com desconto só se o aluno estiver no desconto dos e-mails.
 */

export interface DadosAvisoCertificado {
  cursos: { nome: string; slug: string }[];
  /** Curso com o prazo mais perto: o botão leva para o certificado dele. */
  slug: string;
  /** Data (dd/mm/aaaa) em que o curso com o prazo mais perto sai da conta. null = regra desligada. */
  prazo: string | null;
  creditos: number;
  indicado: {
    id: IdPacote;
    nome: string;
    quantidade: number;
    precoCentavos: number;
    /** Preço riscado (desconto dos e-mails), quando houver. */
    precoCheioCentavos: number | null;
    porCertificadoCentavos: number;
    /** Quanto economiza em relação a pagar os cursos concluídos um a um. 0 = não mostrar. */
    economiaCentavos: number;
    /** Até quando vale o desconto (dd/mm), só no Individual com desconto. */
    descontoAte: string | null;
  };
  /** Com 1 curso: o Essencial como sugestão para quem vai fazer mais cursos. */
  sugestao: { nome: string; quantidade: number; precoCentavos: number; porCertificadoCentavos: number } | null;
}

export async function dadosAvisoCertificado(email: string, cursos: CursoDoAluno[]): Promise<DadosAvisoCertificado | null> {
  try {
    const concluidos = cursos.filter((c) => c.total > 0 && c.feitas >= c.total);
    if (!concluidos.length) return null;
    const situacoes = await Promise.all(concluidos.map((c) => situacaoCertificado(email, c).catch(() => null)));
    const pendentes = concluidos.filter((_, i) => situacoes[i]?.estado === "aguardando_pagamento" && situacoes[i]?.regra.modo === "pago");
    if (!pendentes.length) return null;

    const [cfgPrazo, conclusoes, descontos, pacotes, creditos] = await Promise.all([
      obterConfigLembretes().then((c) => c.certificado.prazo).catch(() => null),
      Promise.all(pendentes.map((c) => conclusaoRegistrada(email, c.curso.id).catch(() => null))),
      Promise.all(pendentes.map((c) => descontoDoCertificado(email, c.curso.id))),
      pacotesCertificado(),
      saldoCreditos(email).catch(() => 0),
    ]);

    // Data real em que o curso sai da conta: só para conclusões já registradas (são as que a rodada do prazo de 30 dias
    // enxerga). Sem registro, não mostramos data nenhuma, para não inventar prazo.
    const prazos = conclusoes.map((em) => (cfgPrazo?.ligado && em ? dataLimite(em, cfgPrazo.inicio) : null));

    // Mais urgente primeiro (prazo mais perto).
    const ordem = pendentes.map((c, i) => ({ c, prazo: prazos[i], desconto: descontos[i] }))
      .sort((a, b) => (a.prazo?.getTime() ?? Infinity) - (b.prazo?.getTime() ?? Infinity));
    const primeiro = ordem[0];
    const n = ordem.length;

    const individual = pacotes.find((p) => p.id === "individual")!;
    const essencial = pacotes.find((p) => p.id === "essencial")!;
    const profissional = pacotes.find((p) => p.id === "profissional")!;
    // Quanto custaria pagar cada curso concluído no Individual (com o desconto dos e-mails onde houver).
    const separado = ordem.reduce((t, x) => t + Math.min(individual.precoCentavos, x.desconto?.precoCentavos ?? Infinity), 0);

    let indicado: DadosAvisoCertificado["indicado"];
    if (n === 1) {
      const d = primeiro.desconto && primeiro.desconto.precoCentavos < individual.precoCentavos ? primeiro.desconto : null;
      indicado = {
        id: "individual", nome: individual.nome, quantidade: 1,
        precoCentavos: d ? d.precoCentavos : individual.precoCentavos,
        precoCheioCentavos: d ? individual.precoCentavos : null,
        porCertificadoCentavos: d ? d.precoCentavos : individual.precoCentavos,
        economiaCentavos: 0,
        descontoAte: d ? d.ate.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit" }) : null,
      };
    } else {
      const p = n <= 3 ? essencial : profissional;
      indicado = {
        id: p.id, nome: p.nome, quantidade: p.quantidade, precoCentavos: p.precoCentavos, precoCheioCentavos: null,
        porCertificadoCentavos: p.porCertificadoCentavos,
        economiaCentavos: Math.max(0, separado - p.precoCentavos),
        descontoAte: null,
      };
    }

    return {
      cursos: ordem.map((x) => ({ nome: x.c.curso.nome, slug: x.c.curso.slug })),
      slug: primeiro.c.curso.slug,
      prazo: primeiro.prazo ? dataCurta(primeiro.prazo) : null,
      creditos,
      indicado,
      sugestao: n === 1
        ? { nome: essencial.nome, quantidade: essencial.quantidade, precoCentavos: essencial.precoCentavos, porCertificadoCentavos: essencial.porCertificadoCentavos }
        : null,
    };
  } catch (e) {
    // O aviso é um extra: se algo falhar, a página "Meus cursos" abre normalmente, sem ele.
    console.error("[aviso certificado]", e instanceof Error ? e.message : e);
    return null;
  }
}
