import Link from "next/link";
import type { MensagemAjuda } from "@/lib/dados/mensagens";
import { TIPOS_AJUDA } from "@/lib/suporte";
import { anotarMensagem, excluirMensagem, marcarResolvida } from "@/app/admin/mensagens/acoes";

const quando = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

/** "Chrome no Android", "Safari no iPhone"... só para dar uma ideia do aparelho. */
function aparelho(ua: string | null): string | null {
  if (!ua) return null;
  const so = /iPhone|iPad/.test(ua) ? "iPhone/iPad" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows" : /Mac OS/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : null;
  const nav = /Edg\//.test(ua) ? "Edge" : /SamsungBrowser/.test(ua) ? "Samsung Internet" : /CriOS|Chrome\//.test(ua) ? "Chrome" : /Firefox|FxiOS/.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : null;
  return [nav, so].filter(Boolean).join(" no ") || null;
}

function linkWhats(tel: string) {
  const d = tel.replace(/\D/g, "");
  return `https://wa.me/${d.length <= 11 ? `55${d}` : d}`;
}

/**
 * Link que abre o Gmail numa nova aba, já com uma mensagem nova para a pessoa
 * (destinatário, assunto e a dúvida citada). `conta` escolhe com qual conta Google abrir
 * (o e-mail de contato da loja), para não abrir na conta pessoal por engano.
 */
function linkGmail(m: MensagemAjuda, conta: string) {
  const primeiro = m.nome?.trim().split(/\s+/)[0];
  const quando = new Date(m.criadoEm).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
  const citacao = m.mensagem.slice(0, 1200).split("\n").map((l) => `> ${l}`).join("\n");
  const corpo = `Olá${primeiro ? `, ${primeiro}` : ""}!\n\n\n\nAtenciosamente,\nEquipe Tecpro Multi Ensino\n\n---\nSua mensagem em ${quando}${m.cursoNome ? ` (curso ${m.cursoNome})` : ""}:\n${citacao}`;
  const q = new URLSearchParams({
    ...(conta ? { authuser: conta } : {}),
    view: "cm",
    fs: "1",
    to: m.email ?? "",
    su: `Re: ${TIPOS_AJUDA[m.tipo]} · Tecpro Multi Ensino`,
    body: corpo,
  });
  return `https://mail.google.com/mail/?${q.toString().replace(/\+/g, "%20")}`;
}

const diaEHora = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).replace(",", "");

/** Etiqueta curta da linha: só uma por mensagem, dizendo por que a pessoa é prioridade. */
export interface EtiquetaMensagem { texto: string; cor: string }

/**
 * Uma mensagem, como numa caixa de e-mail: a linha mostra quem, a etiqueta e o começo do texto;
 * ao tocar, abre a mensagem inteira com os botões. Usada em Suporte aos alunos e em Problemas relatados.
 */
export function CartaoMensagem({ m, conta, motivo, etiqueta }: { m: MensagemAjuda; conta: string; motivo?: string | null; etiqueta?: EtiquetaMensagem | null }) {
  const nova = m.status === "nova";
  const detalhes = [
    motivo,
    m.cursoNome && `Curso: ${m.cursoNome}`,
    m.aulaTitulo && `Aula: ${m.aulaTitulo}`,
    aparelho(m.navegador),
  ].filter(Boolean).join(" · ");
  const claro = "rounded-full border border-slate-200 px-4 py-2 text-sm font-semibold text-marca-900 hover:border-marca-900";
  return (
    <li id={`m${m.id}`}>
      <details className="group">
        <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3.5 hover:bg-slate-50 group-open:bg-slate-50 sm:px-5 [&::-webkit-details-marker]:hidden">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="truncate font-semibold text-marca-900">{m.nome ?? m.email ?? "Sem nome"}</span>
              {etiqueta && <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${etiqueta.cor}`}>{etiqueta.texto}</span>}
              <span className="ml-auto shrink-0 text-xs text-slate-400">{diaEHora(m.criadoEm)}</span>
            </div>
            <p className="mt-0.5 truncate text-sm text-slate-500 group-open:hidden">
              <span className="font-medium text-slate-700">{TIPOS_AJUDA[m.tipo]}:</span> {m.mensagem}
            </p>
          </div>
          <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-open:rotate-180" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden><path d="m6 9 6 6 6-6" /></svg>
        </summary>

        <div className="space-y-3 bg-slate-50 px-4 pb-5 sm:px-5">
          <p className="whitespace-pre-line rounded-xl border border-slate-200 bg-white p-4 text-[15px] text-slate-800">
            <span className="mb-1 block text-xs font-semibold text-slate-500">{TIPOS_AJUDA[m.tipo]}</span>
            {m.mensagem}
          </p>
          {m.anotacao && <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900"><strong>Anotação da equipe:</strong> {m.anotacao}</p>}
          <div className="text-xs text-slate-500">
            {(m.email || m.telefone) && <p className="break-all">{[m.email, m.telefone].filter(Boolean).join(" · ")}</p>}
            {detalhes && <p className="mt-0.5">{detalhes}</p>}
            {!nova && m.resolvidaEm && <p className="mt-0.5">Resolvida em {quando(m.resolvidaEm)}{m.resolvidaPor ? ` por ${m.resolvidaPor}` : ""}.</p>}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {m.email && <a href={linkGmail(m, conta)} target="_blank" rel="noopener noreferrer" title="Abre o Gmail numa nova aba, já com a resposta começada" className="rounded-full bg-marca-900 px-4 py-2 text-sm font-semibold text-white hover:bg-marca-800">Responder pelo Gmail</a>}
            {m.telefone && <a href={linkWhats(m.telefone)} target="_blank" rel="noopener noreferrer" className={claro}>Chamar no WhatsApp</a>}
            <form action={marcarResolvida}>
              <input type="hidden" name="id" value={m.id} />
              {!nova && <input type="hidden" name="reabrir" value="1" />}
              <button className={claro}>{nova ? "✓ Marcar como resolvida" : "Reabrir"}</button>
            </form>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
            {m.logado && m.email && <Link href={`/admin/alunos/ficha?email=${encodeURIComponent(m.email)}`} className="text-marca-700 underline">Ficha do aluno</Link>}
            {m.print && <a href={`/admin/mensagens/imagem/${m.id}`} target="_blank" rel="noopener noreferrer" className="text-marca-700 underline">Ver print</a>}
            {m.pagina && <a href={m.pagina} target="_blank" rel="noopener noreferrer" className="text-marca-700 underline">Página onde estava</a>}
            <form action={excluirMensagem} className="ml-auto">
              <input type="hidden" name="id" value={m.id} />
              <button className="text-xs text-slate-400 hover:text-red-600">Excluir</button>
            </form>
          </div>
          <form action={anotarMensagem} className="flex gap-2 sm:max-w-md">
            <input type="hidden" name="id" value={m.id} />
            <input name="anotacao" defaultValue={m.anotacao ?? ""} aria-label="Anotação da equipe" placeholder="Anotação para a equipe" className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm" />
            <button className="px-2 text-sm font-semibold text-slate-500 hover:text-marca-900">Salvar</button>
          </form>
        </div>
      </details>
    </li>
  );
}

/** A caixa branca onde ficam as linhas. */
export function CaixaDeMensagens({ children }: { children: React.ReactNode }) {
  return <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white">{children}</ul>;
}
