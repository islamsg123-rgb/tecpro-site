import "server-only";
import { after } from "next/server";
import { bancoEmDemonstracao, db } from "./index";
import { listarCadastrosGratis } from "./links-divulgacao";

/** Janela usada para medir os cursos grátis mais procurados. */
const DIAS = 14;
/** De quanto em quanto tempo a lista é refeita. */
const VALE_MS = 60 * 60 * 1000;
/** Por quanto tempo cada servidor usa a lista sem perguntar de novo ao banco. */
const MEMORIA_MS = 5 * 60 * 1000;
/** Onde o resultado pronto fica guardado (tabela configuracoes_loja). */
const CHAVE = "mais_procurados";

interface Guardado {
  em: string;
  ids: string[];
}

const g = globalThis as unknown as {
  __maisProcurados?: { lidoEm: number; valor: Guardado };
  __maisProcuradosRefazendo?: Promise<Guardado>;
};

async function calcular(): Promise<Guardado> {
  const desde = new Date(Date.now() - DIAS * 24 * 60 * 60 * 1000).toISOString();
  const contagem = new Map<string, number>();
  for (const c of await listarCadastrosGratis(desde)) contagem.set(c.cursoId, (contagem.get(c.cursoId) ?? 0) + 1);
  return { em: new Date().toISOString(), ids: [...contagem.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id) };
}

/** Refaz a conta e guarda no banco. Se já estiver refazendo neste servidor, aproveita a mesma conta. */
function refazer(): Promise<Guardado> {
  return (g.__maisProcuradosRefazendo ??= (async () => {
    try {
      const valor = await calcular();
      g.__maisProcurados = { lidoEm: Date.now(), valor };
      if (!bancoEmDemonstracao) {
        const { error } = await db()
          .from("configuracoes_loja")
          .upsert({ chave: CHAVE, valor, atualizado_em: valor.em }, { onConflict: "chave" });
        if (error) console.warn("[mais-procurados] não guardou:", error.message);
      }
      return valor;
    } finally {
      g.__maisProcuradosRefazendo = undefined;
    }
  })());
}

async function lerGuardado(): Promise<Guardado | null> {
  const m = g.__maisProcurados;
  if (m && Date.now() - m.lidoEm < MEMORIA_MS) return m.valor;
  if (bancoEmDemonstracao) return null;
  const { data, error } = await db().from("configuracoes_loja").select("valor").eq("chave", CHAVE).maybeSingle();
  if (error) throw error;
  const valor = data?.valor as Guardado | undefined;
  if (!valor || !Array.isArray(valor.ids)) return null;
  g.__maisProcurados = { lidoEm: Date.now(), valor };
  return valor;
}

/**
 * Ids dos cursos grátis com mais matrículas nos últimos 14 dias, do mais procurado para o menos.
 * Como os anúncios trazem a maior parte das matrículas, os cursos citados nos vídeos aparecem aqui
 * naturalmente.
 *
 * A conta lê milhares de cadastros e demora vários segundos, então ninguém espera por ela: a página usa
 * a última lista guardada e, se ela tiver mais de 1 hora, a nova é feita depois que a página já foi entregue.
 * Só a primeira vez de todas (nada guardado ainda) espera.
 *
 * Não trocar por unstable_cache: o revalidatePath("/minha-conta") de cada aula concluída, de qualquer aluno,
 * apagava o que estava guardado e fazia o próximo aluno esperar a conta inteira em "Meus cursos".
 */
export async function idsCursosMaisProcurados(): Promise<string[]> {
  try {
    const guardado = await lerGuardado();
    if (!guardado) return (await refazer()).ids;
    if (Date.now() - Date.parse(guardado.em) > VALE_MS && !g.__maisProcuradosRefazendo) {
      after(() => refazer().catch((e) => console.warn("[mais-procurados]", e instanceof Error ? e.message : e)));
    }
    return guardado.ids;
  } catch (e) {
    console.warn("[mais-procurados]", e instanceof Error ? e.message : e);
    return [];
  }
}
