"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { LUGARES, limparCampanha, montarLink } from "@/lib/lugares-divulgacao";
import { salvarLink } from "@/app/admin/financeiro/origem/acoes";

/**
 * Gerador de links para divulgar: cada link leva a marca de onde foi postado.
 * "Salvar na minha lista" guarda o link no painel, que passa a mostrar quantas pessoas
 * visitaram, se cadastraram e compraram por ele.
 */
export function GeradorLinks({ site, paginas }: { site: string; paginas: { rotulo: string; caminho: string }[] }) {
  const router = useRouter();
  const [lugar, setLugar] = useState(LUGARES[0].id);
  const [pagina, setPagina] = useState(paginas[0]?.caminho ?? "/");
  const [nome, setNome] = useState("");
  const [copiado, setCopiado] = useState(false);
  const [salvo, setSalvo] = useState<string | null>(null);
  const [erro, setErro] = useState("");
  const [salvando, iniciar] = useTransition();
  const l = LUGARES.find((x) => x.id === lugar)!;
  const link = salvo ?? montarLink(site, pagina, l.fonte, l.anuncio, limparCampanha(nome));

  const mudou = () => {
    setSalvo(null);
    setErro("");
  };

  async function copiar() {
    try {
      await navigator.clipboard.writeText(link);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2500);
    } catch {
      /* navegador sem permissão: a pessoa copia na mão */
    }
  }

  function salvar() {
    setErro("");
    iniciar(async () => {
      const r = await salvarLink({ nome, lugarId: lugar, caminho: pagina, paginaNome: paginas.find((p) => p.caminho === pagina)?.rotulo ?? pagina });
      if (r.erro || !r.link) {
        setErro(r.erro ?? "Não consegui salvar.");
        return;
      }
      setSalvo(montarLink(site, r.link.caminho, r.link.canal, r.link.anuncio, r.link.campanha));
      router.refresh();
    });
  }

  const campo = "w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm";
  return (
    <div className="space-y-3 text-sm">
      <div className="grid gap-3 md:grid-cols-3">
        <label className="block">
          <span className="mb-1 block font-semibold text-marca-900">Onde vai postar</span>
          <select value={lugar} onChange={(e) => { setLugar(e.target.value); mudou(); }} className={campo}>
            {LUGARES.map((x) => <option key={x.id} value={x.id}>{x.rotulo}</option>)}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block font-semibold text-marca-900">Para qual página</span>
          <select value={pagina} onChange={(e) => { setPagina(e.target.value); mudou(); }} className={campo}>
            {paginas.map((p) => <option key={p.caminho} value={p.caminho}>{p.rotulo}</option>)}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block font-semibold text-marca-900">Nome do link</span>
          <input value={nome} onChange={(e) => { setNome(e.target.value); mudou(); }} placeholder="ex.: Bio do Instagram" maxLength={60} className={campo} />
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200">
        <code className="min-w-0 flex-1 basis-full break-all text-xs text-marca-900 sm:basis-0">{link}</code>
        <button type="button" onClick={copiar} className="rounded-full bg-emerald-600 px-4 py-2 font-semibold text-white hover:bg-emerald-700">
          {copiado ? "Copiado!" : "Copiar link"}
        </button>
        {!salvo && (
          <button type="button" onClick={salvar} disabled={salvando} className="rounded-full border border-emerald-600 bg-white px-4 py-2 font-semibold text-emerald-700 hover:bg-emerald-50 disabled:opacity-60">
            {salvando ? "Salvando..." : "Salvar na minha lista"}
          </button>
        )}
      </div>
      {salvo && <p className="font-semibold text-emerald-700">Salvo! Ele já aparece em "Seus links de divulgação". Copie e poste este link.</p>}
      {erro && <p className="font-semibold text-red-600">{erro}</p>}
      <p className="text-xs text-slate-500">
        Dê um nome diferente para cada lugar onde postar (ex.: &quot;Bio do Instagram&quot;, &quot;Grupo do bairro&quot;). Salvando, você vê quantas pessoas
        entraram, se cadastraram e compraram por esse link.
      </p>
    </div>
  );
}
