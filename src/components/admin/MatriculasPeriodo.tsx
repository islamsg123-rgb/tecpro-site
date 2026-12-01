import Link from "next/link";
import { getCursos } from "@/lib/cursos";
import { matriculasEntre, type AlunoNovo, type Inscricao } from "@/lib/dados/matriculas";
import {
  dataCurtaDia, diaBR, diasEntre, inicioDoDia, lerPeriodo, nomeDia, OPCOES_PERIODO, somaDias,
} from "@/lib/periodo-painel";
import { Caixa, Numero, Vazio } from "@/components/admin/Blocos";
import { Itens, Recolhivel } from "@/components/ListaRecolhida";
import { Dica } from "@/components/admin/Dica";

/**
 * Painel rápido > Matrículas por período: alunos novos e inscrições em cursos
 * hoje, ontem, nos últimos 7 ou 30 dias, ou nas datas escolhidas, comparando com o período anterior.
 */
export async function MatriculasPeriodo({ q, verAlunos }: { q: { periodo?: string; de?: string; ate?: string }; verAlunos: boolean }) {
  const hoje = diaBR();
  const p = lerPeriodo(q, hoje);
  const umDia = p.de === p.ate;
  const qtdDias = diasEntre(p.de, p.ate);
  // Para o gráfico de um dia só, mostra a semana que termina nele (e compara com o período anterior).
  const buscaDe = umDia ? [somaDias(p.ate, -6), p.antDe].sort()[0] : p.antDe;

  const [dados, cursos] = await Promise.all([
    matriculasEntre(inicioDoDia(buscaDe), inicioDoDia(somaDias(p.ate, 1))).catch((e) => {
      console.error("[matriculas]", e instanceof Error ? e.message : e);
      return null;
    }),
    getCursos().catch(() => []),
  ]);
  const curso = new Map(cursos.map((c) => [c.id, c]));

  const dia = (iso: string) => diaBR(iso);
  const entre = <T extends { em: string }>(l: T[], de: string, ate: string) => l.filter((x) => dia(x.em) >= de && dia(x.em) <= ate);
  const novos: AlunoNovo[] = dados ? entre(dados.alunosNovos, p.de, p.ate) : [];
  const novosAntes = dados ? entre(dados.alunosNovos, p.antDe, p.antAte).length : 0;
  const insc: Inscricao[] = dados ? entre(dados.inscricoes, p.de, p.ate) : [];
  const gratis = insc.filter((i) => curso.get(i.cursoId)?.gratuito ?? !i.valorCentavos).length;
  const variacao = novosAntes ? Math.round(((novos.length - novosAntes) / novosAntes) * 100) : null;

  // Cursos mais procurados no período.
  const porCurso = new Map<string, number>();
  for (const i of insc) porCurso.set(i.cursoId, (porCurso.get(i.cursoId) ?? 0) + 1);
  const ranking = [...porCurso].sort((a, b) => b[1] - a[1]);
  const nomeCurso = (id: string) => curso.get(id)?.nome ?? `Curso ${id}`;

  // Gráfico: alunos novos por dia (um dia só = a semana que termina nele; acima de 31 dias, por mês).
  const porMes = qtdDias > 31;
  const contaDia = (d: string) => (dados ? dados.alunosNovos.filter((a) => dia(a.em) === d).length : 0);
  const barras = umDia
    ? Array.from({ length: 7 }, (_, i) => somaDias(p.ate, i - 6)).map((d) => ({ chave: d, rotulo: nomeDia(d), n: contaDia(d), destaque: d === p.ate }))
    : porMes
      ? [...new Set(Array.from({ length: qtdDias }, (_, i) => somaDias(p.de, i).slice(0, 7)))].map((m) => ({
          chave: m,
          rotulo: new Date(`${m}-15T12:00:00-03:00`).toLocaleDateString("pt-BR", { month: "short", timeZone: "America/Sao_Paulo" }).replace(".", ""),
          n: novos.filter((a) => dia(a.em).startsWith(m)).length,
          destaque: false,
        }))
      : Array.from({ length: qtdDias }, (_, i) => somaDias(p.de, i)).map((d) => ({ chave: d, rotulo: qtdDias > 7 ? d.slice(8) : nomeDia(d), n: contaDia(d), destaque: d === hoje }));
  const maxBarra = Math.max(1, ...barras.map((b) => b.n));
  const tituloGrafico = umDia ? (p.ate === hoje ? "Alunos novos nos últimos 7 dias" : `Alunos novos: 7 dias até ${dataCurtaDia(p.ate)}`) : porMes ? "Alunos novos mês a mês" : "Alunos novos dia a dia";

  const hora = (iso: string) => new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
  const link = (id: string) => (id === "hoje" ? "/admin#matriculas" : `/admin?periodo=${id}#matriculas`);
  const ficha = (email: string) => `/admin/alunos/ficha?email=${encodeURIComponent(email)}`;
  const cursosDoAluno = new Map<string, string[]>();
  for (const i of insc) cursosDoAluno.set(i.email, [...(cursosDoAluno.get(i.email) ?? []), nomeCurso(i.cursoId)]);

  return (
    <section id="matriculas" className="mb-8 scroll-mt-24">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <h2 className="text-xl font-extrabold text-marca-900">Matrículas: {p.titulo.toLowerCase() === "hoje" ? "hoje" : p.titulo}</h2>
      </div>
      <div className="mb-4 flex flex-wrap items-start gap-2 text-sm">
        {OPCOES_PERIODO.map((o) => (
          <Link
            key={o.id}
            href={link(o.id)}
            scroll={false}
            aria-current={p.periodo === o.id ? "page" : undefined}
            className={`rounded-full border px-4 py-2 font-semibold ${p.periodo === o.id ? "border-marca-900 bg-marca-900 text-white" : "border-slate-300 bg-white text-marca-900 hover:border-marca-900"}`}
          >
            {o.rotulo}
          </Link>
        ))}
        <details open={p.periodo === "personalizado"} className="group basis-full sm:basis-auto">
          <summary className={`inline-flex cursor-pointer list-none items-center gap-1.5 rounded-full border px-4 py-2 font-semibold [&::-webkit-details-marker]:hidden ${p.periodo === "personalizado" ? "border-marca-900 bg-marca-900 text-white" : "border-slate-300 bg-white text-marca-900 hover:border-marca-900"}`}>
            Escolher datas
            <span aria-hidden className="inline-block transition-transform group-open:rotate-180">▾</span>
          </summary>
          <form action="/admin#matriculas" className="mt-2 flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-4">
            <input type="hidden" name="periodo" value="personalizado" />
            <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600">
              De
              <input type="date" name="de" required max={hoje} defaultValue={p.de} className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-marca-900" />
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600">
              Até
              <input type="date" name="ate" required max={hoje} defaultValue={p.ate} className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-marca-900" />
            </label>
            <button className="rounded-full bg-laranja-500 px-5 py-2 text-sm font-semibold text-white hover:bg-laranja-600">Ver período</button>
          </form>
        </details>
      </div>

      {!dados && (
        <p className="mb-4 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">Não deu para ler as matrículas agora. Atualize a página em instantes.</p>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Numero
          rotulo={`Alunos novos ${p.nome}`}
          valor={String(novos.length)}
          detalhe={umDia ? "pessoas que entraram pela 1ª vez" : `média de ${(novos.length / qtdDias).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} por dia`}
          cor="laranja"
          dica={`Pessoas que viraram aluno ${p.nome}: fizeram a primeira matrícula (curso grátis ou pago) ou foram cadastradas pelo painel.`}
        />
        <Numero
          rotulo="Matrículas em cursos"
          valor={String(insc.length)}
          detalhe={`${gratis} em cursos grátis · ${insc.length - gratis} em pagos`}
          dica={`Cada curso em que alguém se inscreveu pelo site ${p.nome}. Conta também aluno antigo que entrou em mais um curso, por isso pode ser maior que o número de alunos novos.`}
        />
        <Numero
          rotulo={`Comparado a ${p.nomeAnterior}`}
          valor={variacao === null ? "—" : `${variacao >= 0 ? "+" : ""}${variacao}%`}
          detalhe={`${p.nomeAnterior}: ${novosAntes} ${novosAntes === 1 ? "aluno novo" : "alunos novos"}`}
          cor={variacao !== null && variacao < 0 ? "vermelho" : "verde"}
          dica={p.periodo === "hoje" ? "Diferença entre os alunos novos de hoje até agora e o dia de ontem inteiro." : "Diferença entre os alunos novos do período escolhido e o mesmo número de dias logo antes dele."}
        />
        <Numero
          rotulo="Curso mais procurado"
          valor={ranking.length ? String(ranking[0][1]) : "—"}
          detalhe={ranking.length ? nomeCurso(ranking[0][0]) : `nenhuma matrícula ${p.nome}`}
          href={ranking.length && verAlunos ? `/admin/cursos/alunos/${ranking[0][0]}` : undefined}
          cor="cinza"
          dica={`O curso com mais inscrições ${p.nome}. A lista completa está logo abaixo.`}
        />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Caixa titulo={tituloGrafico}>
          <div className={`flex h-32 items-end ${barras.length > 14 ? "gap-0.5" : "gap-2"}`} role="img" aria-label={tituloGrafico}>
            {barras.map((b) => (
              <div key={b.chave} className="group relative flex h-full min-w-0 flex-1 flex-col justify-end">
                <div className={`rounded-t-md ${b.destaque ? "bg-laranja-500" : "bg-marca-700/70 group-hover:bg-marca-700"}`} style={{ height: `${Math.max(b.n ? 4 : 1, (b.n / maxBarra) * 100)}%` }} />
                <span className="pointer-events-none absolute -top-8 left-1/2 z-10 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-marca-900 px-2 py-1 text-xs text-white group-hover:block">
                  {b.n} {b.n === 1 ? "aluno" : "alunos"}
                </span>
              </div>
            ))}
          </div>
          <div className={`mt-2 flex ${barras.length > 14 ? "gap-0.5" : "gap-2"}`}>
            {barras.map((b, i) => (
              <span key={b.chave} className="min-w-0 flex-1 text-center text-[10px] text-slate-500">
                {barras.length > 16 && i % 3 !== 0 && i !== barras.length - 1 ? "" : b.rotulo}
              </span>
            ))}
          </div>
        </Caixa>

        <Caixa titulo="Cursos mais procurados">
          {!ranking.length ? (
            <Vazio>Nenhuma matrícula em curso {p.nome}.</Vazio>
          ) : (
            <Recolhivel total={ranking.length} mostrar={5}>
              <ul className="space-y-2 text-sm"><Itens>
                {ranking.map(([id, n]) => (
                  <li key={id} className="flex items-center justify-between gap-3">
                    {verAlunos ? (
                      <Link href={`/admin/cursos/alunos/${id}`} className="min-w-0 truncate text-marca-900 hover:underline">{nomeCurso(id)}</Link>
                    ) : (
                      <span className="min-w-0 truncate text-marca-900">{nomeCurso(id)}</span>
                    )}
                    <span className="shrink-0 font-semibold text-marca-900">{n}</span>
                  </li>
                ))}
              </Itens></ul>
            </Recolhivel>
          )}
        </Caixa>

        <Caixa titulo={`Quem entrou ${p.nome}`}>
          {!novos.length ? (
            <Vazio>Nenhum aluno novo {p.nome}.</Vazio>
          ) : (
            <Recolhivel total={novos.length}>
              <ul className="divide-y divide-slate-100 text-sm"><Itens>
                {novos.map((a) => {
                  const nome = a.nome ?? a.email;
                  const cursosDele = cursosDoAluno.get(a.email);
                  return (
                    <li key={a.email} className="flex items-center gap-3 py-2">
                      <span className="w-12 shrink-0 font-mono text-xs leading-tight text-slate-500">
                        {!umDia && <span className="block font-semibold text-slate-700">{dataCurtaDia(dia(a.em))}</span>}
                        {hora(a.em)}
                      </span>
                      <span className="min-w-0 flex-1">
                        {verAlunos ? (
                          <Link href={ficha(a.email)} className="block truncate font-semibold text-marca-900 hover:underline">{nome}</Link>
                        ) : (
                          <span className="block truncate font-semibold text-marca-900">{nome}</span>
                        )}
                        {cursosDele && (
                          <Dica texto={cursosDele.join(" · ")} className="block min-w-0">
                            <span className="block truncate text-xs text-slate-500">{cursosDele.join(" · ")}</span>
                          </Dica>
                        )}
                      </span>
                    </li>
                  );
                })}
              </Itens></ul>
            </Recolhivel>
          )}
        </Caixa>
      </div>
    </section>
  );
}
