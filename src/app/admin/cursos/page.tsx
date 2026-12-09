import type { Metadata } from "next";
import { exigirAdmin } from "@/lib/admin";
import { getCursos } from "@/lib/cursos";
import { configuracoesDosCursos } from "@/lib/dados";
import { formatarPreco } from "@/lib/formatar";
import { gratuitoEmMassa, salvarCurso } from "../acoes";
import { CapaCurso } from "@/components/CapaCurso";
import { Itens, Recolhivel } from "@/components/ListaRecolhida";
import { Titulo } from "@/components/admin/Blocos";
import { Dica } from "@/components/admin/Dica";
import { CLASSE_CABECALHO_TABELA, CLASSE_CAIXA, FiltroAbas } from "@/components/admin/Visual";

export const metadata: Metadata = { title: "Cursos" };

type Props = { searchParams: Promise<{ salvo?: string; erro?: string; curso?: string; massa?: string; tipo?: string; busca?: string }> };

const reais = (c: number | null | undefined) => (c ? (c / 100).toFixed(2).replace(".", ",") : "");

const erros: Record<string, string> = {
  preco: "Preço inválido. Use um valor como 197,00 (mínimo R$ 5,00), ou deixe vazio para usar o preço da Escola Avançada.",
  certificado: "Para certificado pago, informe o valor (mínimo R$ 5,00).",
  gratuito: "Curso gratuito precisa de certificado pago: escolha \"Pago\" e informe o valor do certificado.",
};

