import type { Metadata } from "next";
import Link from "next/link";
import { TextoSecoes } from "@/components/checkout/CaixaTermos";
import { SECOES_TERMOS, versaoPorExtenso } from "@/lib/termos";

export const metadata: Metadata = { title: "Termos de uso" };

/** Termos de uso. O texto fica em src/lib/termos.ts (o mesmo da janela dos termos na inscrição). */
export default function Termos() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-14 sm:px-6">
      <h1 className="text-3xl font-extrabold text-marca-900 sm:text-4xl">Termos de uso</h1>
      <p className="mt-2 text-sm text-slate-500">
        Versão de {versaoPorExtenso()}. Veja também a{" "}
        <Link prefetch={false} href="/privacidade" className="font-semibold text-marca-700 underline">Política de privacidade</Link>.
      </p>
      <div className="mt-8">
        <TextoSecoes secoes={SECOES_TERMOS} grande />
      </div>
    </div>
  );
}
