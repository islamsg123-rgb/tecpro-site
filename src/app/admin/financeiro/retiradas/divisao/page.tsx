import type { Metadata } from "next";
import Link from "next/link";
import { exigirAdmin } from "@/lib/admin";
import { obterConfigRetiradas } from "@/lib/dados/retiradas";
import { Caixa, Titulo } from "@/components/admin/Blocos";
import { salvarDivisaoAcao } from "../acoes";

export const metadata: Metadata = { title: "Divisão entre sócios" };
export const dynamic = "force-dynamic";

/** Nomes dos sócios e a porcentagem combinada de cada um e da escola (a soma precisa dar 100%). */
export default async function Divisao({ searchParams }: { searchParams: Promise<{ salvo?: string; erro?: string; soma?: string }> }) {
  await exigirAdmin("financeiro");
  const [c, q] = await Promise.all([obterConfigRetiradas(), searchParams]);
  // Uma linha vazia a mais para incluir outro sócio, se um dia precisar.
  const linhas = [...c.socios, { nome: "", pct: 0 }];
  const campo = "rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-marca-900";
  const pct = (n: number, definida: boolean) => (definida ? n.toLocaleString("pt-BR") : "");

  return (
    <>
      <Titulo descricao="Combine aqui quanto do lucro fica com cada sócio e quanto fica com a escola. O lucro é o que entrou (já sem as taxas) menos anúncios e despesas. Com isso, a tela de Retiradas mostra quanto cada um ainda pode retirar no período.">
        Divisão entre sócios
      </Titulo>
      <Caixa titulo="Porcentagens combinadas" className="max-w-2xl">
        {q.salvo && <p className="mb-4 rounded-xl bg-emerald-50 p-3 text-sm font-semibold text-emerald-800">Divisão salva!</p>}
        {q.erro === "soma" && <p className="mb-4 rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-800">A soma deu {Number(q.soma ?? 0).toLocaleString("pt-BR")}%. Ajuste para fechar 100%.</p>}
        {q.erro === "dados" && <p className="mb-4 rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-800">Confira os números: use só números de 0 a 100.</p>}
        <form action={salvarDivisaoAcao} className="space-y-3">
          {linhas.map((s, i) => (
            <div key={i} className="flex flex-wrap items-center gap-3">
              <input name="socioNome" defaultValue={s.nome} maxLength={40} placeholder={i < c.socios.length ? "Nome do sócio" : "Outro sócio (opcional)"} aria-label="Nome do sócio" className={`${campo} min-w-0 flex-1`} />
              <input name="socioPct" defaultValue={s.nome ? pct(s.pct, c.definida) : ""} inputMode="decimal" placeholder="0" aria-label={`Porcentagem de ${s.nome || "outro sócio"}`} className={`${campo} w-24 text-right`} />
              <span className="text-sm text-slate-500">%</span>
            </div>
          ))}
          <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-3">
            <span className="flex-1 text-sm font-semibold text-marca-900">Escola (fica na conta / reserva)</span>
            <input name="escolaPct" defaultValue={pct(c.escolaPct, c.definida)} inputMode="decimal" placeholder="0" aria-label="Porcentagem da escola" className={`${campo} w-24 text-right`} />
            <span className="text-sm text-slate-500">%</span>
          </div>
          <p className="text-xs text-slate-500">A soma de todos precisa dar 100%. Exemplo: Islam 40, Michel 40, Escola 20.</p>
          <div className="flex items-center gap-3 pt-2">
            <button className="rounded-full bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700">Salvar divisão</button>
            <Link href="/admin/financeiro/retiradas" className="text-sm font-semibold text-marca-700 hover:underline">Voltar para Retiradas</Link>
          </div>
        </form>
      </Caixa>
    </>
  );
}
