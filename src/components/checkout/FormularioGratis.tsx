"use client";

import { startTransition, useActionState, useEffect, useState } from "react";
import Link from "next/link";
import type { Curso } from "@/lib/types";
import { CapaCurso } from "../CapaCurso";
import { eventoMeta } from "../MetaPixel";
import { matricularGratis, type EstadoGratis } from "@/app/checkout/acoes";
import { mascaraCpf, mascaraTelefone } from "@/lib/validacao";
import { IconeCheck } from "../Icones";
import { Campo } from "./FormularioCheckout";
import { AvisoVisivel } from "../AvisoVisivel";
import { CaixaTermos } from "./CaixaTermos";

/** Matrícula em curso gratuito: só os dados do aluno, sem pagamento. */
/** Cidade e estado não são pedidos aqui: vêm da localização aproximada da conexão (ver matricularGratis). */
/**
 * rapida: aluno logado com cadastro completo e Termos já aceitos. Aparece só um botão (matrícula com 1 toque).
 * sugestoes: cursos grátis da mesma área, oferecidos na tela "Matrícula feita!" para matricular também com 1 toque.
 */
export function FormularioGratis({ cursoId, rapida = null, sugestoes = [], nomeInicial, emailInicial, cpfInicial, telefoneInicial }: {
  cursoId: string; rapida?: { nome: string; email: string } | null; sugestoes?: Curso[];
  nomeInicial?: string; emailInicial?: string; cidadeInicial?: string; estadoInicial?: string; cpfInicial?: string; telefoneInicial?: string;
}) {
  const [estado, acao, enviando] = useActionState<EstadoGratis, FormData>(matricularGratis, {});
  const e = estado.campos ?? {};
  // Os dados enviados ficam guardados para as sugestões ("Matricular também") usarem os mesmos dados.
  const [ultimoEnvio, setUltimoEnvio] = useState<FormData | null>(null);
  const [trocarDados, setTrocarDados] = useState(false);
  const usarRapida = Boolean(rapida) && !trocarDados && !estado.pedirFormulario;
  const enviar = (dados: FormData) => {
    setUltimoEnvio(dados);
    startTransition(() => acao(dados));
  };

  // Matrícula grátis concluída: avisa o pixel da Meta (é o resultado que os anúncios otimizam).
  useEffect(() => {
    if (estado.matriculadoEm) eventoMeta("CompleteRegistration", { content_name: cursoId, status: "gratis" });
  }, [estado.matriculadoEm, cursoId]);

  if (estado.matriculadoEm) {
    return (
      <AvisoVisivel className="rounded-3xl border border-green-200 bg-white p-8 text-center">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-green-100 text-green-700">
          <IconeCheck className="h-7 w-7" />
        </span>
        <h2 className="mt-4 text-2xl font-extrabold text-marca-900">Matrícula feita!</h2>
        <p className="mt-2 text-slate-600">
          Seu curso já está liberado. Para começar, entre na área do aluno com o e-mail <strong>{estado.matriculadoEm}</strong>.
        </p>
        {/* Leva direto para a 1ª aula (se precisar entrar antes, a tela de entrar já vem com o e-mail e volta para a aula). */}
        <a href={estado.slug ? `/continuar/${estado.slug}?para=aula` : "/entrar"} className="mt-6 inline-block rounded-full bg-laranja-500 px-8 py-3.5 font-bold text-marca-900 hover:bg-laranja-400">
          Começar a 1ª aula agora
        </a>
        {sugestoes.length > 0 && ultimoEnvio && (
          <SugestoesDepois sugestoes={sugestoes} dados={ultimoEnvio} />
        )}
      </AvisoVisivel>
    );
  }

  if (usarRapida && rapida) {
    return (
      <form
        className="space-y-6"
        onSubmit={(ev) => {
          ev.preventDefault();
          const dados = new FormData();
          dados.set("cursoId", cursoId);
          dados.set("rapido", "1");
          enviar(dados);
        }}
      >
        <div className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8">
          <h2 className="text-lg font-bold text-marca-900">Matrícula com 1 toque</h2>
          <p className="mt-1 text-sm text-slate-500">Você já é aluno. Vamos usar os dados do seu cadastro.</p>
          <div className="mt-5 flex items-center gap-3 rounded-2xl bg-marca-50/60 p-4">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-marca-900 font-bold text-laranja-500">
              {rapida.nome[0]?.toUpperCase()}
            </span>
            <span className="min-w-0">
              <span className="block truncate font-semibold text-marca-900">{rapida.nome}</span>
              <span className="block truncate text-sm text-slate-500">{rapida.email}</span>
            </span>
          </div>
          <button type="button" onClick={() => setTrocarDados(true)} className="mt-3 text-sm font-semibold text-marca-700 underline underline-offset-2 hover:text-marca-500">
            Usar outros dados
          </button>
        </div>
        {estado.erro && (
          <p role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-700">{estado.erro}</p>
        )}
        <button
          type="submit"
          disabled={enviando}
          className="w-full rounded-full bg-laranja-500 py-4 text-lg font-bold text-marca-900 shadow-lg shadow-laranja-500/30 transition hover:bg-laranja-400 disabled:cursor-wait disabled:opacity-70"
        >
          {enviando ? "Matriculando…" : "Matricular grátis agora"}
        </button>
      </form>
    );
  }

  return (
    <form
      className="space-y-6"
      noValidate
      onSubmit={(ev) => {
        ev.preventDefault();
        enviar(new FormData(ev.currentTarget));
      }}
    >
      <input type="hidden" name="cursoId" value={cursoId} />
      <fieldset className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8">
        <legend className="sr-only">Seus dados</legend>
        <h2 className="text-lg font-bold text-marca-900">Seus dados</h2>
        <p className="mt-1 text-sm text-slate-500">Leva menos de 1 minuto. O acesso também chega neste e-mail.</p>
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <Campo nome="nome" rotulo="Nome completo" autoComplete="name" defaultValue={nomeInicial} erro={e.nome} className="sm:col-span-2" required />
          <Campo nome="email" rotulo="E-mail" type="email" autoComplete="email" defaultValue={emailInicial} erro={e.email} className="sm:col-span-2" required />
          {/* CPF só aparece se a Escola Avançada recusar o cadastro sem ele (plano B). */}
          {estado.pedirCpf && (
            <Campo nome="cpf" rotulo="CPF" inputMode="numeric" placeholder="000.000.000-00" mascara={mascaraCpf} defaultValue={cpfInicial ? mascaraCpf(cpfInicial) : undefined} erro={e.cpf} required />
          )}
          <Campo nome="telefone" rotulo="Celular (WhatsApp)" inputMode="tel" autoComplete="tel" placeholder="(00) 00000-0000" mascara={mascaraTelefone} defaultValue={telefoneInicial ? mascaraTelefone(telefoneInicial) : undefined} erro={e.telefone} className="sm:col-span-2" required />
        </div>
        <CaixaTermos erro={e.termos} />
      </fieldset>

      {estado.erro && (
        <p role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-700">{estado.erro}</p>
      )}

      <button
        type="submit"
        disabled={enviando}
        className="w-full rounded-full bg-laranja-500 py-4 text-lg font-bold text-marca-900 shadow-lg shadow-laranja-500/30 transition hover:bg-laranja-400 disabled:cursor-wait disabled:opacity-70"
      >
        {enviando ? "Matriculando…" : "Matricular grátis e começar"}
      </button>
    </form>
  );
}

