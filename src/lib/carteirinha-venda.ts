import "server-only";
import { eAdmin } from "./admin";
import { cursosDoAluno } from "./area-aluno";
import { vendaCarteirinhaLigada } from "./carteirinha";
import { obterConfigLoja } from "./dados";
import { certificadosEmitidos } from "./dados/online";

/**
 * Venda da carteirinha de estudante da FESN dentro da área do aluno.
 * O pagamento é da Monetizze (a Tecpro é afiliada) e abre dentro da nossa página.
 * Começa desligada: Configurações da loja > "Vender a carteirinha".
 */

/** Código de afiliado da Tecpro na Monetizze: é ele que garante a comissão. */
const AFILIADO = "AHC25248426";

export interface OpcaoCarteirinha {
  id: "fisica" | "digital";
  nome: string;
  precoCentavos: number;
  itens: string[];
  destaque?: string;
  /** Checkout da Monetizze já com o código de afiliado. */
  checkout: string;
}

const checkout = (produto: string) => `https://pay.monetizze.com.br/${produto}?mcr=${AFILIADO}&src=site-tecpro`;

/** Preços da FESN em 25/12/2026. Se ela mudar o preço, ajustar aqui e o "a partir de" em AvisoCarteirinha e /carteirinha (quem cobra é a Monetizze). */
export const OPCOES_CARTEIRINHA: OpcaoCarteirinha[] = [
  {
    id: "fisica",
    nome: "Física + digital",
    precoCentavos: 6590,
    destaque: "Mais segura na portaria",
    itens: ["Cartão entregue em casa, com frete grátis", "Versão digital no celular", "Validação por QR Code"],
    checkout: checkout("KAF335276"),
  },
  {
    id: "digital",
    nome: "Só digital",
    precoCentavos: 3990,
    itens: ["No aplicativo da FESN, Android e iPhone", "Validação por QR Code", "Alguns eventos podem pedir a física"],
    checkout: checkout("KZZ361721"),
  },
];

/** Quem pode abrir a tela de pedido. Desligada, só quem cuida da loja no painel vê (para testar). */
export async function acessoVendaCarteirinha(): Promise<"aberta" | "previa" | null> {
  if (vendaCarteirinhaLigada(await obterConfigLoja().catch(() => null))) return "aberta";
  return (await eAdmin("loja").catch(() => false)) ? "previa" : null;
}

/** Os 2 requisitos definidos pela Tecpro e os cursos em andamento (que valem para o comprovante). */
export async function requisitosCarteirinha(email: string) {
  const [cursos, certificados] = await Promise.all([cursosDoAluno(email), certificadosEmitidos([email.trim().toLowerCase()])]);
  const emAndamento = cursos.filter((c) => c.total > 0 && c.pct < 100);
  return { temCertificado: certificados.size > 0, emAndamento, cumpre: certificados.size > 0 && emAndamento.length > 0 };
}

/** Dia 31 de março do ano seguinte à emissão (Lei 12.933/2013, art. 1º, § 6º). */
export function validadeCarteirinha(hoje = new Date()): string {
  const ano = Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/Sao_Paulo", year: "numeric" }).format(hoje));
  return `31/03/${ano + 1}`;
}
