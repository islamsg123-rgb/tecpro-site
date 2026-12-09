import Link from "next/link";
import { Dica } from "./Dica";

/**
 * Painel rápido > Caminho do aluno: o funil de quem se cadastrou até quem emitiu o certificado.
 * Só quantidades de pessoas (a Gestão não mostra dinheiro). Mostra em que etapa a escola mais perde alunos.
 */
export function FunilAlunos({ cadastraram, comecaram, concluiram, certificado, verAlunos }: {
  cadastraram: number; comecaram: number; concluiram: number; certificado: number; verAlunos: boolean;
}) {
  const etapas = [
    { rotulo: "Se cadastraram", n: cadastraram, cor: "bg-marca-900", href: "/admin/alunos", dica: "Pessoas com pelo menos um curso pelo site (grátis ou pago)." },
    { rotulo: "Começaram a estudar", n: comecaram, cor: "bg-marca-700", href: "/admin/alunos/ranking", dica: "Abriram pelo menos uma aula." },
    { rotulo: "Concluíram um curso", n: concluiram, cor: "bg-laranja-500", href: "/admin/alunos/formados", dica: "Terminaram todas as aulas de pelo menos um curso." },
    { rotulo: "Emitiram certificado", n: certificado, cor: "bg-emerald-500", href: "/admin/certificados", dica: "Têm pelo menos um certificado emitido." },
  ];
  const topo = Math.max(1, cadastraram);
  const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "—");
  // Onde se perde mais gente: a passagem com a menor porcentagem.
  const passagens = etapas.slice(1).map((e, i) => ({ de: etapas[i], para: e, taxa: etapas[i].n ? e.n / etapas[i].n : 1 }));
  const pior = passagens.reduce((m, x) => (x.taxa < m.taxa ? x : m), passagens[0]);

  return (
    <section className="h-full rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-6">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-bold text-marca-900">Caminho do aluno</h2>
        <span className="text-xs text-slate-500">desde o começo do site</span>
      </div>
      <ol className="space-y-3">
        {etapas.map((e, i) => {
          const largura = Math.max(6, (e.n / topo) * 100);
          const barra = (
            <div className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <div className={`flex h-10 items-center rounded-xl ${e.cor} px-3 text-sm font-bold text-white transition-opacity hover:opacity-90`} style={{ width: `${largura}%`, minWidth: "4.5rem" }}>
                  {e.n.toLocaleString("pt-BR")}
                </div>
              </div>
              <div className="w-40 shrink-0 text-sm sm:w-56">
                <span className="block font-semibold text-marca-900">{e.rotulo}</span>
                <span className="block text-xs text-slate-500">
                  {i === 0 ? "100%" : `${pct(e.n, etapas[i - 1].n)} da etapa anterior · ${pct(e.n, topo)} do total`}
                </span>
              </div>
            </div>
          );
          return (
            <li key={e.rotulo}>
              <Dica texto={<>{e.dica}{verAlunos && <span className="mt-1 block text-white/70">Clique para ver a lista.</span>}</>} bloco temLink={verAlunos}>
                {verAlunos ? <Link href={e.href} className="block">{barra}</Link> : barra}
              </Dica>
            </li>
          );
        })}
      </ol>
      {pior && cadastraram > 0 && (
        <p className="mt-4 rounded-xl bg-laranja-300/20 px-4 py-3 text-sm text-marca-900">
          <strong>Onde mais se perde gente:</strong> de &quot;{pior.de.rotulo.toLowerCase()}&quot; para &quot;{pior.para.rotulo.toLowerCase()}&quot;, só{" "}
          {pct(pior.para.n, pior.de.n)} passam.
        </p>
      )}
    </section>
  );
}
