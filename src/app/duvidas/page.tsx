import type { Metadata } from "next";
import { Duvidas } from "@/components/Duvidas";
import { ChamadaFinal, TopoInfo } from "@/components/PaginaInfo";
import { PERGUNTAS_FREQUENTES } from "@/lib/duvidas";

export const metadata: Metadata = { title: "Dúvidas frequentes", description: "Respostas para as dúvidas mais comuns sobre matrícula, aulas, provas e certificado." };

export default function PaginaDuvidas() {
  return (
    <>
      <TopoInfo rotulo="Dúvidas" titulo="Perguntas frequentes" texto="Toque na pergunta para ver a resposta. Não achou? Use o botão de ajuda no canto da tela." />
      <section className="mx-auto max-w-3xl px-4 py-14 sm:px-6">
        <Duvidas perguntas={PERGUNTAS_FREQUENTES} />
      </section>
      <ChamadaFinal titulo="Bons estudos!" botao="Ir para Meus cursos" href="/minha-conta" outro={{ texto: "Ver cursos", href: "/cursos" }} />
    </>
  );
}
