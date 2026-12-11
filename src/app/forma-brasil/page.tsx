import type { Metadata } from "next";
import Image from "next/image";
import type { Curso } from "@/lib/types";
import { getCursosPublicos } from "@/lib/cursos";
import { numerosDaVitrine } from "@/lib/dados";
import { CapaCurso } from "@/components/CapaCurso";
import {
  IconeCelular, IconeChapeu, IconeCheck, IconeChevron, IconeRelogio, IconeSeta, IconeUsuarios,
} from "@/components/Icones";

/**
 * Site do Programa Forma Brasil (projeto da própria Tecpro), aberto em formabrasil.tecpromultiensino.com.br
 * (o next.config.ts manda esse endereço para cá). Pensado para o link da bio do Instagram:
 * explica o programa e leva a pessoa para a loja da Tecpro, já direto nos cursos gratuitos.
 * Cabeçalho e rodapé da Tecpro somem aqui (data-forma-brasil + globals.css).
 *
 * Todos os links para a Tecpro levam utm_source=instagram&utm_campaign=forma-brasil, para o painel
 * (Financeiro > Divulgação) contar quem entrou, se cadastrou e comprou vindo do Forma Brasil.
 */

export const revalidate = 600;

const ENDERECO = "https://formabrasil.tecpromultiensino.com.br";
const TECPRO = "https://www.tecpromultiensino.com.br";

export const metadata: Metadata = {
  title: { absolute: "Programa Forma Brasil | Cursos online gratuitos" },
  description:
    "Projeto da Tecpro Multi Ensino que leva cursos online gratuitos a jovens e adultos de todo o Brasil. Estude pelo celular, no seu ritmo.",
  alternates: { canonical: ENDERECO },
  openGraph: {
    title: "Programa Forma Brasil",
    description: "Cursos online gratuitos para todo o Brasil, com a Tecpro Multi Ensino.",
    url: ENDERECO,
    images: [{ url: `${ENDERECO}/logo-forma-brasil.png` }],
  },
};

/** Link para a loja da Tecpro já marcado como "veio do Forma Brasil". */
function tecpro(caminho: string, botao: string) {
  const u = new URL(caminho, TECPRO);
  u.searchParams.set("utm_source", "instagram");
  u.searchParams.set("utm_medium", "bio");
  u.searchParams.set("utm_campaign", "forma-brasil");
  u.searchParams.set("utm_content", botao);
  return u.toString();
}

const passos = [
  { icone: IconeChapeu, titulo: "Escolha um curso", texto: "Veja os cursos gratuitos e o que você aprende em cada um." },
  { icone: IconeUsuarios, titulo: "Faça seu cadastro", texto: "Só nome, e-mail e senha. Leva menos de um minuto." },
  { icone: IconeCelular, titulo: "Estude quando quiser", texto: "Aulas em vídeo no celular ou no computador, no seu ritmo." },
];

const perguntas = [
  {
    p: "O que é o Programa Forma Brasil?",
    r: "É um projeto da escola Tecpro Multi Ensino para levar cursos online gratuitos a jovens, adolescentes e adultos de todo o Brasil, para ajudar cada pessoa a dar o primeiro passo na carreira.",
  },
  {
    p: "O Forma Brasil é um programa do governo?",
    r: "Não. É um projeto próprio da Tecpro Multi Ensino, uma escola online particular. Os cursos acontecem na plataforma da Tecpro.",
  },
  {
    p: "Os cursos são gratuitos mesmo?",
    r: "Sim. Nos cursos gratuitos você se cadastra e assiste a todas as aulas sem pagar nada. Ao concluir, você tem a opção de emitir o certificado na área do aluno.",
  },
  {
    p: "Preciso de computador?",
    r: "Não. Dá para estudar só pelo celular, com qualquer navegador.",
  },
];

