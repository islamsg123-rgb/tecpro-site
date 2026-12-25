import type { Metadata } from "next";
import Link from "next/link";
import { cursosDoAluno, exigirAluno } from "@/lib/area-aluno";
import { CapaCurso } from "@/components/CapaCurso";
import { BarraProgresso } from "@/components/aluno/Progresso";
import { IconeCertificado, IconeMedalha, IconePlay } from "@/components/Icones";
import { MEDALHAS, medalhasGanhas } from "@/components/aluno/Conquistas";
import { AvisoCertificado } from "@/components/aluno/AvisoCertificado";
import { AvisoCarteirinha } from "@/components/aluno/AvisoCarteirinha";
import { certificadosEmitidos } from "@/lib/dados/online";
import { estaNaPreLista, vendaCarteirinhaLigada } from "@/lib/carteirinha";
import { dadosAvisoCertificado } from "@/lib/aviso-certificado";
import { CartaoCurso } from "@/components/CartaoCurso";
import { getCursosPublicos } from "@/lib/cursos";
import { idsCursosMaisProcurados } from "@/lib/dados/mais-procurados";
import { cursosQueCombinam } from "@/lib/cursos-que-combinam";
import { obterConfigLoja } from "@/lib/dados";

export const metadata: Metadata = { title: "Meus cursos", robots: { index: false } };