type Situacao = "enviando" | "feito" | string;

/** "Aproveite e comece também": cursos da mesma área, matriculados com os mesmos dados, 1 toque cada. */
function SugestoesDepois({ sugestoes, dados }: { sugestoes: Curso[]; dados: FormData }) {
  const [situacao, setSituacao] = useState<Record<string, Situacao>>({});

  async function matricular(c: Curso) {
    setSituacao((s) => ({ ...s, [c.id]: "enviando" }));
    const f = new FormData();
    dados.forEach((v, k) => f.set(k, v));
    f.set("cursoId", c.id);
    try {
      const r = await matricularGratis({}, f);
      if (r.matriculadoEm) {
        eventoMeta("CompleteRegistration", { content_name: c.id, status: "gratis" });
        setSituacao((s) => ({ ...s, [c.id]: "feito" }));
      } else {
        setSituacao((s) => ({ ...s, [c.id]: r.erro ?? "Não deu certo agora. Tente de novo." }));
      }
    } catch {
      setSituacao((s) => ({ ...s, [c.id]: "Não deu certo agora. Tente de novo." }));
    }
  }

  return (
    <div className="mt-8 border-t border-slate-100 pt-6 text-left">
      <h3 className="text-center font-bold text-marca-900">Aproveite e comece também</h3>
      <p className="mt-1 text-center text-sm text-slate-500">Cursos grátis da mesma área. É só tocar para matricular.</p>
      <ul className="mt-5 space-y-3">
        {sugestoes.map((c) => {
          const s = situacao[c.id];
          return (
            <li key={c.id} className="flex items-center gap-3 rounded-2xl border border-slate-200 p-3">
              <Link prefetch={false} href={`/cursos/${c.slug}`} className="w-24 shrink-0 overflow-hidden rounded-xl">
                <CapaCurso curso={c} comTitulo={false} />
              </Link>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold leading-snug text-marca-900">{c.nome}</span>
                <span className="text-xs text-slate-500">{c.cargaHoraria}h · grátis</span>
                {s && s !== "enviando" && s !== "feito" && <span className="mt-1 block text-xs font-medium text-red-600">{s}</span>}
              </span>
              {s === "feito" ? (
                <a href={`/continuar/${c.slug}?para=aula`} className="shrink-0 rounded-full bg-green-100 px-4 py-2 text-sm font-bold text-green-700">
                  <IconeCheck className="mr-1 inline h-4 w-4" />Matriculado
                </a>
              ) : (
                <button
                  type="button"
                  disabled={s === "enviando"}
                  onClick={() => matricular(c)}
                  className="shrink-0 rounded-full bg-marca-900 px-4 py-2 text-sm font-bold text-white transition hover:bg-laranja-500 hover:text-marca-900 disabled:cursor-wait disabled:opacity-70"
                >
                  {s === "enviando" ? "Matriculando…" : "Matricular"}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
