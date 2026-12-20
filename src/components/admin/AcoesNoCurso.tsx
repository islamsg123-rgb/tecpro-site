"use client";

import { useState } from "react";
import { BotaoSegurar } from "@/components/animacoes/BotaoSegurar";
import { ChaveDeslizante } from "@/components/animacoes/ChaveDeslizante";

/**
 * Seção "Ações no curso" da ficha do aluno: pular para uma aula, concluir o curso e certificar.
 * Cada ação pede confirmação antes de gravar (o botão principal só abre o "Tem certeza?").
 */

export interface CursoParaAcao {
  id: string;
  nome: string;
  total: number;
  feitas: number;
  /** Índice (0, 1, 2...) da aula em que o aluno está: a primeira que falta. */
  atual: number;
  aulas: string[];
  certificado: string | null;
}

type Aba = "pulo" | "concluir" | "certificar";

export function AcoesNoCurso({ email, nomeAluno, cursos, cursoInicial, acao, aviso }: {
  email: string;
  nomeAluno: string;
  cursos: CursoParaAcao[];
  cursoInicial?: string;
  acao: (f: FormData) => Promise<void>;
  aviso: [string, boolean] | null;
}) {
  const [cursoId, setCursoId] = useState(cursos.some((c) => c.id === cursoInicial) ? cursoInicial! : cursos[0]?.id ?? "");
  const [aba, setAba] = useState<Aba>("pulo");
  const [confirmar, setConfirmar] = useState(false);
  const c = cursos.find((x) => x.id === cursoId);
  const concluido = c ? c.feitas >= c.total : false;
  const [aula, setAula] = useState<number>(c ? Math.min(c.atual + 1, c.total - 1) : 0);

  const trocarCurso = (id: string) => {
    setCursoId(id);
    setConfirmar(false);
    const novo = cursos.find((x) => x.id === id);
    if (novo) setAula(Math.min(novo.atual + 1, novo.total - 1));
  };
  const trocarAba = (a: Aba) => { setAba(a); setConfirmar(false); };

  if (!c) return null;
  const faltam = c.total - c.feitas;
  const aluno = "o aluno";
  const opcoesPulo = c.aulas.map((t, i) => ({ t, i })).filter(({ i }) => i > c.atual);

  // O que aparece na confirmação e se a ação pode ser feita agora.
  let resumo = "";
  let bloqueio: string | null = null;
  let botao = "";
  if (aba === "pulo") {
    botao = `Pular para a aula ${aula + 1}`;
    if (concluido) bloqueio = "Curso já concluído.";
    else if (!opcoesPulo.length) bloqueio = "O aluno já está na última aula. Use Concluir.";
    else resumo = aula - c.atual === 1
      ? `A aula ${c.atual + 1} fica concluída e ${aluno} vai para a aula ${aula + 1}.`
      : `As aulas ${c.atual + 1} a ${aula} ficam concluídas e ${aluno} vai para a aula ${aula + 1}.`;
  } else if (aba === "concluir") {
    botao = "Concluir o curso";
    if (concluido) bloqueio = "Curso já concluído.";
    else resumo = `${faltam === 1 ? "A aula que falta fica concluída" : `As ${faltam} aulas que faltam ficam concluídas`} e o curso termina para ${aluno}.`;
  } else {
    botao = "Certificar o aluno";
    if (c.certificado) bloqueio = `Certificado já emitido (${c.certificado}).`;
    else resumo = `${faltam ? `O curso fica concluído (${faltam} ${faltam === 1 ? "aula" : "aulas"}) e o` : "O"} certificado é emitido sem cobrança, no nome ${nomeAluno}. O PDF vai para o e-mail do aluno.`;
  }

  const abas: [Aba, string][] = [["pulo", "Pular aula"], ["concluir", "Concluir"], ["certificar", "Certificar"]];

  return (
    <section id="acoes" className="scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-5 text-sm lg:sticky lg:top-20">
      <h3 className="text-base font-bold text-marca-900">Ações no curso</h3>

      {aviso && (
        <p className={`mt-3 rounded-xl border p-3 ${aviso[1] ? "border-green-200 bg-green-50 text-green-800" : "border-red-200 bg-red-50 text-red-700"}`}>{aviso[0]}</p>
      )}

      <label className="mt-3 block text-xs font-semibold text-slate-500">Curso
        <select value={cursoId} onChange={(e) => trocarCurso(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-marca-900">
          {cursos.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
        </select>
      </label>
      <p className="mt-2 text-xs text-slate-500">
        {c.certificado ? "Concluído · certificado emitido" : concluido ? "Concluído" : `Está na aula ${c.atual + 1} de ${c.total}`}
      </p>

      <ChaveDeslizante className="mt-4 grid grid-cols-3 gap-1 rounded-full bg-slate-100 p-1" corAtiva="bg-white shadow-sm">
        {abas.map(([id, rotulo]) => (
          <button key={id} type="button" onClick={() => trocarAba(id)} data-ativo={aba === id ? "1" : undefined}
            className={`rounded-full px-2 py-1.5 text-xs font-semibold ${aba === id ? "text-marca-900" : "text-slate-500 hover:text-marca-900"}`}>
            {rotulo}
          </button>
        ))}
      </ChaveDeslizante>

      <form action={acao} className="mt-4 space-y-3">
        <input type="hidden" name="email" value={email} />
        <input type="hidden" name="cursoId" value={c.id} />
        <input type="hidden" name="tipo" value={aba} />

        {aba === "pulo" && !bloqueio && (
          <label className="block text-xs font-semibold text-slate-500">Pular para a aula
            <select name="aula" value={aula} onChange={(e) => { setAula(Number(e.target.value)); setConfirmar(false); }}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-marca-900">
              {opcoesPulo.map(({ t, i }) => <option key={i} value={i}>{i + 1}. {t}</option>)}
            </select>
          </label>
        )}

        {bloqueio ? (
          <p className="rounded-xl bg-slate-50 p-3 text-slate-600">{bloqueio}</p>
        ) : (
          <>
            <label className="block text-xs font-semibold text-slate-500">Motivo (opcional)
              <input name="motivo" maxLength={300} placeholder="Ex.: gabarito errado na aula 3" className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal" />
            </label>
            {confirmar ? (
              <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-amber-900">
                <p className="font-semibold">Confirmar?</p>
                <p className="mt-1">{resumo}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {aba === "certificar" ? (
                    <BotaoSegurar className="rounded-full bg-laranja-500 px-4 py-2 text-xs font-bold text-marca-900">Segure para certificar</BotaoSegurar>
                  ) : (
                    <button className="rounded-full bg-laranja-500 px-4 py-2 text-xs font-bold text-marca-900 hover:bg-laranja-400">Sim, confirmar</button>
                  )}
                  <button type="button" onClick={() => setConfirmar(false)} className="rounded-full border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-marca-900 hover:border-marca-900">Cancelar</button>
                </div>
              </div>
            ) : (
              <button type="button" onClick={() => setConfirmar(true)} className="w-full rounded-full bg-marca-900 px-4 py-2.5 font-semibold text-white hover:bg-marca-800">
                {botao}
              </button>
            )}
          </>
        )}
      </form>
    </section>
  );
}
