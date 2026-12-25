import type { Curso } from "@/lib/types";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { precoDoCurso, getCursoPublicoPorSlug, getCursosPublicos } from "@/lib/cursos";
import { dadosMatriculaRapida } from "@/lib/matricula-rapida";
import { idsCursosMaisProcurados } from "@/lib/dados/mais-procurados";
import { cursosQueCombinam } from "@/lib/cursos-que-combinam";
import { idsDosCursos } from "@/lib/area-aluno";
import { opcoesParcelas } from "@/lib/config-loja";
import { infoCheckout } from "@/lib/pagamentos";
import { CapaCurso } from "@/components/CapaCurso";
import { FormularioCheckout } from "@/components/checkout/FormularioCheckout";
import { TotalResumo } from "@/components/checkout/TotalResumo";
import { FormularioGratis } from "@/components/checkout/FormularioGratis";
import { alunoLogado } from "@/lib/auth";
import { obterAluno } from "@/lib/dados";
import { dadosExtrasAluno } from "@/lib/dados/painel";
import { IconeCadeado, IconeCertificado, IconeCheck, IconeChevron, IconeRelogio } from "@/components/Icones";

type Props = { params: Promise<{ slug: string }> };

export const metadata: Metadata = { title: "Finalizar matrícula", robots: { index: false } };

export default async function Checkout({ params }: Props) {
  const curso = await getCursoPublicoPorSlug((await params).slug);
  if (!curso) notFound();
  const gratis = curso.gratuito;
  const logado = gratis ? await alunoLogado() : null;
  const registro = logado ? await obterAluno(logado.email).catch(() => null) : null;
  const pagamento = gratis ? null : await infoCheckout();
  const extras = registro ? await dadosExtrasAluno(registro.email ?? logado!.email).catch(() => null) : null;
  // Aluno logado com cadastro completo e Termos já aceitos: matrícula grátis com 1 toque, sem formulário.
  const rapida = gratis && logado ? await dadosMatriculaRapida() : null;
  // Depois da matrícula grátis: até 3 cursos grátis da mesma área para matricular também, com 1 toque.
  const sugestoes = gratis ? await sugestoesDepoisDaMatricula(curso, logado?.email ?? null) : [];

  return (
    <div className="bg-[#f3f6fb]">
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:py-14">
        <Link prefetch={false} href={`/cursos/${curso.slug}`} className="inline-flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-marca-900">
          <IconeChevron className="h-4 w-4 rotate-90" /> Voltar para o curso
        </Link>
        {gratis ? (
          <>
            <h1 className="mt-4 text-3xl font-extrabold text-marca-900 sm:text-4xl">Falta pouco para começar</h1>
            <p className="mt-2 text-slate-600">{rapida ? "É só confirmar e o curso já fica liberado." : "Só nome, e-mail e WhatsApp. O curso é liberado na hora."}</p>
          </>
        ) : (
          <>
            <h1 className="mt-4 text-3xl font-extrabold text-marca-900 sm:text-4xl">Finalizar matrícula</h1>
            <p className="mt-2 flex items-center gap-2 text-sm text-slate-500">
              <IconeCadeado className="h-4 w-4 text-green-600" /> Ambiente seguro. Seus dados são protegidos.
            </p>
          </>
        )}

        {pagamento?.emTeste && (
          <div className="mt-6 rounded-2xl border border-laranja-500/40 bg-laranja-300/20 p-4 text-sm text-marca-900">
            <strong>Modo de teste do Mercado Pago:</strong> nada é cobrado de verdade. Use um cartão de teste do Mercado Pago
            (ex.: Visa 4235 6477 2802 5682, CVV 123, validade 11/30) com o nome <strong>APRO</strong> para aprovar
            ou <strong>OTHE</strong> para recusar, e o CPF 123.456.789-09.
          </div>
        )}
        {pagamento?.gateway === "simulador" && (
          <div className="mt-6 rounded-2xl border border-laranja-500/40 bg-laranja-300/20 p-4 text-sm text-marca-900">
            <strong>Modo de teste:</strong> nenhum valor será cobrado. Use qualquer CPF válido.
            No cartão, qualquer número válido é aprovado; o 4000 0000 0000 0002 simula recusa. O Pix é “pago” sozinho em 20 segundos.
          </div>
        )}

        <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_380px] lg:items-start">
          {gratis ? (
            <FormularioGratis cursoId={curso.id} rapida={rapida ? { nome: rapida.nome, email: rapida.email } : null} sugestoes={sugestoes} emailInicial={logado?.email} nomeInicial={registro?.nome ?? undefined} cidadeInicial={extras?.cidade ?? undefined} estadoInicial={extras?.estado ?? undefined} cpfInicial={extras?.cpf ?? undefined} telefoneInicial={extras?.telefone ?? undefined} />
          ) : (
            <FormularioCheckout pagamento={pagamento!} cursoId={curso.id} precoCentavos={curso.precoCentavos} parcelas={opcoesParcelas(curso.precoCentavos)} />
          )}

          <aside className="order-first overflow-hidden rounded-3xl border border-slate-200 bg-white lg:sticky lg:top-24 lg:order-none">
            <div className="flex gap-4 p-5 lg:block lg:p-0">
              <div className="w-28 shrink-0 overflow-hidden rounded-xl lg:w-full lg:rounded-none">
                <CapaCurso curso={curso} comTitulo={false} />
              </div>
              <div className="min-w-0 lg:p-6 lg:pb-0">
                <p className="text-xs font-semibold uppercase tracking-wider text-laranja-600">Seu curso</p>
                <h2 className="mt-1 font-bold leading-snug text-marca-900">{curso.nome}</h2>
                <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-500">
                  <IconeRelogio className="h-4 w-4" /> {curso.cargaHoraria} horas
                </p>
              </div>
            </div>
            <div className="hidden px-6 pt-5 lg:block">
              <ul className="space-y-2.5 text-sm text-slate-600">
                {[gratis ? "Acesso liberado na hora" : "Acesso liberado após o pagamento", "Aulas no celular e computador", "Estude no seu ritmo"].map((t) => (
                  <li key={t} className="flex items-center gap-2"><IconeCheck className="h-4 w-4 text-laranja-600" /> {t}</li>
                ))}
                <li className="flex items-center gap-2"><IconeCertificado className="h-4 w-4 text-laranja-600" /> Certificado de conclusão</li>
              </ul>
            </div>
            <div className="mx-5 mb-5 mt-1 flex items-center justify-between border-t border-slate-100 pt-4 lg:mx-6 lg:mb-6 lg:mt-6 lg:pt-5">
              <span className="font-semibold text-slate-600">{gratis ? "Matrícula" : "Total"}</span>
              {gratis ? <span className="font-display text-2xl font-extrabold text-marca-900">{precoDoCurso(curso)}</span> : <TotalResumo valorCentavos={curso.precoCentavos} />}
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}

/** Cursos grátis para sugerir depois da matrícula: mesma área primeiro, depois os mais procurados. Nunca um que o aluno já tem. */
async function sugestoesDepoisDaMatricula(curso: Curso, email: string | null): Promise<Curso[]> {
  try {
    const [todos, procurados, meus] = await Promise.all([
      getCursosPublicos(),
      idsCursosMaisProcurados().catch(() => [] as string[]),
      email ? idsDosCursos(email).catch(() => [] as string[]) : Promise.resolve([] as string[]),
    ]);
    const jaTem = new Set(meus);
    return cursosQueCombinam([curso], todos.filter((c) => c.gratuito && !jaTem.has(c.id)), procurados, 3);
  } catch {
    return [];
  }
}
