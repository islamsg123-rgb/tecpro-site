import type { NextConfig } from "next";

const PDF_CERTIFICADO = ["./src/assets/fontes/**", "./src/assets/assinatura-coordenacao.png", "./public/logo-tecpro-transparente.png"];

// Site do Programa Forma Brasil: o endereço formabrasil.tecpromultiensino.com.br abre a página /forma-brasil.
// Qualquer outra página nesse endereço vai para a loja da Tecpro (para não ter duas cópias do site).
const FORMA_BRASIL = [{ type: "host" as const, value: "formabrasil\\.tecpromultiensino\\.com\\.br" }];

const SEM_BUSCA_NEM_AREA = [{ type: "query" as const, key: "busca" }, { type: "query" as const, key: "categoria" }];

const nextConfig: NextConfig = {
  async rewrites() {
    return {
      beforeFiles: [
        { source: "/", has: FORMA_BRASIL, destination: "/forma-brasil" },
        // Catálogo sem busca nem área escolhida: usa a página guardada pronta (src/app/catalogo/[tipo]).
        // O endereço que a pessoa vê continua /cursos. Com busca ou área, abre src/app/cursos/page.tsx.
        { source: "/cursos", missing: [...SEM_BUSCA_NEM_AREA, { type: "query", key: "tipo" }], destination: "/catalogo/todos" },
        { source: "/cursos", has: [{ type: "query", key: "tipo", value: "gratuitos" }], missing: SEM_BUSCA_NEM_AREA, destination: "/catalogo/gratuitos" },
        { source: "/cursos", has: [{ type: "query", key: "tipo", value: "pagos" }], missing: SEM_BUSCA_NEM_AREA, destination: "/catalogo/pagos" },
      ],
      afterFiles: [],
      fallback: [],
    };
  },
  // Imagens e vídeo da pasta public: o navegador guarda por 7 dias em vez de perguntar "mudou?" a cada página
  // (só o ícone da aba gerava ~90 mil pedidos por dia). Se trocar uma imagem, use um nome de arquivo novo.
  async headers() {
    const guardar = [{ key: "Cache-Control", value: "public, max-age=604800, stale-while-revalidate=86400" }];
    return [
      { source: "/:arquivo([^/]+\\.(?:png|jpg|jpeg|webp|svg|ico))", headers: guardar },
      { source: "/video/:arquivo", headers: guardar },
    ];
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
