import type { NextConfig } from "next";

const PDF_CERTIFICADO = ["./src/assets/fontes/**", "./src/assets/assinatura-coordenacao.png", "./public/logo-tecpro-transparente.png"];

// Site do Programa Forma Brasil: o endereço formabrasil.tecpromultiensino.com.br abre a página /forma-brasil.
// Qualquer outra página nesse endereço vai para a loja da Tecpro (para não ter duas cópias do site).
const FORMA_BRASIL = [{ type: "host" as const, value: "formabrasil\\.tecpromultiensino\\.com\\.br" }];

const nextConfig: NextConfig = {
  async rewrites() {
    return { beforeFiles: [{ source: "/", has: FORMA_BRASIL, destination: "/forma-brasil" }], afterFiles: [], fallback: [] };
  },
  async redirects() {
    return [
      {
        // Páginas (endereços sem ponto) que não são a do Forma Brasil; arquivos como o logo continuam servidos aqui.
        source: "/:pagina((?!_next/|api/|forma-brasil$)[^.]+)",
        has: FORMA_BRASIL,
        destination: "https://www.tecpromultiensino.com.br/:pagina",
        permanent: false,
      },
    ];
  },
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
