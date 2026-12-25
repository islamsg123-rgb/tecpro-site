import Link from "next/link";
import { emitir, usarCreditoCertificado } from "@/app/minha-conta/acoes";
import type { SituacaoCertificado } from "@/lib/certificados";
import { IconeCadeado, IconeCertificado, IconeCheck } from "../Icones";

export function CartaoCertificado({
  s, slug, faltam, nomeSugerido, erroNome, creditos = 0, whatsappSuporte = "", emailSuporte = "", email = "", cursoNome = "", prazoAte = null,
}: {
  s: SituacaoCertificado;
  slug: string;
  faltam: number;
  nomeSugerido: string;
  erroNome?: boolean;
  /** Certificados que sobraram de pacotes comprados */
  creditos?: number;
  /** WhatsApp da escola (Configurações da loja), para pedir correção do nome */
  whatsappSuporte?: string;
  emailSuporte?: string;
  email?: string;
  cursoNome?: string;
  /** Prazo de 30 dias (data já formatada): até quando o curso fica na conta sem o certificado. */
  prazoAte?: string | null;
}) {
  const zap = whatsappSuporte.replace(/\D/g, "");
  const linkSuporte = zap
    ? `https://wa.me/${zap.length <= 11 ? `55${zap}` : zap}?text=${encodeURIComponent(
        `Olá! Concluí o curso ${cursoNome} e o meu nome está errado no certificado. Meu cadastro: ${nomeSugerido || "(sem nome)"}, ${email}. Nome correto: `,
      )}`
    : "";
  const pago = s.regra.modo === "pago";
  return (
    <aside id="certificado" className="h-fit scroll-mt-24 overflow-hidden rounded-3xl border border-slate-200 bg-white">
      <div className="bg-marca-900 p-6 text-white">
        <IconeCertificado className="h-8 w-8 text-laranja-500" />
        <h2 className="mt-3 text-lg font-bold">Certificado</h2>
        <p className="mt-1 text-sm text-slate-300">
          {/* O valor do certificado pago só aparece depois que o aluno conclui o curso. */}
          {!pago
            ? "Grátis ao concluir o curso"
            : s.estado === "aguardando_pagamento" && s.regra.modo === "pago"
              ? creditos > 0 ? "Use um certificado que você já tem" : "Você estudou até o fim. Agora é hora de comprovar!"
              : s.estado === "disponivel"
                ? "Pagamento confirmado, pronto para emitir"
                : s.estado === "emitido"
                  ? "Certificado emitido"
                  : "Disponível ao concluir o curso"}
        </p>
      </div>
      <div className="p-6">
        {s.estado === "em_andamento" && (
          <p className="flex gap-3 text-sm text-slate-600">
            <IconeCadeado className="h-5 w-5 shrink-0 text-slate-400" />
            Conclua todas as aulas para liberar. {faltam === 1 ? "Falta 1 aula." : `Faltam ${faltam} aulas.`}
          </p>
        )}

        {s.estado === "aguardando_pagamento" && s.regra.modo === "pago" && (
          <>
            <p className="text-sm text-slate-600">
              <strong className="text-marca-900">Parabéns, você concluiu o curso!</strong> Com o certificado você comprova o que aprendeu no currículo,
              no LinkedIn e em entrevistas de emprego.
            </p>
            {creditos > 0 ? (
              <form action={usarCreditoCertificado} className="mt-4">
                <input type="hidden" name="slug" value={slug} />
                <p className="text-sm text-slate-600">
                  Você tem <strong className="text-marca-900">{creditos} {creditos === 1 ? "certificado disponível" : "certificados disponíveis"}</strong>.
                </p>
                <button className="mt-4 w-full rounded-full bg-green-600 py-3.5 font-bold text-white hover:bg-green-700">Usar 1 e liberar</button>
              </form>
            ) : (
              <Link href={`/minha-conta/cursos/${slug}/certificado`} className="mt-5 block rounded-full bg-laranja-500 py-3.5 text-center font-bold text-marca-900 hover:bg-laranja-400">
                Emitir certificado
              </Link>
            )}
            {prazoAte && <AvisoPrazo ate={prazoAte} className="mt-4" />}
          </>
        )}

        {s.estado === "disponivel" && (
<div className="space-y-3">
            <p className="text-sm text-slate-600">Tudo pronto! O certificado sai com o nome do seu cadastro:</p>
            <p className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 font-bold text-marca-900">{nomeSugerido || "Nome não cadastrado"}</p>
            {nomeSugerido.trim().split(/\s+/).length >= 2 && (
              <form action={emitir}>
                <input type="hidden" name="slug" value={slug} />
                <button className="w-full rounded-full bg-laranja-500 py-3.5 font-bold text-marca-900 hover:bg-laranja-400">Está certo, emitir certificado</button>
              </form>
            )}
            {erroNome && <p className="text-xs font-medium text-red-600">Seu cadastro está sem nome completo. Fale com o suporte para corrigir.</p>}
            <p className="text-xs text-slate-500">Depois de emitido, o certificado não pode ser alterado. Se o nome estiver errado, fale com o suporte: confirmamos a sua identidade e corrigimos para você.</p>
            {linkSuporte ? (
              <a href={linkSuporte} target="_blank" rel="noreferrer" className="block rounded-full border border-emerald-600 py-3 text-center font-semibold text-emerald-700 hover:bg-emerald-50">
                Nome errado? Falar no WhatsApp
              </a>
            ) : (
              emailSuporte && <a href={`mailto:${emailSuporte}`} className="block text-center text-sm font-semibold text-marca-700 underline">Nome errado? Escreva para {emailSuporte}</a>
            )}
          </div>
        )}

        {s.estado === "emitido" && s.certificado && (
          <>
            <p className="flex items-center gap-2 text-sm font-semibold text-green-700"><IconeCheck className="h-5 w-5" /> Certificado emitido</p>
            <p className="mt-2 text-sm text-slate-600">{s.certificado.nomeAluno}</p>
            <p className="mt-1 font-mono text-xs text-slate-500">{s.certificado.codigo}</p>
            <a href={`/certificados/${s.certificado.codigo}/pdf`} target="_blank" rel="noopener" className="mt-5 block rounded-full bg-marca-900 py-3.5 text-center font-bold text-white hover:bg-marca-800">
              Baixar certificado (PDF)
            </a>
            <Link prefetch={false} href={`/validar/${s.certificado.codigo}`} className="mt-3 block text-center text-sm font-semibold text-marca-700 hover:underline">
              Ver página de validação
            </Link>
          </>
        )}
      </div>
    </aside>
  );
}

/** Aviso discreto do prazo de 30 dias (regra dos Termos de uso, item 5). */
export function AvisoPrazo({ ate, className = "", claro = false }: { ate: string; className?: string; claro?: boolean }) {
  return (
    <p className={`text-xs leading-relaxed ${claro ? "text-slate-400" : "text-slate-500"} ${className}`}>
      Este curso e o seu progresso ficam disponíveis até {ate}. Emitindo o certificado, o acesso passa a ser para sempre.{" "}
      <Link prefetch={false} href="/termos#prazo" className="underline underline-offset-2">Saiba mais</Link>
    </p>
  );
}
