import "server-only";
import { unstable_cache } from "next/cache";
import { listarCadastrosGratis } from "./links-divulgacao";

/** Janela usada para medir os cursos grátis mais procurados. */
const DIAS = 14;

/**
 * Ids dos cursos grátis com mais matrículas nos últimos 14 dias, do mais procurado para o menos.
 * Como os anúncios trazem a maior parte das matrículas, os cursos citados nos vídeos aparecem aqui
 * naturalmente. O resultado fica guardado por 1 hora para a página de cursos não ler o banco a cada visita.
 */
export const idsCursosMaisProcurados = unstable_cache(
  async (): Promise<string[]> => {
    try {
      const desde = new Date(Date.now() - DIAS * 24 * 60 * 60 * 1000).toISOString();
      const contagem = new Map<string, number>();
      for (const c of await listarCadastrosGratis(desde)) contagem.set(c.cursoId, (contagem.get(c.cursoId) ?? 0) + 1);
      return [...contagem.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id);
    } catch (e) {
      console.warn("[mais-procurados]", e instanceof Error ? e.message : e);
      return [];
    }
  },
  ["cursos-gratis-mais-procurados"],
  { revalidate: 3600 },
);
