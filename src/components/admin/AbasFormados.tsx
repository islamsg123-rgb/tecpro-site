import Link from "next/link";

/** Duas abas dentro de Alunos > Formados e certificados: quem concluiu | certificados já emitidos. */
export function AbasFormados({ atual }: { atual: "formados" | "certificados" }) {
  const aba = (id: typeof atual, href: string, rotulo: string) => (
    <Link
      href={href}
      aria-current={atual === id ? "page" : undefined}
      className={`rounded-full px-4 py-2 text-sm font-semibold ${atual === id ? "bg-marca-900 text-white" : "border border-slate-200 bg-white text-slate-600 hover:border-marca-900 hover:text-marca-900"}`}
    >
      {rotulo}
    </Link>
  );
  return (
    <nav aria-label="Formados e certificados" className="mb-5 flex flex-wrap gap-2">
      {aba("formados", "/admin/alunos/formados", "Formados (concluíram)")}
      {aba("certificados", "/admin/certificados", "Certificados emitidos")}
    </nav>
  );
}
