"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { lancarRetiradaAcao } from "./acoes";

type Tipo = "socio" | "anuncio" | "despesa" | "reserva";

const OPCOES: { id: Tipo; nome: string; ajuda: string; cor: string }[] = [
  { id: "socio", nome: "Retirada de sócio", ajuda: "Dinheiro para um sócio", cor: "peer-checked:border-marca-700 peer-checked:bg-marca-50" },
  { id: "anuncio", nome: "Anúncios", ajuda: "Instagram, Google, TikTok...", cor: "peer-checked:border-laranja-500 peer-checked:bg-amber-50" },
  { id: "despesa", nome: "Despesa da escola", ajuda: "Site, e-mails, contador...", cor: "peer-checked:border-red-500 peer-checked:bg-red-50" },
  { id: "reserva", nome: "Reserva da escola", ajuda: "Guardado para a escola", cor: "peer-checked:border-emerald-500 peer-checked:bg-emerald-50" },
];

/** Diminui fotos grandes (print do celular) antes de enviar: até 1600 px, JPEG. PDF vai como está. */
async function diminuir(arquivo: File): Promise<File> {
  if (!arquivo.type.startsWith("image/") || arquivo.size < 600 * 1024) return arquivo;
  try {
    const img = await createImageBitmap(arquivo);
    const escala = Math.min(1, 1600 / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * escala);
    c.height = Math.round(img.height * escala);
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/jpeg", 0.82));
    return blob ? new File([blob], arquivo.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" }) : arquivo;
  } catch {
    return arquivo;
  }
}

function Botao() {
  const { pending } = useFormStatus();
  return (
    <button disabled={pending} className="rounded-full bg-emerald-600 px-6 py-3 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60">
      {pending ? "Salvando..." : "Lançar retirada"}
    </button>
  );
}

export function FormularioRetirada({ hoje, socios, sugestoes, voltar }: {
  hoje: string;
  socios: string[];
  sugestoes: Record<"anuncio" | "despesa" | "reserva", string[]>;
  voltar: string;
}) {
  const [tipo, setTipo] = useState<Tipo>("socio");
  const [arquivo, setArquivo] = useState<string>("");
  const campo = "w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-marca-900";
  const rotulo = "flex flex-col gap-1 text-xs font-semibold text-slate-600";

  return (
    <form action={lancarRetiradaAcao} className="space-y-5">
      <input type="hidden" name="voltar" value={voltar} />
      <fieldset>
        <legend className="mb-2 text-xs font-semibold text-slate-600">Para que foi o dinheiro?</legend>
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
          {OPCOES.map((o) => (
            <label key={o.id} className="cursor-pointer">
              <input type="radio" name="tipo" value={o.id} checked={tipo === o.id} onChange={() => setTipo(o.id)} className="peer sr-only" />
              <span className={`block h-full rounded-xl border-2 border-slate-200 p-3 transition-colors hover:border-slate-400 ${o.cor}`}>
                <span className="block text-sm font-bold text-marca-900">{o.nome}</span>
                <span className="block text-xs text-slate-500">{o.ajuda}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-3">
        {tipo === "socio" ? (
          <label className={rotulo}>
            Qual sócio
            <select name="socio" required className={campo} defaultValue="">
              <option value="" disabled>Escolha</option>
              {socios.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </label>
        ) : (
          <label className={rotulo}>
            {tipo === "anuncio" ? "Onde foi o anúncio" : tipo === "despesa" ? "O que foi pago" : "Para onde foi"}
            <input key={tipo} name="destino" list={`sug-${tipo}`} required maxLength={80} placeholder="Escolha ou escreva" className={campo} />
            <datalist id={`sug-${tipo}`}>
              {sugestoes[tipo].map((s) => <option key={s} value={s} />)}
            </datalist>
          </label>
        )}
        <label className={rotulo}>
          Valor (R$)
          <input name="valor" required inputMode="decimal" placeholder="0,00" pattern="[0-9.,\s]*[0-9][0-9.,\s]*" className={campo} />
        </label>
        <label className={rotulo}>
          Dia em que saiu
          <input type="date" name="dia" required max={hoje} defaultValue={hoje} className={campo} />
        </label>
      </div>

      <label className={rotulo}>
        Observação (opcional)
        <input name="obs" maxLength={300} placeholder="Ex.: campanha dos cursos grátis, Pix para conta pessoal..." className={campo} />
      </label>

      <div className={rotulo}>
        Comprovante (opcional)
        <label className="flex cursor-pointer flex-wrap items-center gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-3 text-sm font-normal text-slate-600 hover:border-marca-700">
          <span className="rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-marca-900 shadow-sm ring-1 ring-slate-200">Escolher arquivo</span>
          <span className="min-w-0 truncate">{arquivo || "Print do Pix, foto ou PDF (até 4 MB)"}</span>
          <input
            type="file"
            name="comprovante"
            accept="image/jpeg,image/png,image/webp,application/pdf"
            className="sr-only"
            onChange={async (e) => {
              const input = e.currentTarget;
              const f = input.files?.[0];
              if (!f) return setArquivo("");
              const menor = await diminuir(f);
              if (menor !== f) {
                const dt = new DataTransfer();
                dt.items.add(menor);
                input.files = dt.files;
              }
              setArquivo(f.name);
            }}
          />
        </label>
      </div>

      <Botao />
    </form>
  );
}
