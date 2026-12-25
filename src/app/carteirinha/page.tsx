import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { obterConfigLoja } from "@/lib/dados";
import { vendaCarteirinhaLigada } from "@/lib/carteirinha";
import { ChamadaFinal, TopoInfo } from "@/components/PaginaInfo";
import { IconeCelular, IconeCertificado, IconeCheck, IconePlay } from "@/components/Icones";

export async function generateMetadata(): Promise<Metadata> {
  if (vendaCarteirinhaLigada(await obterConfigLoja().catch(() => null))) {
    return { title: "Carteirinha de estudante", description: "Alunos da Tecpro podem pedir a carteirinha de estudante da FESN pela área do aluno." };
  }
  return {
    title: "Carteirinha de estudante (em breve)",
    description: "Em breve: carteirinha de estudante da FESN com meia-entrada para alunos da Tecpro.",
  };
}

const requisitos = [
  { icone: IconeCertificado, titulo: "Ter emitido pelo menos 1 certificado", texto: "Conclua um curso na Tecpro e emita o seu certificado." },
  { icone: IconePlay, titulo: "Estar estudando um curso", texto: "Ter um curso em andamento na área do aluno, assistindo às aulas." },
];

const beneficios = [
  { titulo: "Meia-entrada", texto: "Pague metade do preço em cinemas, shows, eventos esportivos e culturais." },
  { titulo: "Carteirinha digital no celular", texto: "Fica no aplicativo da FESN, para Android e iPhone. Opção de carteirinha física também." },
  { titulo: "Validação na hora", texto: "Na entrada do evento, a carteirinha é conferida pelo seu CPF no validador oficial da FESN." },
  { titulo: "Clube de descontos", texto: "Opção com descontos em lojas, restaurantes, cinemas e hotéis parceiros da FESN." },
];

export default async function Carteirinha() {
  // Desligada em Configurações da loja: a página sai do ar.
  const loja = await obterConfigLoja().catch(() => null);
  if (loja?.carteirinhaLigada === false) notFound();
  const venda = vendaCarteirinhaLigada(loja);
  return (
    <>
      <TopoInfo
        rotulo="Carteirinha de estudante"
        selo={venda ? undefined : "Em breve"}
        titulo={<>Carteirinha <span className="text-laranja-500">meia-entrada</span> para alunos Tecpro</>}
        texto={venda ? "Alunos da Tecpro podem pedir a carteirinha de estudante da FESN direto pela área do aluno." : "Estamos preparando uma novidade: alunos da Tecpro vão poder pedir a carteirinha de estudante da FESN direto pela área do aluno. Já dá para entrar na pré-lista em Meus cursos."}
      />

      <section className="mx-auto max-w-5xl px-4 py-16 sm:px-6">
        <h2 className="text-center text-2xl font-extrabold text-marca-900 sm:text-3xl">{venda ? "Quem pode pedir" : "Quem vai poder pedir"}</h2>
        <ul className="mt-8 grid gap-5 sm:grid-cols-2">
          {requisitos.map((r) => (
            <li key={r.titulo} className="rounded-3xl border border-slate-200 bg-white p-7 shadow-sm">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-marca-900 text-laranja-500"><r.icone /></span>
              <h3 className="mt-5 text-lg font-bold text-marca-900">{r.titulo}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{r.texto}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="px-4 sm:px-6">
        <div className="relative mx-auto max-w-5xl overflow-hidden rounded-[2.5rem] bg-marca-900 px-6 py-12 text-white sm:px-12">
          <div className="fundo-grade absolute inset-0" />
          <div className="relative">
            <h2 className="text-2xl font-extrabold sm:text-3xl">O que a carteirinha oferece</h2>
            <ul className="mt-8 grid gap-4 sm:grid-cols-2">
              {beneficios.map((b) => (
                <li key={b.titulo} className="rounded-2xl bg-white/5 p-5 ring-1 ring-white/10">
                  <p className="flex items-center gap-2 font-bold"><IconeCheck className="h-5 w-5 shrink-0 text-laranja-500" /> {b.titulo}</p>
                  <p className="mt-2 text-sm leading-relaxed text-slate-300">{venda && b.titulo === "Meia-entrada" ? "Para cinemas, shows, eventos esportivos e culturais, conforme a conferência de cada evento." : b.texto}</p>
                </li>
              ))}
            </ul>
            <p className="mt-6 flex items-center gap-2 text-sm text-slate-400">
              <IconeCelular className="h-5 w-5 shrink-0" /> {venda ? "Emissão e benefícios da FESN. A aceitação segue a Lei 12.933/2013 e a conferência de cada evento. A partir de R$ 39,90." : "Benefícios oferecidos pela FESN. Os detalhes serão informados no lançamento. A emissão da carteirinha pode ter uma taxa."}
            </p>
          </div>
        </div>
      </section>

      <div className="pt-16" />
      <ChamadaFinal titulo={venda ? "Peça a sua na área do aluno" : "Faça seu pré-cadastro em Meus cursos"} botao={venda ? "Pedir minha carteirinha" : "Fazer meu pré-cadastro"} href={venda ? "/minha-conta/carteirinha" : "/minha-conta"} outro={{ texto: "Ver cursos grátis", href: "/cursos?tipo=gratuitos" }} />
    </>
  );
}