export default async function FormaBrasil() {
  const [cursos, numeros] = await Promise.all([getCursosPublicos(), numerosDaVitrine()]);
  const gratuitos = cursos.filter((c) => c.gratuito);
  const destaques = gratuitos.slice(0, 6);
  const areas = new Set(gratuitos.map((c) => c.area)).size;
  const numerosReais = [
    numeros && numeros.alunos >= 100 && { valor: contagemAmigavel(numeros.alunos), texto: "alunos" },
    gratuitos.length > 0 && { valor: String(gratuitos.length), texto: "cursos gratuitos" },
    areas > 1 && { valor: String(areas), texto: "áreas" },
  ].filter(Boolean) as { valor: string; texto: string }[];

  return (
    <div data-forma-brasil className="bg-fb-50 text-fb-950">
      {/* ===== TOPO ===== */}
      <header className="bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3 sm:px-6 sm:py-4">
          <Image src="/logo-forma-brasil.png" alt="Programa Forma Brasil" width={1000} height={167} priority className="h-7 w-auto sm:h-9" />
          <a
            href={tecpro("/cursos?tipo=gratuitos", "topo")}
            className="shrink-0 rounded-full bg-fb-700 px-4 py-2 text-xs font-bold text-white transition hover:bg-fb-800 sm:text-sm"
          >
            Ver cursos
          </a>
        </div>
      </header>

      {/* ===== CHAMADA PRINCIPAL ===== */}
      <section className="relative overflow-hidden bg-fb-800 text-white">
        <div className="fundo-grade absolute inset-0 opacity-60 [mask-image:radial-gradient(ellipse_at_top,black_30%,transparent_75%)]" aria-hidden />
        <div className="absolute -right-24 -top-24 h-80 w-80 rounded-full bg-fbamarelo-500/25 blur-[100px]" aria-hidden />
        <div className="absolute -bottom-32 -left-24 h-80 w-80 rounded-full bg-fb-700 blur-[90px]" aria-hidden />

        <div className="relative mx-auto max-w-5xl px-4 pb-14 pt-10 sm:px-6 sm:pb-20 sm:pt-16 lg:text-center">
          <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-fbamarelo-400 ring-1 ring-white/15">
            <span className="h-2 w-2 rounded-full bg-fbamarelo-500" aria-hidden /> Cursos online gratuitos
          </span>
          <h1 className="mt-5 text-[2.1rem] font-extrabold leading-[1.08] sm:text-5xl lg:mx-auto lg:max-w-3xl lg:text-6xl">
            Educação para <span className="text-fbamarelo-500">todo o Brasil</span>, direto do seu celular
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-white/80 sm:text-lg lg:mx-auto">
            O Programa Forma Brasil leva cursos online gratuitos a jovens e adultos de todo o país, para você dar o
            primeiro passo na sua carreira estudando no seu ritmo.
          </p>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row lg:justify-center">
            <a
              href={tecpro("/cursos?tipo=gratuitos", "principal")}
              className="flex items-center justify-center gap-2 rounded-2xl bg-fbamarelo-500 px-6 py-4 text-base font-extrabold text-fb-950 shadow-xl shadow-black/20 transition hover:bg-fbamarelo-400"
            >
              Ver cursos gratuitos <IconeSeta className="h-5 w-5" />
            </a>
            <a
              href={tecpro("/", "conhecer-tecpro")}
              className="flex items-center justify-center rounded-2xl px-6 py-4 text-sm font-bold text-white ring-1 ring-white/30 transition hover:bg-white/10"
            >
              Conhecer a Tecpro Multi Ensino
            </a>
          </div>

          <ul className="mt-7 flex flex-wrap gap-x-5 gap-y-2 text-sm text-white/80 lg:justify-center">
            {["Cadastro grátis", "Aulas em vídeo", "Estude no seu ritmo"].map((t) => (
              <li key={t} className="flex items-center gap-1.5">
                <IconeCheck className="h-4 w-4 text-fbamarelo-500" /> {t}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ===== NÚMEROS REAIS ===== */}
      {numerosReais.length > 1 && (
        <section className="relative z-10 mx-auto -mt-7 max-w-5xl px-4 sm:px-6">
          <ul className={`grid ${numerosReais.length === 3 ? "grid-cols-3" : "grid-cols-2"} divide-x divide-fb-100 overflow-hidden rounded-2xl bg-white shadow-lg shadow-fb-950/10 ring-1 ring-fb-100`}>
            {numerosReais.map((n) => (
              <li key={n.texto} className="px-2 py-4 text-center sm:py-5">
                <span className="block font-display text-xl font-extrabold leading-none text-fb-700 sm:text-3xl">{n.valor}</span>
                <span className="mt-1 block text-[11px] text-slate-500 sm:text-sm">{n.texto}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* ===== CURSOS MAIS PROCURADOS ===== */}
      {destaques.length > 0 && (
        <section className="mx-auto max-w-5xl px-4 pt-12 sm:px-6 sm:pt-16">
          <h2 className="text-2xl font-extrabold sm:text-3xl">Cursos gratuitos mais procurados</h2>
          <p className="mt-1.5 text-sm text-slate-600 sm:text-base">Toque no curso para ver as aulas e começar.</p>
          <ul className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
            {destaques.map((c) => (
              <li key={c.id}>
                <CartaoFormaBrasil curso={c} />
              </li>
            ))}
          </ul>
          <a
            href={tecpro("/cursos?tipo=gratuitos", "ver-todos")}
            className="mt-6 flex items-center justify-center gap-2 rounded-2xl bg-fb-700 px-6 py-4 font-bold text-white transition hover:bg-fb-800 sm:mx-auto sm:w-fit"
          >
            Ver todos os {gratuitos.length} cursos gratuitos <IconeSeta className="h-5 w-5" />
          </a>
        </section>
      )}

      {/* ===== COMO FUNCIONA ===== */}
      <section className="mx-auto max-w-5xl px-4 pt-14 sm:px-6 sm:pt-20">
        <h2 className="text-2xl font-extrabold sm:text-3xl">Como funciona</h2>
        <ol className="mt-6 grid gap-3 sm:grid-cols-3 sm:gap-4">
          {passos.map(({ icone: I, titulo, texto }, i) => (
            <li key={titulo} className="flex gap-4 rounded-2xl bg-white p-5 ring-1 ring-fb-100 sm:flex-col">
              <span className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-fb-100 text-fb-700">
                <I />
                <span className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-fbamarelo-500 text-[11px] font-extrabold text-fb-950">
                  {i + 1}
                </span>
              </span>
              <span>
                <span className="block font-display font-bold">{titulo}</span>
                <span className="mt-1 block text-sm leading-relaxed text-slate-600">{texto}</span>
              </span>
            </li>
          ))}
        </ol>
      </section>

      {/* ===== A PARCERIA ===== */}
      <section className="mx-auto max-w-5xl px-4 pt-14 sm:px-6 sm:pt-20">
        <div className="grid items-center gap-6 overflow-hidden rounded-3xl bg-white p-6 ring-1 ring-fb-100 sm:p-10 lg:grid-cols-[1fr_1.2fr]">
          <div className="flex items-center justify-center gap-4 rounded-2xl bg-marca-900 px-5 py-7 sm:gap-5">
            <Image src="/logo-tecpro-transparente.png" alt="Tecpro Multi Ensino" width={453} height={165} className="h-10 w-auto sm:h-12" />
            <span aria-hidden className="text-2xl font-extrabold text-laranja-500">+</span>
            <span className="rounded-lg bg-white px-2.5 py-2">
              <Image src="/logo-forma-brasil.png" alt="Programa Forma Brasil" width={1000} height={167} className="h-5 w-auto sm:h-6" />
            </span>
          </div>
          <div>
            <h2 className="text-2xl font-extrabold sm:text-3xl">Forma Brasil + Tecpro</h2>
            <p className="mt-3 leading-relaxed text-slate-600">
              O Forma Brasil é um projeto da <strong className="text-fb-950">Tecpro Multi Ensino</strong>, escola online
              com cursos livres em várias áreas. Os cursos acontecem na plataforma da Tecpro: é lá que você faz o
              cadastro, assiste às aulas e acompanha seu progresso.
            </p>
            <a
              href={tecpro("/", "parceria")}
              className="mt-5 inline-flex items-center gap-2 font-bold text-fb-700 hover:text-fb-800"
            >
              Ir para a Tecpro Multi Ensino <IconeSeta className="h-5 w-5" />
            </a>
          </div>
        </div>
      </section>

      {/* ===== DÚVIDAS ===== */}
      <section className="mx-auto max-w-3xl px-4 pt-14 sm:px-6 sm:pt-20">
        <h2 className="text-2xl font-extrabold sm:text-3xl">Dúvidas</h2>
        <div className="mt-6 divide-y divide-fb-100 overflow-hidden rounded-2xl bg-white ring-1 ring-fb-100">
          {perguntas.map((q) => (
            <details key={q.p} className="group">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 font-semibold hover:bg-fb-50">
                {q.p}
                <IconeChevron className="seta h-5 w-5 shrink-0 text-slate-400 transition" />
              </summary>
              <p className="px-5 pb-5 text-sm leading-relaxed text-slate-600">{q.r}</p>
            </details>
          ))}
        </div>
      </section>

      {/* ===== CHAMADA FINAL ===== */}
      <section className="mx-auto max-w-5xl px-4 py-14 sm:px-6 sm:py-20">
        <div className="relative overflow-hidden rounded-3xl bg-fb-800 px-6 py-10 text-center text-white sm:py-14">
          <div className="absolute -right-16 -top-16 h-56 w-56 rounded-full bg-fbamarelo-500/25 blur-[80px]" aria-hidden />
          <h2 className="relative text-2xl font-extrabold sm:text-4xl">Comece hoje, de graça</h2>
          <p className="relative mx-auto mt-3 max-w-md text-white/80">Escolha seu curso e faça a primeira aula agora mesmo.</p>
          <a
            href={tecpro("/cursos?tipo=gratuitos", "final")}
            className="relative mx-auto mt-7 flex w-full max-w-sm items-center justify-center gap-2 rounded-2xl bg-fbamarelo-500 px-6 py-4 font-extrabold text-fb-950 transition hover:bg-fbamarelo-400"
          >
            Ver cursos gratuitos <IconeSeta className="h-5 w-5" />
          </a>
        </div>
      </section>

      {/* ===== RODAPÉ ===== */}
      <footer className="bg-white">
        <div className="mx-auto flex max-w-5xl flex-col items-center gap-3 px-4 py-8 text-center text-xs text-slate-500 sm:px-6">
          <Image src="/logo-forma-brasil.png" alt="Programa Forma Brasil" width={1000} height={167} className="h-6 w-auto" />
          <p>
            Um projeto da{" "}
            <a href={tecpro("/", "rodape")} className="font-semibold text-fb-700 hover:underline">
              Tecpro Multi Ensino
            </a>
            . Cursos livres online.
          </p>
          <p className="flex gap-4">
            <a href={`${TECPRO}/termos`} className="hover:underline">Termos de uso</a>
            <a href={`${TECPRO}/privacidade`} className="hover:underline">Privacidade</a>
          </p>
        </div>
      </footer>
    </div>
  );
}

function CartaoFormaBrasil({ curso }: { curso: Curso }) {
  return (
    <a
      href={tecpro(`/cursos/${curso.slug}`, "curso")}
      className="group flex h-full flex-col overflow-hidden rounded-2xl bg-white ring-1 ring-fb-100 transition hover:-translate-y-0.5 hover:shadow-lg hover:shadow-fb-950/10"
    >
      <CapaCurso curso={curso} />
      <span className="flex flex-1 flex-col p-3 sm:p-4">
        <span className="font-display text-sm font-bold leading-snug sm:text-base">{curso.nome}</span>
        <span className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
          {curso.cargaHoraria > 0 && (
            <span className="flex items-center gap-1">
              <IconeRelogio className="h-4 w-4" /> {curso.cargaHoraria}h
            </span>
          )}
          <span className="rounded-full bg-fb-100 px-2 py-0.5 font-bold text-fb-700">Gratuito</span>
        </span>
        <span className="h-3 shrink-0" aria-hidden />
        <span className="mt-auto flex items-center justify-center gap-1.5 rounded-xl bg-fb-700 py-2.5 text-sm font-bold text-white transition group-hover:bg-fb-800 sm:py-3">
          <span className="sm:hidden">Começar</span>
          <span className="max-sm:hidden">Começar grátis</span> <IconeSeta className="h-4 w-4" />
        </span>
      </span>
    </a>
  );
}

function contagemAmigavel(n: number): string {
  if (n < 1000) return String(n);
  const mil = Math.floor(n / 1000);
  return `${n > mil * 1000 ? "+" : ""}${mil.toLocaleString("pt-BR")} mil`;
}
