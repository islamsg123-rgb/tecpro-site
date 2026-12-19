import type { Metadata } from "next";
import { ChamadaFinal, TopoInfo } from "@/components/PaginaInfo";
import { IconeCelular, IconeCertificado, IconeCheck, IconeLivro, IconePlay, IconeRelogio, IconeUsuarios } from "@/components/Icones";

export const metadata: Metadata = {
  title: "Como funciona",
  description: "Escolha um curso grátis, faça a matrícula em 1 minuto e estude pelo celular ou computador, no seu ritmo.",
};

const passos = [
  { icone: IconeLivro, titulo: "Escolha um curso grátis", texto: "Veja as aulas, a carga horária e o que você vai aprender. Os cursos marcados como grátis não custam nada para estudar." },
  { icone: IconeUsuarios, titulo: "Faça sua matrícula grátis", texto: "Só nome, e-mail e WhatsApp, em menos de 1 minuto. O acesso é liberado na hora, sem pagar nada." },
  { icone: IconePlay, titulo: "Assista às aulas", texto: "Cada aula tem um vídeo e uma provinha rápida. Assistiu a pelo menos 80% do vídeo e acertou a prova? A próxima aula é liberada." },
  { icone: IconeCertificado, titulo: "Conclua o curso", texto: "Quando terminar todas as aulas, você pode emitir o certificado de conclusão na sua área do aluno." },
];

const vantagens = [
  { icone: IconeCelular, texto: "Estude pelo celular, tablet ou computador" },
  { icone: IconeRelogio, texto: "No seu ritmo, no horário que quiser" },
  { icone: IconeCheck, texto: "Seu progresso fica salvo: continue de onde parou" },
  { icone: IconeLivro, texto: "Apostila e prova em cada aula para fixar o conteúdo" },
];

export default function ComoFunciona() {
  return (
    <>
      <TopoInfo
        rotulo="Como funciona"
        titulo={<>Estudar na Tecpro é <span className="text-laranja-500">grátis</span></>}
        texto="Você escolhe o curso, faz a matrícula grátis em 1 minuto e começa a estudar na hora, sem pagar nada pelas aulas."
      />

      <section className="mx-auto max-w-5xl px-4 py-16 sm:px-6">
        <ol className="grid gap-5 sm:grid-cols-2">
          {passos.map((p, i) => (
            <li key={p.titulo} className="relative rounded-3xl border border-slate-200 bg-white p-7 shadow-sm">
              <span className="absolute right-6 top-5 font-display text-5xl font-extrabold text-marca-900/[0.06]">{String(i + 1).padStart(2, "0")}</span>
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-marca-900 text-laranja-500"><p.icone /></span>
              <h2 className="mt-5 text-lg font-bold text-marca-900">{p.titulo}</h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{p.texto}</p>
            </li>
          ))}
        </ol>

        <ul className="mt-10 grid gap-3 sm:grid-cols-2">
          {vantagens.map(({ icone: I, texto }) => (
            <li key={texto} className="flex items-center gap-3 rounded-2xl bg-marca-50 p-4 font-semibold text-marca-900">
              <I className="h-6 w-6 shrink-0 text-laranja-600" /> {texto}
            </li>
          ))}
        </ul>
      </section>

      <ChamadaFinal titulo="Pronto para começar?" botao="Ver cursos grátis" href="/cursos?tipo=gratuitos" outro={{ texto: "Ir para Meus cursos", href: "/minha-conta" }} />
    </>
  );
}
