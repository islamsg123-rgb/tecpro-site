import Link from "next/link";
import { getCursos } from "@/lib/cursos";
import { matriculasEntre, type AlunoNovo, type Inscricao } from "@/lib/dados/matriculas";
import {
  corteMesmoHorario, dataCurtaDia, diaBR, diasEntre, inicioDoDia, lerPeriodo, nomeDia, OPCOES_PERIODO, somaDias, textoComparacao,
} from "@/lib/periodo-painel";
import { Caixa, Numero, Vazio } from "@/components/admin/Blocos";
import { Itens, Recolhivel } from "@/components/ListaRecolhida";
import { Dica } from "@/components/admin/Dica";
import { GraficoTempo } from "@/components/admin/GraficoTempo";
import { EscolhaPeriodo } from "@/components/admin/EscolhaPeriodo";

/**
 * Painel rápido > Matrículas por período: alunos novos e inscrições em cursos
 * hoje, ontem, nos últimos 7 ou 30 dias, ou nas datas escolhidas, comparando com o período anterior.
 */
/** A lista "Quem entrou" leva no máximo isto para a página (30 dias podem ter milhares). */
const MAX_LISTA = 100;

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

  // Cada data vira dia uma vez só (antes era recalculada a cada filtro, milhares de vezes).
  const cacheDia = new Map<string, string>();
  const dia = (iso: string) => {
    let d = cacheDia.get(iso);
    if (d === undefined) cacheDia.set(iso, (d = diaBR(iso)));
    return d;
  };
  const entre = <T extends { em: string }>(l: T[], de: string, ate: string) => l.filter((x) => dia(x.em) >= de && dia(x.em) <= ate);
  const novos: AlunoNovo[] = dados ? entre(dados.alunosNovos, p.de, p.ate) : [];
  // Se o período termina hoje, o anterior é cortado no mesmo horário (hoje às 11:32 x ontem até 11:32).
  const corte = corteMesmoHorario(p, hoje);
  const novosAntes = dados
    ? entre(dados.alunosNovos, p.antDe, p.antAte).filter((a) => !corte || dia(a.em) !== p.antAte || Date.parse(a.em) <= corte.ate).length
    : 0;
  const nomeComparado = corte ? `${p.nomeAnterior} até ${corte.hora}` : p.nomeAnterior;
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
  const porDia = new Map<string, number>();
  for (const a of dados?.alunosNovos ?? []) porDia.set(dia(a.em), (porDia.get(dia(a.em)) ?? 0) + 1);
  const contaDia = (d: string) => porDia.get(d) ?? 0;
  // Um dia só = a semana que termina nele; até 31 dias = dia a dia; mais = mês a mês.
  const barras = umDia
    ? Array.from({ length: 7 }, (_, i) => somaDias(p.ate, i - 6)).map((d) => ({ chave: d, rotulo: nomeDia(d), n: contaDia(d), destaque: d === p.ate }))
    : porMes
      ? [...new Set(Array.from({ length: qtdDias }, (_, i) => somaDias(p.de, i).slice(0, 7)))].map((m) => ({
          chave: m,
          rotulo: new Date(`${m}-15T12:00:00-03:00`).toLocaleDateString("pt-BR", { month: "short", timeZone: "America/Sao_Paulo" }).replace(".", ""),
          n: novos.filter((a) => dia(a.em).startsWith(m)).length,
          destaque: false,
        }))
      : Array.from({ length: qtdDias }, (_, i) => somaDias(p.de, i)).map((d) => ({ chave: d, rotulo: qtdDias > 7 ? dataCurtaDia(d) : nomeDia(d), n: contaDia(d), destaque: d === hoje }));
  const tituloGrafico = umDia ? (p.ate === hoje ? "Alunos novos nos últimos 7 dias" : `Alunos novos: 7 dias até ${dataCurtaDia(p.ate)}`) : porMes ? "Alunos novos mês a mês" : `Alunos novos dia a dia · ${p.titulo}`;

  const hora = (iso: string) => new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
  const ficha = (email: string) => `/admin/alunos/ficha?email=${encodeURIComponent(email)}`;
  const cursosDoAluno = new Map<string, string[]>();
  for (const i of insc) cursosDoAluno.set(i.email, [...(cursosDoAluno.get(i.email) ?? []), nomeCurso(i.cursoId)]);

  return (
    <section id="matriculas" className="mb-8 scroll-mt-24">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <h2 className="text-lg font-bold text-marca-900">Matrículas: {p.titulo.toLowerCase() === "hoje" ? "hoje" : p.titulo}</h2>
      </div>
      <EscolhaPeriodo caminho="/admin" p={p} opcoes={OPCOES_PERIODO} hoje={hoje} ancora="matriculas" className="mb-4" />

      {!dados && (
        <p className="mb-4 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">Não deu para ler as matrículas agora. Atualize a página em instantes.</p>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <Numero
          rotulo={`Alunos novos ${p.nome}`}
          valor={String(novos.length)}
          detalhe={umDia ? "pessoas que entraram pela 1ª vez" : `média de ${(novos.length / qtdDias).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} por dia`}
          cor="laranja"
          variacao={variacao}
          textoVariacao={textoComparacao(p, corte)}
          serie={barras.map((b) => b.n)}
          dica={`Pessoas que viraram aluno ${p.nome}: fizeram a primeira matrícula (curso grátis ou pago) ou foram cadastradas pelo painel. A etiqueta compara com ${nomeComparado}.`}
        />
        <Numero
          rotulo="Matrículas em cursos"
          valor={String(insc.length)}
          detalhe={`${gratis} em cursos grátis · ${insc.length - gratis} em pagos`}
          dica={`Cada curso em que alguém se inscreveu pelo site ${p.nome}. Conta também aluno antigo que entrou em mais um curso, por isso pode ser maior que o número de alunos novos.`}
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
        <Caixa titulo={tituloGrafico} className="lg:col-span-2">
          <GraficoTempo
            rotulo={tituloGrafico}
            altura="h-72"
            pontos={barras.map((b) => ({ chave: b.chave, rotulo: b.rotulo, valor: b.n, balao: `${b.n} ${b.n === 1 ? "aluno" : "alunos"}`, destaque: b.destaque }))}
          />
        </Caixa>

        <div className="flex flex-col gap-4">
          <Caixa titulo={`Quem entrou ${p.nome}`}>
            {!novos.length ? (
              <Vazio>Nenhum aluno novo {p.nome}.</Vazio>
            ) : (
              <Recolhivel total={Math.min(novos.length, MAX_LISTA)} mostrar={6}>
                <ul className="divide-y divide-slate-100 text-sm"><Itens>
                  {novos.slice(0, MAX_LISTA).map((a) => {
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
            {novos.length > MAX_LISTA && (
                  <p className="mt-2 text-xs text-slate-500">Mostrando os {MAX_LISTA} mais recentes de {novos.length}. A lista completa está em{" "}
                    <Link href="/admin/alunos" className="font-semibold text-marca-900 underline">Alunos</Link>.</p>
            )}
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
        </div>
      </div>
    </section>
  );
}
