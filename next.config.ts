import type { NextConfig } from "next";

const PDF_CERTIFICADO = ["./src/assets/fontes/**", "./src/assets/assinatura-coordenacao.png", "./public/logo-tecpro-transparente.png"];

const nextConfig: NextConfig = {
  // Comprovantes das retiradas (Financeiro > Retiradas) podem ter até 4 MB.
  experimental: { serverActions: { bodySizeLimit: "5mb" } },
  // Arquivos lidos pelo gerador de PDF do certificado precisam ir junto na publicação.
  // Vale para todas as páginas: o PDF também é gerado fora do botão de baixar
  // (e-mail do certificado ao emitir, reenviar PDF no painel, rodadas automáticas).
  outputFileTracingIncludes: {
    "/**": PDF_CERTIFICADO,
  },
  images: {
    // As capas dos cursos vêm da plataforma da Escola Avançada (domínio ainda a confirmar).
    remotePatterns: [{ protocol: "https", hostname: "**" }],
  },
};

export default nextConfig;
