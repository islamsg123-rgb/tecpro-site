import type { Metadata } from "next";
import Image from "next/image";
import logoTecpro from "../../../public/logo-tecpro-transparente.png";
import Link from "next/link";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { COOKIE_EMAIL_ENTRAR } from "@/lib/online-cookie";
import { alunoLogado, loginEmDemonstracao } from "@/lib/auth";
import { urlSupabase } from "@/lib/supabase-url";
import { FormularioEntrar } from "@/components/aluno/FormularioEntrar";

export const metadata: Metadata = { title: "Entrar", robots: { index: false } };

type Props = { searchParams: Promise<{ erro?: string; continuar?: string }> };

/**
 * Tela de login da Área do aluno.
 * Visual: lado esquerdo com a foto real da sala de aula da Tecpro (que já traz o logo, sem alteração),
 * lado direito com o formulário de entrar em dois passos (FormularioEntrar, sem mudança na lógica).
 * No celular: faixa azul curta com o logo pequeno e a frase (sem a foto), e o cartão de entrar logo abaixo, subindo por cima da faixa.
 */
export default async function Entrar({ searchParams }: Props) {
  if (await alunoLogado()) redirect("/minha-conta");
  const { erro, continuar } = await searchParams;
  // Acabou de fazer a matrícula grátis: o e-mail já vem preenchido.
  const emailMatricula = decodeURIComponent((await cookies()).get(COOKIE_EMAIL_ENTRAR)?.value ?? "").slice(0, 200);
  return (
    <section className="bg-marca-50 lg:grid lg:min-h-[calc(100vh-72px)] lg:grid-cols-[1.05fr_1fr]">
      {/* Lado da marca (computador) / faixa do topo (celular) */}
      <div className="relative overflow-hidden bg-marca-900 px-5 pb-24 pt-6 text-white sm:px-10 lg:flex lg:flex-col lg:justify-center lg:px-14 lg:py-14">
        {/* Faixa diagonal laranja, a mesma "fita" do chapéu de formatura do logo */}
        <span aria-hidden className="absolute -right-24 top-0 hidden h-full w-40 rotate-[14deg] bg-laranja-500/90 lg:block" />
        <span aria-hidden className="absolute -right-10 top-0 hidden h-full w-3 rotate-[14deg] bg-laranja-500/40 lg:block" />

        {/* Foto real da sala de aula da Tecpro (com o logo), como uma foto impressa */}
        <figure className="relative mx-auto hidden max-w-md -rotate-[1.5deg] lg:block rounded-md bg-white p-2 pb-2.5 shadow-2xl shadow-black/40 lg:mx-0 lg:max-w-lg lg:p-2.5 lg:pb-3">
          <Image
            src="/tecpro-sala.jpg"
            alt="Tecpro Multi Ensino: sala de aula com alunos nos computadores"
            width={1920}
            height={1080}
            priority
            className="aspect-video w-full rounded-sm object-cover"
          />
          <figcaption className="mt-2 flex items-center justify-between px-1 text-[11px] text-slate-500 lg:mt-2.5 lg:text-xs">
            <span>Nossa sala de aula</span>
            <span className="font-semibold text-marca-900">Agora também online</span>
          </figcaption>
        </figure>

        <div className="relative lg:mt-12">
          {/* No celular a foto some (para o cartão não descer demais): fica só o logo pequeno */}
          <Image
            src={logoTecpro}
            alt="Tecpro Multi Ensino"
            width={453}
            height={165}
            priority
            className="mb-4 h-11 w-auto lg:hidden"
          />
          <p className="text-xs font-bold uppercase tracking-[0.25em] text-laranja-400">Área do aluno</p>
          <h2 className="mt-2 max-w-md text-2xl font-extrabold leading-[1.15] sm:text-4xl lg:text-5xl">
            Seu lugar de estudo continua <span className="text-laranja-500">aberto.</span>
          </h2>
          <p className="mt-4 hidden max-w-sm text-base text-slate-300 sm:block lg:text-lg">
            Entre para assistir às aulas, fazer as provas e baixar seus certificados.
          </p>
        </div>
      </div>

      {/* Formulário */}
      <div className="relative -mt-16 flex items-start justify-center px-4 pb-16 lg:mt-0 lg:items-center lg:py-16">
        <div className="w-full max-w-md">
          <div className="overflow-hidden rounded-3xl bg-white shadow-xl shadow-marca-900/10 ring-1 ring-slate-200">
            <div aria-hidden className="h-1.5 bg-laranja-500" />
            <div className="p-7 sm:p-10">
              {continuar && (
                <p className="mb-6 rounded-2xl bg-laranja-500/15 p-4 text-sm font-semibold text-marca-900">
                  {continuar === "comecar"
                    ? "Entre com o seu e-mail para começar. Depois de entrar, você vai direto para a 1ª aula."
                    : "Entre com o seu e-mail para continuar o curso de onde parou. Seu progresso está salvo."}
                </p>
              )}
              <FormularioEntrar
                demonstracao={loginEmDemonstracao}
                erroLink={erro === "link"}
                emailInicial={emailMatricula}
                supabase={loginEmDemonstracao ? undefined : { url: urlSupabase()!, chave: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY! }}
              />
            </div>
          </div>
          <p className="mt-6 text-center text-sm text-slate-600">
            Ainda não é aluno?{" "}
            <Link prefetch={false} href="/cursos?tipo=gratuitos" className="font-semibold text-marca-700 underline decoration-laranja-500 decoration-2 underline-offset-4 hover:text-marca-900">
              Conheça os cursos gratuitos
            </Link>
          </p>
        </div>
      </div>
    </section>
  );
}
