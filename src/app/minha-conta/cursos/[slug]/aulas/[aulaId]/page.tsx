import type { Metadata } from "next";
import Link from "next/link";
import { after } from "next/server";
import { situacaoCertificado } from "@/lib/certificados";
import { lembrarDeComprar } from "@/lib/lembrete-certificado";
import { prazoDoCurso } from "@/lib/prazo-certificado";
import { dataCurta } from "@/lib/prazo-acesso";
import { AvisoVisivel } from "@/components/AvisoVisivel";
import { AvisoPrazo } from "@/components/aluno/CartaoCertificado";
import { fonteVideo, VIDEO_PARABENS_PADRAO } from "@/lib/video";
import { VideoParabens } from "@/components/aluno/VideoParabens";
import { notFound, redirect } from "next/navigation";
import { cursoDoAluno, exigirAluno } from "@/lib/area-aluno";
import { BarraProgresso } from "@/components/aluno/Progresso";
import { apostilaDoCurso, conteudoDaAula } from "@/lib/conteudo-escola";
import { provaDaAula } from "@/lib/provas";
import { AulaInterativa } from "@/components/aluno/AulaInterativa";
import { EstudoAula } from "@/components/aluno/EstudoAula";
import { estudoDaAula } from "@/lib/estudo-aulas";
import { lerAnotacao } from "@/lib/anotacoes";
import { BotaoPesquisa } from "@/components/aluno/BotaoPesquisa";
import { CelebracaoAula } from "@/components/aluno/CelebracaoAula";
import { medalhaNova } from "@/components/aluno/Conquistas";
import { obterConfigLoja } from "@/lib/dados";
import { situacaoDaAula } from "@/lib/regras-aula";
import { IconeCadeado, IconeCheck, IconeChevron, IconeSeta } from "@/components/Icones";

export const metadata: Metadata = { title: "Aula", robots: { index: false } };

type Props = { params: Promise<{ slug: string; aulaId: string }>; searchParams: Promise<{ trancada?: string; feita?: string }> };

