import Link from "next/link";
import { TIPOS_AJUDA } from "@/lib/suporte";

/** Novas | Resolvidas e o filtro por assunto (Suporte aos alunos e Problemas relatados). */
export function FiltrosMensagens({ caminho, status, tipo, tipos }: { caminho: string; status: string; tipo: string; tipos: string[] }) {
  return (
    <div className="mt-6 flex flex-wrap items-center gap-2">
      {[["novas", "Novas"], ["resolvidas", "Resolvidas"]].map(([s, r]) => (
        <Link key={s} href={`${caminho}?status=${s}${tipo ? `&tipo=${tipo}` : ""}`} className={`rounded-full px-4 py-2 text-sm font-semibold ${status === s ? "bg-marca-900 text-white" : "border border-slate-200 bg-white text-slate-600 hover:border-marca-900"}`}>{r}</Link>
      ))}
      <span className="mx-1 hidden h-6 w-px bg-slate-200 sm:block" />
      <form className="flex items-center gap-2">
        <input type="hidden" name="status" value={status} />
        <select name="tipo" defaultValue={tipo} aria-label="Assunto" className="rounded-full border border-slate-200 bg-white px-3 py-2 text-sm">
          <option value="">Todos os assuntos</option>
          {Object.entries(TIPOS_AJUDA).filter(([id]) => tipos.includes(id)).map(([id, r]) => <option key={id} value={id}>{r}</option>)}
        </select>
        <button className="rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-600 hover:border-marca-900">Filtrar</button>
      </form>
    </div>
  );
}
