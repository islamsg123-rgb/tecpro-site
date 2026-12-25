import { getCursosPublicos } from "@/lib/cursos";
import { Catalogo } from "@/components/Catalogo";
import { idsCursosMaisProcurados } from "@/lib/dados/mais-procurados";
import type { Curso } from "@/lib/types";

/** Os cartões não usam a descrição completa: ela fica fora para a página não viajar com texto que ninguém vê. */
const semDescricao = (c: Curso): Curso => ({ ...c, descricao: "" });

/** Tela do catálogo, usada por /cursos (com busca ou área) e por /catalogo/[tipo] (guardada pronta). */
export async function PaginaCatalogo({ tipo = "todos", busca = "", categoria = "Todas", exigirCursos = false }: {
  tipo?: string;
  busca?: string;
  categoria?: string;
  /** Página guardada: sem nenhum curso (Escola Avançada fora do ar) dá erro, para a Vercel manter a última página boa. */
  exigirCursos?: boolean;
}) {
  const [cursos, idsProcurados] = await Promise.all([getCursosPublicos(), idsCursosMaisProcurados()]);
  if (exigirCursos && !cursos.length) throw new Error("[catalogo] lista de cursos vazia");
  const soGratuitos = tipo === "gratuitos";
  // Os 8 cursos grátis com mais matrículas recentes (os dos anúncios entram aqui naturalmente).
  const gratis = new Map(cursos.filter((c) => c.gratuito).map((c) => [c.id, c]));
  const maisProcurados = idsProcurados.map((id) => gratis.get(id)).filter((c) => c !== undefined).slice(0, 8);
  return (
    <>
      <section className="relative overflow-hidden bg-marca-900 text-white">
        <div className="fundo-grade absolute inset-0" />
        <div className="absolute -right-20 -top-32 h-96 w-96 rounded-full bg-laranja-500/20 blur-[100px]" />
        <div className="relative mx-auto max-w-7xl px-4 pb-24 pt-14 sm:px-6">
          <p className="text-sm font-bold uppercase tracking-widest text-laranja-500">Catálogo</p>
          <h1 className="mt-2 text-4xl font-extrabold sm:text-5xl">{soGratuitos ? "Todos os cursos gratuitos" : "Todos os cursos"}</h1>
          <p className="mt-3 max-w-xl text-lg text-slate-300">
            {soGratuitos ? "Escolha um curso, matricule-se grátis e estude pelo celular, no seu ritmo." : "Escolha o curso ideal para você e comece hoje mesmo."}
          </p>
        </div>
      </section>
      <section className="relative mx-auto -mt-14 max-w-7xl px-4 pb-24 sm:px-6">
        <Catalogo cursos={cursos.map(semDescricao)} buscaInicial={busca} categoriaInicial={categoria} tipoInicial={tipo} maisProcurados={maisProcurados.map(semDescricao)} />
      </section>
    </>
  );
}