export default async function Aula({ params, searchParams }: Props) {
  const aluno = await exigirAluno();
  const { slug, aulaId: bruto } = await params;
  const { trancada: trancadaId, feita: feitaId } = await searchParams;
  const aulaId = decodeURIComponent(bruto);
  const c = await cursoDoAluno(aluno.email, slug);
  const i = c.aulas.findIndex((a) => a.id === aulaId);
  if (i < 0) notFound();
  // Aula bloqueada: manda para a primeira aula ainda não concluída, com um aviso explicando o que falta.
  if (i > c.liberadaAte)
    redirect(`/minha-conta/cursos/${slug}/aulas/${encodeURIComponent(c.aulas[c.liberadaAte].id)}?trancada=${encodeURIComponent(aulaId)}`);
  const aula = c.aulas[i];
  const anterior = c.aulas[i - 1];
  const proxima = c.aulas[i + 1];
  const feita = c.concluidas.has(aula.id);
  const conteudo = conteudoDaAula(c.curso.id, i, aula.titulo);
  const apostila = apostilaDoCurso(c.curso.id);
  const prova = provaDaAula(c.curso.nome, i, aula.titulo);
  // Resumo, glossário e anotações: só nos cursos que já têm o texto escrito (por enquanto, Excel).
  const estudo = estudoDaAula(c.curso.id, i, aula.titulo);
  const [sit, loja, anotacao] = await Promise.all([
    situacaoDaAula(aluno.email, c, i),
    obterConfigLoja(),
    estudo ? lerAnotacao(aluno.email, c.curso.id, aula.id).catch(() => "") : Promise.resolve(""),
  ]);
  // Vídeo de parabéns (Configurações da loja): só na última aula, depois de concluir o curso.
  const videoParabens = loja.videoParabens ? fonteVideo(loja.videoParabens) : null;
  const link = (id: string) => `/minha-conta/cursos/${slug}/aulas/${encodeURIComponent(id)}`;
  // O aluno tocou numa aula trancada: explica que precisa terminar esta aula primeiro (antes a tela só voltava, sem aviso).
  const trancada = trancadaId && !feita ? c.aulas.find((a) => a.id === trancadaId) : undefined;
  const faltas = [
    !sit.videoOk && "assistir a pelo menos 80% do vídeo",
    !sit.provaOk && "acertar a prova",
    "clicar em Concluir",
  ].filter(Boolean) as string[];
  // Curso concluído: esta tela mostra o quadro "Emitir certificado". Se o certificado é pago e não foi comprado,
  // agenda o e-mail de parabéns (sai 1 hora depois; cancelado se comprar antes).
  const concluido = c.total > 0 && c.feitas === c.total;
  const aguardandoPagamento = concluido && (await situacaoCertificado(aluno.email, c)).estado === "aguardando_pagamento";
  if (aguardandoPagamento) after(() => lembrarDeComprar(aluno.email, c.curso.id));
  // Prazo de 30 dias (aviso discreto no quadro "Curso concluído").
  const prazo = aguardandoPagamento ? await prazoDoCurso(aluno.email, c.curso.id).catch(() => null) : null;
  // Acabou de concluir a aula anterior (veio do botão "Concluir e ir para a próxima"): comemora.
  const celebrar = feitaId && anterior?.id === feitaId && c.concluidas.has(feitaId) && !concluido;

  return (
    <div className="mx-auto grid max-w-7xl gap-8 px-4 py-8 sm:px-6 lg:grid-cols-[1fr_360px]">
      <div className="min-w-0">
        <Link prefetch={false} href={`/minha-conta/cursos/${slug}`} className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-marca-900">
          <IconeChevron className="h-4 w-4 rotate-90" /> {c.curso.nome}
        </Link>

        <p className="mt-6 text-sm font-semibold text-laranja-600">{aula.modulo} · Aula {i + 1} de {c.total}</p>
        <h1 className="mt-1 text-2xl font-extrabold text-marca-900 sm:text-3xl">{aula.titulo}</h1>

        {/* No celular a lista de aulas fica no fim da página: mostra o progresso aqui em cima, com atalho para a lista. */}
        <div className="mt-3 flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 lg:hidden">
          <BarraProgresso pct={c.pct} />
          <span className="shrink-0 text-sm font-bold text-marca-900">{c.pct}% do curso</span>
          <a href="#aulas" className="shrink-0 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-marca-900 hover:border-marca-900">Ver aulas</a>
        </div>

        {celebrar && <CelebracaoAula numero={i} faltam={c.total - c.feitas} medalha={medalhaNova(c.feitas - 1, c.feitas, c.total)} />}

        {trancada && (
          <AvisoVisivel className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-amber-900">
            <p className="flex items-center gap-2 font-bold">
              <IconeCadeado className="h-5 w-5 shrink-0" /> A aula {c.aulas.indexOf(trancada) + 1} ({trancada.titulo}) ainda está trancada.
            </p>
            <p className="mt-1 text-sm">
              As aulas abrem uma de cada vez. Para liberar a próxima, termine esta aula: {faltas.slice(0, -1).join(", ")}
              {faltas.length > 1 ? " e " : ""}{faltas[faltas.length - 1]}.
            </p>
          </AvisoVisivel>
        )}

        <AulaInterativa
          slug={slug}
          aulaId={aula.id}
          titulo={aula.titulo}
          embed={conteudo?.embed ?? null}
          tipo={sit.tipo}
          feita={feita}
          videoOk={sit.videoOk}
          provaOk={sit.provaOk}
          faltamSegundos={sit.faltamSegundos}
          proximaId={proxima?.id ?? null}
          perguntas={prova}
          apostila={apostila}
          estudo={estudo ? <EstudoAula key={aula.id} slug={slug} aulaId={aula.id} resumo={estudo.resumo} glossario={estudo.glossario} anotacao={anotacao} temVideo={sit.tipo === "panda" && Boolean(conteudo?.embed)} /> : undefined}
        />

        {c.total > 0 && c.feitas === c.total && !proxima && videoParabens && (
          <div className="mt-8">
            <p className="text-sm font-bold uppercase tracking-widest text-laranja-600">Uma mensagem para você</p>
            <h2 className="mt-1 text-2xl font-extrabold text-marca-900">Parabéns por chegar até o fim! 🎉</h2>
            {videoParabens.tipo === "arquivo" ? (
              <VideoParabens src={videoParabens.src} capa={videoParabens.src === VIDEO_PARABENS_PADRAO ? "/video/parabens-capa.jpg" : undefined} chave={c.curso.id} />
            ) : (
            <div className="mt-4 aspect-video overflow-hidden rounded-3xl bg-marca-950">
              <iframe
                src={videoParabens.src}
                title="Parabéns por concluir o curso"
                className="h-full w-full border-0"
                allow="accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture; fullscreen"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
              />
            </div>
            )}
          </div>
        )}

        {c.total > 0 && c.feitas === c.total && (
          <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-marca-900 p-6 text-white">
            <div>
              <p className="text-sm font-bold uppercase tracking-widest text-laranja-500">Curso concluído</p>
              <p className="mt-1 text-lg font-bold">Parabéns! Seu certificado já pode ser emitido.</p>
            </div>
            <Link prefetch={false} href={`/minha-conta/cursos/${slug}#certificado`} className="rounded-full bg-laranja-500 px-6 py-3 font-bold text-marca-900 hover:bg-laranja-400">
              Emitir certificado
            </Link>
            {prazo && <AvisoPrazo ate={dataCurta(prazo)} claro className="w-full" />}
          </div>
        )}

        {loja.pesquisaNasAulas && <BotaoPesquisa slug={slug} aulaId={aula.id} />}

        <div className="mt-8 grid grid-cols-2 gap-2 sm:flex">
          {anterior && (
            <Link prefetch={false} href={link(anterior.id)} className="col-start-1 inline-flex items-center justify-center gap-1 rounded-full border border-slate-200 bg-white px-5 py-3.5 text-sm font-semibold text-slate-600 hover:border-marca-900">
              <IconeChevron className="h-4 w-4 rotate-90" /> Anterior
            </Link>
          )}
          {proxima && feita && (
            <Link href={link(proxima.id)} className="col-start-2 inline-flex items-center justify-center gap-1 rounded-full border border-slate-200 bg-white px-5 py-3.5 text-sm font-semibold text-slate-600 hover:border-marca-900">
              Próxima <IconeSeta className="h-4 w-4" />
            </Link>
          )}
        </div>
      </div>

      <aside id="aulas" className="scroll-mt-24 h-fit overflow-hidden rounded-3xl border border-slate-200 bg-white lg:sticky lg:top-24">
        <div className="border-b border-slate-100 p-5">
          <p className="text-sm font-semibold text-marca-900">Seu progresso</p>
          <div className="mt-2 flex items-center gap-3"><BarraProgresso pct={c.pct} /><span className="text-sm font-bold text-marca-900">{c.pct}%</span></div>
        </div>
        <div className="max-h-[60vh] overflow-y-auto">
          {c.modulos.map((m) => (
            <div key={m.nome}>
              <p className="bg-slate-50 px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-slate-500">{m.nome}</p>
              {m.aulas.map((a) => {
                const ok = c.concluidas.has(a.id);
                const atual = a.id === aula.id;
                if (c.aulas.indexOf(a) > c.liberadaAte)
                  return (
                    <Link key={a.id} href={link(a.id)} prefetch={false} className="flex items-center gap-3 px-5 py-3 text-sm text-slate-400" title="Conclua as aulas anteriores para liberar">
                      <IconeCadeado className="h-5 w-5 shrink-0" />
                      {a.titulo}
                    </Link>
                  );
                return (
                  <Link prefetch={false} key={a.id} href={link(a.id)} className={`flex items-center gap-3 px-5 py-3 text-sm ${atual ? "bg-laranja-500/10 font-semibold text-marca-900" : "text-slate-600 hover:bg-marca-50"}`}>
                    <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${ok ? "bg-green-500 text-white" : atual ? "border-2 border-laranja-500" : "border-2 border-slate-200"}`}>
                      {ok && <IconeCheck className="h-3.5 w-3.5" />}
                    </span>
                    {a.titulo}
                  </Link>
                );
              })}
            </div>
          ))}
        </div>
      </aside>
    </div>
  );
}
