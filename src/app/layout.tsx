import type { Metadata } from "next";
import { Inter, Poppins } from "next/font/google";
import "./globals.css";
import { Cabecalho } from "@/components/Cabecalho";
import { Rodape } from "@/components/Rodape";
import { AvisoDadosExemplo } from "@/components/AvisoDadosExemplo";
import { BarraCarregamento } from "@/components/carregando/BarraCarregamento";
import { BotaoAjuda } from "@/components/ajuda/BotaoAjuda";
import { ForaDoPainel } from "@/components/ForaDoPainel";
import { VoltarAoPainel } from "@/components/VoltarAoPainel";
import { RegistraOrigem } from "@/components/RegistraOrigem";
import { SinalOnline } from "@/components/SinalOnline";
import { GoogleAnalytics } from "@/components/GoogleAnalytics";
import { MetaPixel } from "@/components/MetaPixel";
import { AbrirNoNavegador } from "@/components/AbrirNoNavegador";

const titulo = Poppins({ subsets: ["latin"], weight: ["600", "700", "800"], variable: "--fonte-titulo" });
const texto = Inter({ subsets: ["latin"], variable: "--fonte-texto" });

export const metadata: Metadata = {
  title: { default: "Tecpro Multi Ensino | Cursos online com certificado", template: "%s | Tecpro Multi Ensino" },
  description: "Cursos online para você aprender no seu ritmo e conquistar seu certificado.",
  icons: { icon: "/icone.png" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={`${titulo.variable} ${texto.variable}`}>
      <body className="flex min-h-screen flex-col font-sans antialiased">
        <BarraCarregamento />
        {/* No painel (/admin) o site some: lá tem a barra preta própria do painel. */}
        <ForaDoPainel>
          <AvisoDadosExemplo />
          <Cabecalho />
        </ForaDoPainel>
        <main className="flex-1">{children}</main>
        <ForaDoPainel>
          <Rodape />
        </ForaDoPainel>
        {/* data-site-tecpro: o botão de ajuda da Tecpro não aparece na página do Forma Brasil. */}
        <div className="contents" data-site-tecpro>
          <BotaoAjuda />
        </div>
        {/* Quem abre pelo navegador do Instagram/Facebook recebe o pedido para abrir no Chrome/Safari. */}
        <AbrirNoNavegador />
        <VoltarAoPainel />
        <RegistraOrigem />
        <SinalOnline />
        <GoogleAnalytics />
        <MetaPixel />
      </body>
    </html>
  );
}
