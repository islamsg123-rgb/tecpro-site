import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Comprovantes das retiradas (Financeiro > Retiradas) podem ter até 4 MB.
  experimental: { serverActions: { bodySizeLimit: "5mb" } },
  // Arquivos lidos pelo gerador de PDF do certificado precisam ir junto na publicação.
  outputFileTracingIncludes: {
    "/certificados/[codigo]/pdf": ["./src/assets/fontes/**", "./src/assets/assinatura-coordenacao.png", "./public/logo-tecpro-transparente.png"],
  },
  images: {
    // As capas dos cursos vêm da plataforma da Escola Avançada (domínio ainda a confirmar).
    remotePatterns: [{ protocol: "https", hostname: "**" }],
  },
};

export default nextConfig;
