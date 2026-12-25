import Link from "next/link";
import type { Curso } from "@/lib/types";
import { IconeCategoria, IconeRelogio, IconeSeta } from "./Icones";

/** Lista compacta dos cursos grátis mais procurados: cabe tudo numa tela do celular. */
export function MaisProcurados({ cursos }: { cursos: Curso[] }) {
  if (!cursos.length) return null;
  return (
    <section aria-labelledby="mais-procurados" className="mt-6 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
      <h2 id="mais-procurados" className="text-lg font-extrabold text-marca-900">🔥 Mais procurados</h2>
      <p className="mt-0.5 text-sm text-slate-500">Toque no curso para se matricular grátis.</p>
      <ol className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-[repeat(2,minmax(0,1fr))]">
        {cursos.map((c, i) => (
          <li key={c.id} className="min-w-0">
            <Link
              prefetch={false}
              href={`/cursos/${c.slug}`}
              className="flex items-center gap-3 rounded-2xl border border-slate-100 bg-marca-50/60 px-3 py-2.5 transition hover:border-laranja-500/50 hover:bg-white"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-marca-900 text-laranja-500">
                <IconeCategoria categoria={c.area || c.categoria} className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-bold text-marca-900">
                  <span className="sr-only">{i + 1}º: </span>{c.nome}
                </span>
                <span className="flex items-center gap-1 text-xs text-slate-500">
                  <IconeRelogio className="h-3.5 w-3.5" /> {c.cargaHoraria}h · <strong className="font-semibold text-green-700">Grátis</strong>
                </span>
              </span>
              <IconeSeta className="h-5 w-5 shrink-0 text-marca-900" />
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
