import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { precoDoCurso, getCursoPublicoPorSlug, getCursosPublicos, getModulos } from "@/lib/cursos";
import { CapaCurso } from "@/components/CapaCurso";
import { CartaoCurso } from "@/components/CartaoCurso";
import { Duvidas } from "@/components/Duvidas";
import {
  IconeCadeado, IconeCategoria, IconeCelular, IconeCertificado, IconeCheck, IconeChevron, IconePlay, IconeRelogio,
} from "@/components/Icones";
import { Itens, Recolhivel } from "@/components/ListaRecolhida";
import resumos from "@/data/resumos-cursos.json";

type Props = { params: Promise<{ slug: string }> };

/**
 * A página de cada curso fica guardada pronta por 1 hora (e é refeita na hora quando o painel muda preço/vitrine).
 * Antes ela era montada a cada visita e a cada "passar o dedo" no catálogo, o que gastava muito na Vercel.
 */
export const dynamic = "force-static";
export const revalidate = 3600;

export async function generateStaticParams() {
  // Nenhuma página é montada na publicação (deixa a publicação rápida e barata):
  // cada curso é montado na 1ª visita e fica guardado por 1 hora.
  return [];
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const curso = await getCursoPublicoPorSlug((await params).slug);
  return curso ? { title: curso.nome, description: curso.resumo } : {};
}

