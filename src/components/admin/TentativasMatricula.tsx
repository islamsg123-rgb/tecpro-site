import { eventosMatricula } from "@/lib/dados";
import { Dica } from "@/components/admin/Dica";
import { Itens, Recolhivel } from "@/components/ListaRecolhida";

function dataHora(iso: string) {
  return new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "medium" });
}

/** Registro técnico do que aconteceu depois de cada pagamento (saiu de Alunos; fica em Sistema > Conexão). */
export async function TentativasMatricula() {
  const eventos = await eventosMatricula().catch(() => []);
  return (
    <section className="mt-8">
      <h2 id="eventos" className="text-lg font-bold text-marca-900">Últimas tentativas de matrícula</h2>
      <p className="mt-1 text-sm text-slate-500">
        O que aconteceu depois de cada pagamento: o aviso do Mercado Pago (ou do Asaas) e cada resposta da Escola Avançada. Mais recentes primeiro.
      </p>
      {!eventos.length ? (
        <p className="mt-4 rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">
          Nada registrado ainda. Se você fez uma compra e nada aparece aqui, o aviso de pagamento não chegou ao site
          (abra a tela do pedido: ela também libera o acesso quando vê o pagamento aprovado).
        </p>
      ) : (
        <Recolhivel total={eventos.length} className="mt-4"><ul className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white text-sm"><Itens>
          {eventos.map((e, i) => (
            <li key={i} className="flex gap-3 px-5 py-3">
              <Dica texto={e.ok ? "Esta etapa deu certo." : "Esta etapa deu erro. Veja o detalhe ao lado."} className="self-start rounded-full">
                <span className={e.ok ? "text-emerald-600" : "text-red-600"} aria-label={e.ok ? "ok" : "erro"}>
                  {e.ok ? "✓" : "✕"}
                </span>
              </Dica>
              <div className="min-w-0">
                <p className="font-semibold text-marca-900">
                  {e.etapa} <span className="font-normal text-slate-400">· {dataHora(e.quando)}</span>
                </p>
                <p className="break-words font-mono text-xs text-slate-600">{e.detalhe}</p>
              </div>
            </li>
          ))}
        </Itens></ul></Recolhivel>
      )}
    </section>
  );
}
