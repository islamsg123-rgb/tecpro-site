import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ChamadaFinal, TopoInfo } from "@/components/PaginaInfo";
import { IconeCheck } from "@/components/Icones";

export const metadata: Metadata = {
  title: "Certificado",
  description: "Como é o certificado de conclusão da Tecpro: frente com seus dados e QR Code, verso com o conteúdo do curso, PDF para baixar.",
};

const frente = [
  "Seu nome completo e CPF",
  "Nome do curso e carga horária",
  "Data de conclusão",
  "Código de verificação e QR Code",
  "Assinatura da coordenação e CNPJ da Tecpro",
];
const verso = ["Conteúdo programático: a lista das aulas que você concluiu"];
const comoRecebe = [
  { t: "Conclua todas as aulas", d: "Assim que a última aula for concluída, o certificado fica disponível no curso, na sua área do aluno." },
  { t: "Emita na área do aluno", d: "O certificado sai na hora, com o nome do seu cadastro." },
  { t: "Baixe e compartilhe", d: "Você baixa o PDF para imprimir ou enviar, e também recebe uma cópia por e-mail." },
  { t: "Validação online", d: "Qualquer pessoa (uma empresa, por exemplo) confere se ele é verdadeiro pelo código ou pelo QR Code." },
];

export default function SobreCertificado() {
  return (
    <>
      <TopoInfo
        rotulo="Certificado"
        titulo="Concluiu? Seu certificado sai na hora."
        texto="Um certificado de conclusão com frente e verso, em PDF, que pode ser conferido online por qualquer pessoa."
      />

      <section className="mx-auto grid max-w-6xl gap-12 px-4 py-16 sm:px-6 lg:grid-cols-2 lg:items-center">
        <figure className="mx-auto w-full max-w-lg space-y-4">
          <Image src="/certificado-exemplo-frente.jpg" alt="Frente do certificado Tecpro com nome, curso, carga horária e código de verificação" width={1287} height={910} className="w-full rounded-xl shadow-xl ring-1 ring-slate-200" />
          <figcaption className="text-center text-xs font-semibold text-slate-500">Frente (exemplo)</figcaption>
          <Image src="/certificado-exemplo-verso.jpg" alt="Verso do certificado com o conteúdo programático do curso" width={1287} height={910} className="w-full rounded-xl shadow-xl ring-1 ring-slate-200" />
          <figcaption className="text-center text-xs font-semibold text-slate-500">Verso (exemplo)</figcaption>
        </figure>

        <div>
          <h2 className="text-2xl font-extrabold text-marca-900">O que vem no certificado</h2>
          <p className="mt-5 text-sm font-bold uppercase tracking-widest text-laranja-600">Frente</p>
          <ul className="mt-3 space-y-2 text-slate-700">
            {frente.map((t) => <li key={t} className="flex items-start gap-2"><IconeCheck className="mt-0.5 h-5 w-5 shrink-0 text-laranja-500" /> {t}</li>)}
          </ul>
          <p className="mt-6 text-sm font-bold uppercase tracking-widest text-laranja-600">Verso</p>
          <ul className="mt-3 space-y-2 text-slate-700">
            {verso.map((t) => <li key={t} className="flex items-start gap-2"><IconeCheck className="mt-0.5 h-5 w-5 shrink-0 text-laranja-500" /> {t}</li>)}
          </ul>
          <p className="mt-6 rounded-2xl bg-marca-50 p-4 text-sm text-slate-600">
            Confira bem seu nome no cadastro: é ele que sai no certificado.
          </p>
        </div>
      </section>

      <section className="bg-white py-16">
        <div className="mx-auto max-w-5xl px-4 sm:px-6">
          <h2 className="text-center text-2xl font-extrabold text-marca-900 sm:text-3xl">Como você recebe</h2>
          <ol className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {comoRecebe.map((p, i) => (
              <li key={p.t} className="rounded-3xl border border-slate-200 bg-marca-50/50 p-6">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-marca-900 font-bold text-laranja-500">{i + 1}</span>
                <h3 className="mt-4 font-bold text-marca-900">{p.t}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{p.d}</p>
              </li>
            ))}
          </ol>
          <p className="mt-8 text-center text-sm text-slate-600">
            Recebeu um certificado da Tecpro? <Link prefetch={false} href="/validar" className="font-bold text-marca-700 underline decoration-laranja-500 decoration-2 underline-offset-4">Validar certificado</Link>
          </p>
        </div>
      </section>

      <div className="pt-16" />
      <ChamadaFinal titulo="Continue estudando para chegar ao seu certificado" botao="Ir para Meus cursos" href="/minha-conta" outro={{ texto: "Ver cursos", href: "/cursos" }} />
    </>
  );
}
