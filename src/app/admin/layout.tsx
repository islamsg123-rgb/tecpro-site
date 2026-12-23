import type { Metadata } from "next";
import Link from "next/link";
import { acessoPainel, exigirAdmin } from "@/lib/admin";
import { bancoEmDemonstracao } from "@/lib/dados";
import { pagamentoEmSimulacao } from "@/lib/pagamentos";
import { usandoDadosDeExemplo } from "@/lib/escola-avancada/client";
import { MenuLateral, type Contadores } from "@/components/admin/MenuLateral";
import { contarNovas } from "@/lib/dados/mensagens";
import { BarraPainel } from "@/components/admin/BarraPainel";
import { OnlinePlaquinha } from "@/components/admin/OnlinePlaquinha";
import { AvisoSalvando } from "@/components/admin/AvisoSalvando";
import { MetaDoMes } from "@/components/admin/MetaDoMes";
import { sair } from "../entrar/acoes";

export const metadata: Metadata = { title: { default: "Painel", template: "%s | Painel Tecpro" }, robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function LayoutAdmin({ children }: { children: React.ReactNode }) {
  await exigirAdmin();
  const acesso = (await acessoPainel())!;
  const secoes = ["painel", ...acesso.permissoes, ...(acesso.dono ? ["sistema"] : [])] as Parameters<typeof MenuLateral>[0]["secoes"];
  // Mensagens novas do suporte e do "Relatar problema" (números vermelhos no menu).
  const contadores: Contadores = {};
  if (acesso.permissoes.includes("mensagens")) {
    const novas = await contarNovas().catch(() => ({ suporte: 0, problema: 0 }));
    contadores["/admin/mensagens"] = novas.suporte;
    contadores["/admin/mensagens/problemas"] = novas.problema;
  }
  const avisos = [
    usandoDadosDeExemplo && "cursos de exemplo (falta a chave da Escola Avançada)",
    pagamentoEmSimulacao && "pagamentos simulados (falta a chave do Mercado Pago ou do Asaas)",
    bancoEmDemonstracao && "banco de demonstração (falta o Supabase): as alterações somem quando o servidor reinicia",
  ].filter(Boolean);

  const botaoClaro = "rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-marca-900 hover:border-marca-900";
  const verFinanceiro = acesso.permissoes.includes("financeiro");

  return (
    <>
    <OnlinePlaquinha />
    <AvisoSalvando />
    <div className="min-h-screen bg-[#f3f5f8] md:flex">
      <MenuLateral
        secoes={secoes}
        contadores={contadores}
        email={acesso.nome ? `${acesso.nome} · ${acesso.email}` : acesso.email}
        rodape={verFinanceiro ? <MetaDoMes /> : undefined}
        sair={
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/minha-conta/senha" className={botaoClaro}>Minha senha</Link>
            <form action={sair}>
              <button className={botaoClaro}>Sair</button>
            </form>
          </div>
        }
      />
      <div className="min-w-0 flex-1">
        <BarraPainel secoes={secoes} contadores={contadores} />
        {avisos.length > 0 && (
          <div className="mx-auto max-w-7xl px-4 pt-6 sm:px-6 lg:px-8">
            <p className="rounded-2xl border border-laranja-500/40 bg-laranja-300/20 p-4 text-sm text-marca-900">
              <strong>Modo de teste:</strong> {avisos.join("; ")}.
            </p>
          </div>
        )}
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </div>
      </div>
    </div>
    </>
  );
}