export default async function MeusCursos() {
  const aluno = await exigirAluno();
  const cursos = await cursosDoAluno(aluno.email);
  // Tudo o que não depende um do outro é buscado junto, para a página abrir mais rápido.
  const [aviso, publicos, procurados, config, emitidos, preLista] = await Promise.all([
    // Concluiu curso grátis e não emitiu o certificado: janela de lembrete (no máximo 1 vez por dia).
    dadosAvisoCertificado(aluno.email, cursos),
    cursos.length ? getCursosPublicos().catch(() => []) : [],
    cursos.length ? idsCursosMaisProcurados().catch(() => [] as string[]) : [],
    obterConfigLoja().catch(() => null),
    certificadosEmitidos([aluno.email]).catch(() => new Set<string>()),
    estaNaPreLista(aluno.email).catch(() => false),
  ]);
  const emAndamento = cursos.find((c) => c.pct > 0 && c.pct < 100) ?? cursos.find((c) => c.pct < 100);
  // "Cursos que combinam com você": 3 cursos da mesma área dos que o aluno já tem (o curso em andamento decide o empate).
  const combinam = cursos.length === 0 ? [] : cursosQueCombinam(
    [...(emAndamento ? [emAndamento.curso] : []), ...cursos.map((c) => c.curso).filter((c) => c.id !== emAndamento?.curso.id)],
    publicos,
    procurados,
  );
  const areaPrincipal = combinam[0]?.area;
  // Faixa "Carteirinha em breve": mostra o que o aluno já cumpre dos 2 requisitos.
  // Desligada em Configurações da loja: a faixa não aparece.
  const carteirinhaLigada = config?.carteirinhaLigada !== false;
  const temCertificado = carteirinhaLigada && emitidos.size > 0;
  const estudando = cursos.some((c) => c.pct < 100);
  const naPreLista = carteirinhaLigada && preLista;

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-14">
      {aviso && <AvisoCertificado d={aviso} />}
      <h1 className="text-3xl font-extrabold text-marca-900 sm:text-4xl">Meus cursos</h1>

      {cursos.length === 0 ? (
        <div className="mt-10 rounded-3xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <p className="text-lg font-semibold text-marca-900">Você ainda não tem cursos por aqui.</p>
          <p className="mt-2 text-slate-500">
            Se acabou de comprar, o acesso aparece assim que o pagamento for confirmado. Confira se entrou com o mesmo e-mail da compra.
          </p>
          <Link prefetch={false} href="/cursos" className="mt-6 inline-block rounded-full bg-laranja-500 px-7 py-3 font-bold text-marca-900">Ver cursos</Link>
        </div>
      ) : (
        <>
          {emAndamento?.proxima && (
            <Link
              href={`/minha-conta/cursos/${emAndamento.curso.slug}/aulas/${encodeURIComponent(emAndamento.proxima.id)}`}
              className="group relative mt-6 block overflow-hidden rounded-3xl bg-marca-900 text-white shadow-2xl shadow-marca-900/20 sm:mt-8"
            >
              <div className="fundo-grade absolute inset-0" />
              <div className="absolute -right-16 -top-16 h-72 w-72 rounded-full bg-laranja-500/25 blur-3xl" />
              <div className="relative grid gap-6 p-5 sm:p-8 md:grid-cols-[300px_1fr] md:items-center">
                <div className="overflow-hidden rounded-2xl ring-1 ring-white/10">
                  <CapaCurso curso={emAndamento.curso} />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold uppercase tracking-widest text-laranja-500">
                    {emAndamento.feitas === 0 ? "Comece por aqui" : "Continuar de onde parei"}
                  </p>
                  <p className="mt-2 font-display text-2xl font-bold leading-tight sm:text-3xl">{emAndamento.proxima.titulo}</p>
                  <p className="mt-1 text-slate-300">
                    Aula {emAndamento.aulas.indexOf(emAndamento.proxima) + 1} de {emAndamento.total} · {emAndamento.curso.nome}
                  </p>
                  <div className="mt-5 flex items-center gap-3">
                    <div className="h-3 flex-1 overflow-hidden rounded-full bg-white/15">
                      <div className="h-full rounded-full bg-laranja-500" style={{ width: `${emAndamento.pct}%` }} />
                    </div>
                    <span className="font-display text-lg font-bold">{emAndamento.pct}%</span>
                  </div>
                  <p className="mt-2 text-sm text-slate-300">
                    {emAndamento.total - emAndamento.feitas === 1 ? "Falta só 1 aula" : `Faltam ${emAndamento.total - emAndamento.feitas} aulas`} · {medalhasGanhas(emAndamento.feitas, emAndamento.pct)} de {MEDALHAS.length} medalhas
                  </p>
                  <span className="mt-6 flex w-full items-center justify-center gap-2 rounded-full bg-laranja-500 px-8 py-4 text-lg font-bold text-marca-900 shadow-lg shadow-laranja-500/30 transition group-hover:bg-laranja-400 sm:w-fit">
                    <IconePlay className="h-6 w-6" /> {emAndamento.feitas === 0 ? "Começar agora" : "Continuar aula"}
                  </span>
                </div>
              </div>
            </Link>
          )}
          {/* Fica depois do "Continuar aula" para não empurrar o botão principal para baixo. */}
          {carteirinhaLigada && <AvisoCarteirinha venda={vendaCarteirinhaLigada(config)} temCertificado={temCertificado} estudando={estudando} naPreLista={naPreLista} />}

          <h2 className="mt-12 text-xl font-bold text-marca-900">Todos os meus cursos</h2>
          <div className="mt-5 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {cursos.map((c) => (
              <Link
                prefetch={false}
                key={c.curso.id}
                href={`/minha-conta/cursos/${c.curso.slug}`}
                className="group flex flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white transition hover:-translate-y-1 hover:shadow-xl"
              >
                <CapaCurso curso={c.curso} />
                <div className="flex flex-1 flex-col p-6">
                  <h2 className="text-lg font-bold leading-snug text-marca-900">{c.curso.nome}</h2>
                  <p className="mt-1 text-sm text-slate-500">{c.feitas} de {c.total} aulas concluídas</p>
                  <div className="mt-auto pt-5">
                    <div className="flex items-center gap-3">
                      <BarraProgresso pct={c.pct} />
                      <span className="w-10 text-right text-sm font-bold text-marca-900">{c.pct}%</span>
                    </div>
                    {c.pct === 100 ? (
                      <p className="mt-3 flex items-center gap-2 text-sm font-semibold text-green-700">
                        <IconeCertificado className="h-5 w-5" /> Curso concluído
                      </p>
                    ) : (
                      <p className="mt-3 flex items-center gap-2 text-sm font-semibold text-laranja-600">
                        <IconeMedalha className="h-5 w-5" /> {medalhasGanhas(c.feitas, c.pct)} de {MEDALHAS.length} medalhas
                      </p>
                    )}
                  </div>
                </div>
              </Link>
            ))}
          </div>

          {combinam.length > 0 && (
            <section className="mt-14">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <h2 className="text-xl font-bold text-marca-900">Cursos que combinam com você</h2>
                {areaPrincipal && (
                  <Link prefetch={false} href={`/cursos?categoria=${encodeURIComponent(areaPrincipal)}`} className="text-sm font-bold text-laranja-600 hover:underline">
                    Ver mais de {areaPrincipal}
                  </Link>
                )}
              </div>
              <div className="mt-5 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {combinam.map((c) => <CartaoCurso key={c.id} curso={c} />)}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