const semAcento = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export default async function CursosAdmin({ searchParams }: Props) {
  await exigirAdmin("cursos");
  const [cursos, cfg, sp] = await Promise.all([getCursos(), configuracoesDosCursos(), searchParams]);
  const tipo = ["gratis", "pagos", "escondidos", "destaque"].includes(sp.tipo ?? "") ? sp.tipo! : "";
  const busca = (sp.busca ?? "").trim();
  const doTipo = (t: string) => cursos.filter((c) => (t === "gratis" ? c.gratuito : t === "pagos" ? !c.gratuito : t === "escondidos" ? !c.visivel : t === "destaque" ? c.destaque : true));
  const termo = semAcento(busca);
  const lista = doTipo(tipo).filter((c) => !termo || semAcento(`${c.nome} ${c.id} ${c.categoria}`).includes(termo));
  const link = (t: string) => {
    const q = new URLSearchParams();
    if (t) q.set("tipo", t);
    if (busca) q.set("busca", busca);
    const x = q.toString();
    return `/admin/cursos${x ? `?${x}` : ""}`;
  };

  return (
    <>
      <Titulo
        acao={
          <form action={gratuitoEmMassa} className="flex flex-wrap items-center gap-2">
            <Dica texto="Muda todos os cursos de uma vez. Preço, vitrine e destaque de cada curso continuam guardados.">
              <span className="text-xs text-slate-500">{cursos.filter((c) => c.gratuito).length} de {cursos.length} gratuitos</span>
            </Dica>
            <button name="acao" value="gratis" className="rounded-full bg-emerald-600 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-700">Deixar todos gratuitos</button>
            <button name="acao" value="pagos" className="rounded-full border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-700 hover:border-marca-900">Voltar todos a pagos</button>
          </form>
        }
      >
        Preço e vitrine
      </Titulo>
      {sp.massa && <p className="mb-4 rounded-2xl border border-green-200 bg-green-50 p-3 text-sm font-medium text-green-800">Pronto, todos os cursos foram atualizados.</p>}

      <div className={CLASSE_CAIXA}>
        <form className="flex flex-wrap items-center gap-3 border-b border-slate-100 p-4" action="/admin/cursos">
          <FiltroAbas
            abas={[
              { id: "", rotulo: "Todos" },
              { id: "gratis", rotulo: "Gratuitos" },
              { id: "pagos", rotulo: "Pagos" },
              { id: "destaque", rotulo: "Em destaque" },
              { id: "escondidos", rotulo: "Fora do site" },
            ].map((t) => ({ rotulo: t.rotulo, href: link(t.id), ativo: tipo === t.id, conta: doTipo(t.id).length }))}
          />
          {tipo && <input type="hidden" name="tipo" value={tipo} />}
          <label className="relative ml-auto w-full sm:w-72">
            <svg viewBox="0 0 24 24" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
            <input name="busca" defaultValue={busca} placeholder="Procurar curso pelo nome" className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm" />
          </label>
        </form>

        <div className={`hidden grid-cols-[minmax(0,2fr)_9rem_minmax(0,1.6fr)_9rem_6rem] gap-4 px-5 py-3 lg:grid ${CLASSE_CABECALHO_TABELA}`}>
          <span className="font-semibold">Curso</span>
          <Dica texto="Preço de venda na loja. Vazio = usa o preço da Escola Avançada."><span className="font-semibold">Preço (R$)</span></Dica>
          <span className="font-semibold">Vitrine</span>
          <Dica texto="Curso gratuito: o aluno paga o certificado ao concluir (individual ou pacotes, preços em Configurações da loja). Curso pago: certificado grátis."><span className="font-semibold">Certificado</span></Dica>
          <span />
        </div>

        {!lista.length ? (
          <p className="p-10 text-center text-slate-500">Nenhum curso encontrado.</p>
        ) : (
        <Recolhivel total={lista.length} mostrar={20} abertoInicial={Boolean(sp.curso)} className="pb-4"><div className="divide-y divide-slate-100"><Itens>
        {lista.map((c) => {
          const ajuste = cfg.get(c.id);
          const desteCurso = sp.curso === c.id;
          return (
            <form
              key={c.id}
              id={`curso-${c.id}`}
              action={salvarCurso}
              className={`scroll-mt-24 ${desteCurso && sp.salvo ? "bg-green-50/60" : ""}`}
            >
              <input type="hidden" name="cursoId" value={c.id} />
              <div className="grid items-center gap-4 px-5 py-3 lg:grid-cols-[minmax(0,2fr)_9rem_minmax(0,1.6fr)_9rem_6rem]">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="w-16 shrink-0 overflow-hidden rounded-lg"><CapaCurso curso={c} comTitulo={false} /></div>
                  <div className="min-w-0">
                    <a href={`/admin/cursos/alunos/${encodeURIComponent(c.id)}`} className="block truncate font-semibold text-marca-900 hover:underline">{c.nome}</a>
                    <p className="truncate text-xs text-slate-500">{c.categoria} · {c.cargaHoraria}h · código {c.id}</p>
                  </div>
                </div>

                <Dica texto={c.gratuito ? "Não é usado enquanto o curso for gratuito." : `Vazio = preço da Escola Avançada (${formatarPreco(c.precoEscolaCentavos)}).`}>
                  <input
                    name="preco"
                    inputMode="decimal"
                    aria-label={`Preço de ${c.nome}`}
                    defaultValue={reais(ajuste?.precoCentavos)}
                    placeholder={reais(c.precoEscolaCentavos)}
                    className={`w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-marca-500 focus:ring-4 focus:ring-marca-100 ${c.gratuito ? "bg-slate-50 text-slate-400" : ""}`}
                  />
                </Dica>

                <fieldset className="flex flex-wrap gap-2">
                  <legend className="sr-only">Vitrine</legend>
                  <Opcao nome="visivel" marcado={c.visivel} rotulo="No site" cor="peer-checked:bg-marca-900 peer-checked:text-white peer-checked:border-marca-900" />
                  <Opcao nome="destaque" marcado={c.destaque} rotulo="Destaque" cor="peer-checked:bg-laranja-500 peer-checked:text-marca-900 peer-checked:border-laranja-500" />
                  <Opcao nome="gratuito" marcado={c.gratuito} rotulo="Gratuito" cor="peer-checked:bg-emerald-600 peer-checked:text-white peer-checked:border-emerald-600" />
                </fieldset>

                <span className={`w-fit rounded-full px-2.5 py-1 text-xs font-semibold ${c.gratuito ? "bg-amber-100 text-amber-800" : "bg-green-100 text-green-800"}`}>
                  {c.gratuito ? "Pago ao concluir" : "Grátis ao concluir"}
                </span>

                <button className="rounded-full bg-marca-900 px-4 py-2 text-sm font-bold text-white hover:bg-marca-800">Salvar</button>
              </div>
              {desteCurso && sp.salvo && <p className="px-5 pb-3 text-sm font-medium text-green-800">Salvo. O site já foi atualizado.</p>}
              {desteCurso && sp.erro && sp.erro !== "massa" && <p className="px-5 pb-3 text-sm font-medium text-red-700">{erros[sp.erro] ?? "Não foi possível salvar."}</p>}
            </form>
          );
        })}
        </Itens></div></Recolhivel>
        )}
      </div>
    </>
  );
}

/** Botão liga/desliga (é uma caixinha por baixo, então o formulário continua igual). */
function Opcao({ nome, marcado, rotulo, cor }: { nome: string; marcado: boolean; rotulo: string; cor: string }) {
  return (
    <label className="cursor-pointer">
      <input type="checkbox" name={nome} defaultChecked={marcado} className="peer sr-only" />
      <span className={`inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-500 transition-colors peer-focus-visible:ring-4 peer-focus-visible:ring-marca-100 ${cor}`}>{rotulo}</span>
    </label>
  );
}