export default async function PaginaCurso({ params }: Props) {
  const slug = (await params).slug;
  const curso = await getCursoPublicoPorSlug(slug);
  if (!curso) {
    // Lista vazia = Escola Avançada fora do ar. Dá erro para a Vercel manter a última página boa em vez de guardar "não encontrado".
    if (!(await getCursosPublicos()).length) throw new Error(`[cursos/slug] lista de cursos vazia ao montar ${slug}`);
    notFound();
  }
  const [modulos, todos] = await Promise.all([getModulos(curso.id), getCursosPublicos()]);
  const totalAulas = modulos.reduce((n, m) => n + m.aulas.length, 0);
  const relacionados = todos.filter((c) => c.id !== curso.id && c.area === curso.area).concat(
    todos.filter((c) => c.id !== curso.id && c.area !== curso.area),
  ).slice(0, 3);
  const preco = precoDoCurso(curso);
  // Texto "O que você vai aprender", escrito a partir das aulas reais de cada curso (src/data/resumos-cursos.json).
  // A 1ª frase diz para quem é o curso; o resto, o que a pessoa aprende.
  const textoResumo = (resumos as Record<string, string>)[curso.id] ?? null;
  const corte = textoResumo ? textoResumo.indexOf(". ") : -1;
  const aprender = textoResumo
    ? corte > 0
      ? { paraQuem: semPara(textoResumo.slice(0, corte + 1)), oQue: textoResumo.slice(corte + 2) }
      : { paraQuem: semPara(textoResumo), oQue: "" }
    : null;
  // "Sobre o curso" só aparece quando a descrição da Escola Avançada diz mais do que o resumo do topo.
  const descricaoLonga = curso.descricao.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().length > curso.resumo.length + 5;
  const gratis = curso.gratuito;

  // Resumo do curso em 4 quadros. Curso grátis não fala de certificado aqui (pedido do dono, PR #96).
  const resumo = [
    { i: IconeRelogio, v: `${curso.cargaHoraria}h`, t: "de carga horária" },
    { i: IconePlay, v: String(totalAulas), t: totalAulas === 1 ? "aula em vídeo" : "aulas em vídeo" },
    { i: IconeCheck, v: "Do zero", t: "sem pré-requisito" },
    gratis
      ? { i: IconeCelular, v: "100%", t: "online, no celular" }
      : { i: IconeCertificado, v: "Incluso", t: "certificado ao concluir" },
  ];

  return (
    <>
      <section className="relative overflow-hidden bg-marca-900 text-white">
        <div className="fundo-grade absolute inset-0" />
        <div className="absolute -left-32 top-0 h-96 w-96 rounded-full bg-marca-500/30 blur-[110px]" />
        <div className="relative mx-auto max-w-7xl px-4 pb-16 pt-10 sm:px-6 lg:pb-24">
          <nav className="flex items-center gap-2 text-sm text-slate-400">
            <Link prefetch={false} href="/cursos" className="hover:text-white">Cursos</Link>
            <IconeChevron className="h-4 w-4 -rotate-90" />
            <Link prefetch={false} href={`/cursos?categoria=${encodeURIComponent(curso.area)}`} className="flex items-center gap-1.5 hover:text-white">
              <IconeCategoria categoria={curso.area} className="h-4 w-4 text-laranja-500" /> {curso.area}
            </Link>
          </nav>
          <div className="lg:max-w-[calc(100%-420px)]">
            {/* No celular a capa aparece logo no topo (no computador ela fica no cartão ao lado). */}
            <div className="mt-5 overflow-hidden rounded-2xl shadow-2xl shadow-black/30 lg:hidden">
              <CapaCurso curso={curso} />
            </div>
            <h1 className="mt-6 text-3xl font-extrabold leading-tight sm:text-5xl">{curso.nome}</h1>
            <p className="mt-4 text-base leading-relaxed text-slate-300 sm:text-lg">{curso.resumo}</p>
            <ul className="mt-7 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {resumo.map(({ i: I, v, t }) => (
                <li key={t} className="rounded-2xl border border-white/10 bg-white/[0.06] p-4">
                  <I className="h-5 w-5 text-laranja-500" />
                  <p className="mt-2 font-display text-xl font-bold leading-none">{v}</p>
                  <p className="mt-1 text-xs text-slate-300">{t}</p>
                </li>
              ))}
            </ul>
            <Link
              href={`/checkout/${curso.slug}`}
              className="mt-7 flex w-full items-center justify-center gap-2 rounded-full bg-laranja-500 py-4 font-bold text-marca-900 shadow-lg shadow-laranja-500/30 lg:hidden"
            >
              {gratis ? "Matricular grátis" : `Quero me matricular · ${preco}`}
            </Link>
          </div>
        </div>
      </section>

      <div className="mx-auto grid max-w-7xl gap-12 px-4 pb-32 pt-10 sm:px-6 lg:grid-cols-[1fr_380px] lg:pb-24">
        <div className="min-w-0">
          {aprender && (
            <section className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-9">
              <h2 className="text-2xl font-bold text-marca-900">Para quem é este curso</h2>
              <p className="mt-3 text-lg leading-relaxed text-slate-700">{aprender.paraQuem}</p>
              {aprender.oQue && (
                <>
                  <h2 className="mt-7 text-2xl font-bold text-marca-900">O que você vai aprender</h2>
                  <p className="mt-3 text-lg leading-relaxed text-slate-700">{aprender.oQue}</p>
                </>
              )}
            </section>
          )}

          {(descricaoLonga || !aprender) && (
            <section className={`rounded-3xl border border-slate-200 bg-white p-6 sm:p-9 ${aprender ? "mt-8" : ""}`}>
              <h2 className="text-2xl font-bold text-marca-900">Sobre o curso</h2>
              <div
                className="conteudo-html mt-4 leading-relaxed text-slate-600"
                // A descrição vem da plataforma parceira em HTML.
                dangerouslySetInnerHTML={{ __html: curso.descricao }}
              />
            </section>
          )}

          <section className="mt-8">
            <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
              <h2 className="text-2xl font-bold text-marca-900">Conteúdo do curso</h2>
              <p className="text-sm text-slate-500">{modulos.length} {modulos.length === 1 ? "módulo" : "módulos"} · {totalAulas} aulas</p>
            </div>
            <div className="mt-5 space-y-3">
              {modulos.map((m, i) => (
                <details key={m.nome} open={i === 0} className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
                  <summary className="flex cursor-pointer list-none items-center gap-4 px-6 py-5 hover:bg-marca-50/60">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-marca-900 font-display text-sm font-bold text-laranja-500">
                      {i + 1}
                    </span>
                    <span className="flex-1 font-semibold text-marca-900">{m.nome}</span>
                    <span className="hidden text-sm text-slate-500 sm:inline">{m.aulas.length} aulas</span>
                    <IconeChevron className="seta h-5 w-5 text-slate-400 transition" />
                  </summary>
                  <Recolhivel total={m.aulas.length} mostrar={8} passo={Infinity} className="border-t border-slate-100 pb-4">
                  <ol className="px-6 py-2"><Itens>
                    {m.aulas.map((a) => (
                      <li key={a.id} className="flex items-center gap-3 py-3 text-sm text-slate-600">
                        <IconePlay className="h-5 w-5 shrink-0 text-slate-300" /> {a.titulo}
                        <IconeCadeado className="ml-auto h-4 w-4 shrink-0 text-slate-300" />
                      </li>
                    ))}
                  </Itens></ol>
                  </Recolhivel>
                </details>
              ))}
            </div>
          </section>

          {!gratis && (
            <section className="mt-12 overflow-hidden rounded-3xl bg-marca-900 p-6 text-white sm:p-9">
              <p className="text-sm font-bold uppercase tracking-widest text-laranja-500">Certificado incluído</p>
              <h2 className="mt-1 text-2xl font-bold">Seu certificado de {curso.cargaHoraria} horas</h2>
              <div className="mt-6 grid gap-4 sm:grid-cols-2">
                <Image src="/certificado-exemplo-frente.jpg" alt="Exemplo da frente do certificado" width={1287} height={910} className="rounded-xl ring-1 ring-white/20" />
                <Image src="/certificado-exemplo-verso.jpg" alt="Exemplo do verso do certificado, com o conteúdo do curso" width={1287} height={910} className="rounded-xl ring-1 ring-white/20" />
              </div>
              <p className="mt-4 text-sm text-slate-300">Frente com seu nome e código de verificação; verso com o conteúdo programático. Imagem de exemplo.</p>
            </section>
          )}

          <section className="mt-12">
            <h2 className="text-2xl font-bold text-marca-900">Dúvidas sobre o curso</h2>
            <div className="mt-5">
              <Duvidas
                perguntas={[
                  {
                    p: "Quando começo a estudar?",
                    r: gratis
                      ? "Assim que fizer a matrícula, você recebe o acesso por e-mail e pode começar na hora."
                      : "Assim que o pagamento for confirmado, você recebe o acesso por e-mail e pode começar na hora.",
                  },
                  { p: "Preciso de algum conhecimento prévio?", r: "Não. O curso foi pensado para quem está começando e evolui passo a passo." },
                  {
                    p: "Como funciona o certificado?",
                    r: gratis
                      ? `Ao concluir as ${totalAulas} aulas, você tem a opção de emitir o certificado de ${curso.cargaHoraria} horas na área do aluno.`
                      : `Ao concluir as ${totalAulas} aulas, você emite o certificado de ${curso.cargaHoraria} horas na área do aluno. Neste curso o certificado já está incluído, sem taxa extra.`,
                  },
                ]}
              />
            </div>
          </section>
        </div>

        {/* Cartão de compra */}
        <aside className="hidden lg:-mt-72 lg:block">
          <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl shadow-marca-900/10 lg:sticky lg:top-24">
            <CapaCurso curso={curso} />
            <div className="p-7">
              <p className="text-sm text-slate-500">{gratis ? "Matrícula" : "Investimento"}</p>
              <p className="font-display text-4xl font-extrabold text-marca-900">{preco}</p>
              {!gratis && <p className="mt-1 text-sm text-slate-500">no Pix, boleto ou cartão de crédito</p>}
              <Link
                href={`/checkout/${curso.slug}`}
                className="mt-6 block rounded-full bg-laranja-500 py-4 text-center font-bold text-marca-900 shadow-lg shadow-laranja-500/30 transition hover:bg-laranja-400"
              >
                {gratis ? "Matricular grátis" : "Quero me matricular"}
              </Link>
              <ul className="mt-6 space-y-3 text-sm text-slate-600">
                {[gratis ? "Acesso liberado na hora" : "Acesso liberado após o pagamento", "Estude no seu ritmo", gratis ? "Aulas no celular e computador" : "Certificado incluído ao concluir"].map((t) => (
                  <li key={t} className="flex items-center gap-2"><IconeCheck className="h-5 w-5 text-laranja-600" /> {t}</li>
                ))}
              </ul>
              {!gratis && (
                <p className="mt-6 flex items-center justify-center gap-2 border-t border-slate-100 pt-5 text-xs text-slate-400">
                  <IconeCadeado className="h-4 w-4" /> Pagamento 100% seguro
                </p>
              )}
            </div>
          </div>
        </aside>
      </div>

      {relacionados.length > 0 && (
        <section className="bg-white py-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <h2 className="text-3xl font-extrabold text-marca-900">Você também pode gostar</h2>
            <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {relacionados.map((c) => <CartaoCurso key={c.id} curso={c} />)}
            </div>
          </div>
        </section>
      )}

      {/* Barra de compra fixa no celular */}
      <div className="fixed inset-x-0 bottom-0 z-20 flex items-center justify-between gap-4 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur lg:hidden">
        <div>
          <p className="text-xs text-slate-500">{curso.cargaHoraria}h · {gratis ? `${totalAulas} aulas` : "Certificado incluso"}</p>
          <p className="font-display text-xl font-bold text-marca-900">{preco}</p>
        </div>
        <Link href={`/checkout/${curso.slug}`} className="rounded-full bg-laranja-500 px-6 py-3 text-sm font-bold text-marca-900">
          {gratis ? "Matricular grátis" : "Matricular"}
        </Link>
      </div>
    </>
  );
}

/** "Para quem quer..." vira "Quem quer..." (o título da seção já diz "Para quem é este curso"). */
function semPara(frase: string): string {
  const t = frase.replace(/^Para\s+/, "");
  return t.charAt(0).toUpperCase() + t.slice(1);
}
