import Link from "next/link";
import { IconeSeta } from "./Icones";

/** Topo azul das páginas de explicação (Como funciona, Certificado, Dúvidas, Carteirinha). */
export function TopoInfo({ rotulo, titulo, texto, selo }: { rotulo: string; titulo: React.ReactNode; texto: string; selo?: string }) {
  return (
    <section className="relative overflow-hidden bg-marca-900 text-white">
      <div className="fundo-grade absolute inset-0 [mask-image:radial-gradient(ellipse_at_center,black_40%,transparent_75%)]" />
      <div className="absolute -right-20 -top-20 h-[22rem] w-[22rem] rounded-full bg-laranja-500/20 blur-[110px]" />
      <div className="relative mx-auto max-w-4xl px-4 py-14 text-center sm:px-6 sm:py-20">
        <p className="flex items-center justify-center gap-2 text-sm font-bold uppercase tracking-widest text-laranja-500">
          {rotulo}
          {selo && <span className="rounded-full bg-laranja-500 px-2.5 py-0.5 text-[11px] tracking-normal text-marca-900">{selo}</span>}
        </p>
        <h1 className="mt-3 text-3xl font-extrabold leading-tight sm:text-5xl">{titulo}</h1>
        <p className="mx-auto mt-5 max-w-2xl text-lg leading-relaxed text-slate-300">{texto}</p>
      </div>
    </section>
  );
}

/** Faixa final com um botão (laranja) e um link secundário. */
export function ChamadaFinal({ titulo, botao, href, outro }: { titulo: string; botao: string; href: string; outro?: { texto: string; href: string } }) {
  return (
    <section className="mx-auto max-w-4xl px-4 pb-20 sm:px-6">
      <div className="rounded-[2rem] bg-marca-50 px-6 py-10 text-center">
        <h2 className="text-2xl font-extrabold text-marca-900">{titulo}</h2>
        <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Link prefetch={false} href={href} className="inline-flex items-center gap-2 rounded-full bg-laranja-500 px-7 py-3.5 font-bold text-marca-900 transition hover:bg-laranja-400">
            {botao} <IconeSeta className="h-5 w-5" />
          </Link>
          {outro && (
            <Link prefetch={false} href={outro.href} className="rounded-full px-5 py-3 font-semibold text-marca-700 hover:bg-white">
              {outro.texto}
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}
