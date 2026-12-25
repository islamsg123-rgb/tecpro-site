import type { Metadata } from "next";
import Link from "next/link";
import { TextoSecoes } from "@/components/checkout/CaixaTermos";
import { SECOES_PRIVACIDADE, versaoPorExtenso } from "@/lib/termos";

export const metadata: Metadata = { title: "Política de privacidade" };

/** Política de privacidade (LGPD). O texto fica em src/lib/termos.ts. */
export default function Privacidade() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-14 sm:px-6">
      <h1 className="text-3xl font-extrabold text-marca-900 sm:text-4xl">Política de privacidade</h1>
      <p className="mt-2 text-sm text-slate-500">
        Versão de {versaoPorExtenso()}. Veja também os{" "}
        <Link prefetch={false} href="/termos" className="font-semibold text-marca-700 underline">Termos de uso</Link>.
      </p>
      <div className="mt-8">
        <TextoSecoes secoes={SECOES_PRIVACIDADE} grande />
      </div>
    </div>
  );
}
