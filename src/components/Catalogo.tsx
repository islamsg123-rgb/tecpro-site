"use client";

import { useMemo, useRef, useState } from "react";
import type { Curso } from "@/lib/types";
import { CartaoCurso } from "./CartaoCurso";
import { MaisProcurados } from "./MaisProcurados";
import { IconeBusca, IconeCategoria } from "./Icones";
import { AREAS } from "@/lib/areas";
import { ChaveDeslizante } from "./animacoes/ChaveDeslizante";

function normalizar(t: string) {
  return t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

export function Catalogo({
  cursos,
  buscaInicial = "",
  categoriaInicial = "Todas",
  tipoInicial = "todos",
  maisProcurados = [],
}: {
  cursos: Curso[];
  buscaInicial?: string;
  categoriaInicial?: string;
  tipoInicial?: string;
  /** Cursos grátis mais procurados: aparecem em lista compacta na aba "Gratuitos", antes da lista completa. */
  maisProcurados?: Curso[];
}) {
  const [tipo, setTipo] = useState(["gratuitos", "pagos"].includes(tipoInicial) ? tipoInicial : "todos");
  const [busca, setBusca] = useState(buscaInicial);
  const [categoria, setCategoria] = useState(categoriaInicial);
  const [ordem, setOrdem] = useState("relevancia");
  const inicioLista = useRef<HTMLParagraphElement>(null);

  // Ao trocar de área lá embaixo da lista, volta para o começo dos cursos (a barra continua presa no topo).
  function trocarCategoria(cat: string) {
    setCategoria(cat);
    const el = inicioLista.current;
    if (el && el.getBoundingClientRect().top < 140) el.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  const categorias = useMemo(
    // Áreas da loja na ordem de lib/areas.ts (só as que têm curso).
    () => ["Todas", ...AREAS.filter((a) => cursos.some((c) => c.area === a))],
    [cursos],
  );

  const termo = normalizar(busca.trim());
  const filtrados = cursos
    .filter((c) => tipo === "todos" || (tipo === "gratuitos" ? c.gratuito : !c.gratuito))
    .filter((c) => (categoria === "Todas" || c.area === categoria || c.categoria === categoria) && (!termo || normalizar(`${c.nome} ${c.resumo}`).includes(termo)))
    .sort((a, b) =>
      ordem === "menor" ? a.precoCentavos - b.precoCentavos : ordem === "maior" ? b.precoCentavos - a.precoCentavos : ordem === "nome" ? a.nome.localeCompare(b.nome) : 0,
    );

  return (
    <div>
      <div className="flex flex-col gap-4 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm lg:flex-row lg:items-center">
        <label className="flex flex-1 items-center gap-3 rounded-full bg-marca-50 px-5 py-3">
          <IconeBusca className="h-5 w-5 text-slate-400" />
          <input
            type="search"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar curso…"
            aria-label="Buscar curso"
            className="w-full bg-transparent text-sm outline-none placeholder:text-slate-400"
          />
        </label>
        <select
          value={ordem}
          onChange={(e) => setOrdem(e.target.value)}
          aria-label="Ordenar cursos"
          className="rounded-full border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-700"
        >
          <option value="relevancia">Mais relevantes</option>
          <option value="menor">Menor preço</option>
          <option value="maior">Maior preço</option>
          <option value="nome">Nome (A–Z)</option>
        </select>
      </div>

      <ChaveDeslizante className="mt-5 inline-flex rounded-full bg-white p-1 ring-1 ring-slate-200" corAtiva="bg-laranja-500" role="group" aria-label="Tipo de curso">
        {[
          ["todos", "Todos"],
          ["gratuitos", "Gratuitos"],
          ["pagos", "Pagos"],
        ].map(([v, rotulo]) => (
          <button
            key={v}
            type="button"
            aria-pressed={tipo === v}
            data-ativo={tipo === v ? "1" : undefined}
            onClick={() => setTipo(v)}
            className={`rounded-full px-5 py-2 text-sm font-bold transition ${
              tipo === v ? "text-marca-900" : "text-slate-600 hover:text-marca-900"
            }`}
          >
            {rotulo}
          </button>
        ))}
      </ChaveDeslizante>

      {tipo === "gratuitos" && categoria === "Todas" && !termo && <MaisProcurados cursos={maisProcurados} />}

      {/* No celular as áreas ficam numa linha só, de passar com o dedo.
          A barra fica presa logo abaixo do cabeçalho enquanto a pessoa rola os cursos (pedido do dono). */}
      <div className="sticky top-[72px] z-20 -mx-4 mt-4 bg-[#f6f8fc]/95 px-4 py-2 backdrop-blur sm:-mx-6 sm:px-6">
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
        {categorias.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => trocarCategoria(cat)}
            className={`flex shrink-0 items-center gap-2 rounded-full px-4 py-2.5 text-sm font-semibold transition ${
              categoria === cat ? "bg-marca-900 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200 hover:ring-marca-900"
            }`}
          >
            {cat !== "Todas" && <IconeCategoria categoria={cat} className="h-4 w-4" />}
            {cat}
          </button>
        ))}
      </div>
      </div>

      <p ref={inicioLista} className="mt-6 scroll-mt-[140px] text-sm text-slate-500">
        {filtrados.length} {filtrados.length === 1 ? "curso encontrado" : "cursos encontrados"}
      </p>

      {filtrados.length ? (
        <div className="mt-4 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {filtrados.map((c) => (
            <CartaoCurso key={c.id} curso={c} />
          ))}
        </div>
      ) : (
        <div className="mt-6 rounded-3xl border border-dashed border-slate-300 p-12 text-center text-slate-500">
          Nenhum curso encontrado. Tente outra palavra ou escolha “Todas”.
        </div>
      )}
    </div>
  );
}
