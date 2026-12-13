"use client";

import { type RefObject, useEffect, useRef, useState } from "react";
import { alternarAula, iniciarAula, registrarVideo } from "@/app/minha-conta/acoes";
import type { PerguntaPublica } from "@/lib/provas";
import { IconeCadeado, IconeCheck, IconePlay } from "@/components/Icones";
import { ProvaAula } from "./ProvaAula";

type Tipo = "panda" | "outro" | "nenhum";

interface Props {
  slug: string;
  aulaId: string;
  titulo: string;
  embed: string | null;
  tipo: Tipo;
  feita: boolean;
  videoOk: boolean;
  provaOk: boolean;
  faltamSegundos: number;
  proximaId: string | null;
  perguntas: PerguntaPublica[];
  apostila: string | null;
}

const MINIMO = 0.8;

/**
 * Mede quanto do vídeo do Panda foi assistido (segundos diferentes vistos, sem contar os pulos).
 * Os segundos vistos ficam guardados no aparelho (localStorage): o player do Panda volta de onde
 * o aluno parou, então sem guardar o aluno que saiu no meio nunca chegava aos 80%.
 */
function useVideoPanda(chave: string, ativo: boolean, player: RefObject<HTMLIFrameElement | null>, aoAtingir: (assistido: number, duracao: number) => void) {
  const [pct, setPct] = useState<number | null>(null);
  const [fim, setFim] = useState(false);
  const ref = useRef({ vistos: new Set<number>(), ultimo: null as number | null, max: 0, duracao: 0, enviado: false });
  const cb = useRef(aoAtingir);
  cb.current = aoAtingir;

  useEffect(() => {
    if (!ativo) return;
    const s = ref.current;
    const k = `tecpro:visto:${chave}`;
    try {
      const salvo = JSON.parse(localStorage.getItem(k) ?? "null") as { v?: number[]; d?: number } | null;
      if (salvo?.v) for (const x of salvo.v) if (Number.isInteger(x) && x >= 0) s.vistos.add(x);
      if (salvo?.d && salvo.d > 0) s.duracao = salvo.d;
    } catch { /* sem localStorage: conta só nesta visita */ }
    let ultimoSalvo = s.vistos.size;
    const salvar = (forcar = false) => {
      if (!forcar && s.vistos.size - ultimoSalvo < 5) return;
      ultimoSalvo = s.vistos.size;
      try { localStorage.setItem(k, JSON.stringify({ v: [...s.vistos], d: s.duracao })); } catch { /* cheio ou bloqueado */ }
    };
    function ouvir(ev: MessageEvent) {
      let host = "";
      try { host = new URL(ev.origin).hostname; } catch { return; }
      if (!host.endsWith(".pandavideo.com.br")) return;
      let d: unknown = ev.data;
      if (typeof d === "string") { try { d = JSON.parse(d); } catch { return; } }
      if (!d || typeof d !== "object") return;
      const m = d as Record<string, unknown>;
      const msg = String(m.message ?? "");
      const t = Number(m.currentTime);
      // O Panda não manda a duração no panda_timeupdate; ela vem no panda_allData (playerData.duration).
      const pd = (m.playerData && typeof m.playerData === "object" ? m.playerData : {}) as Record<string, unknown>;
      const du = Number(m.duration ?? m.videoDuration ?? pd.duration ?? 0);
      if (du > 0) s.duracao = du;
      if (msg === "panda_allData") {
        if (!(du > 0)) return;
      } else if (msg === "panda_timeupdate" && Number.isFinite(t)) {
        if (s.ultimo !== null && t > s.ultimo && t - s.ultimo <= 3) {
          for (let x = Math.floor(s.ultimo); x < Math.floor(t); x++) s.vistos.add(x);
        }
        s.ultimo = t;
        s.max = Math.max(s.max, t);
        salvar();
      } else if (msg === "panda_seeking" || msg === "panda_seeked") {
        s.ultimo = Number.isFinite(t) ? t : null;
      } else if (msg === "panda_ended") {
        if (s.ultimo !== null && Number.isFinite(t)) for (let x = Math.floor(s.ultimo); x < Math.floor(t); x++) s.vistos.add(x);
        if (!s.duracao) s.duracao = Math.max(s.max, Number.isFinite(t) ? t : 0);
        salvar(true);
        setFim(true);
      } else if (msg === "panda_pause") {
        salvar(true);
      } else {
        return;
      }
      const assistido = s.vistos.size;
      if (s.duracao > 0) {
        setPct(Math.min(100, Math.round((assistido / s.duracao) * 100)));
        if (!s.enviado && assistido >= MINIMO * s.duracao) {
          s.enviado = true;
          cb.current(assistido, s.duracao);
        }
      }
    }
    window.addEventListener("message", ouvir);
    return () => { salvar(true); window.removeEventListener("message", ouvir); };
  }, [ativo, chave]);

  /** Leva o vídeo até o primeiro trecho que o aluno ainda não viu. */
  function irParaTrechoQueFalta() {
    const s = ref.current;
    let x = 0;
    while (s.vistos.has(x)) x++;
    try {
      player.current?.contentWindow?.postMessage({ type: "currentTime", parameter: x }, "*");
      player.current?.contentWindow?.postMessage({ type: "play" }, "*");
    } catch { /* sem acesso ao player */ }
    setFim(false);
    return x;
  }

  return { pct, fim, irParaTrechoQueFalta, reabrir: () => { ref.current.enviado = false; } };
}

export function AulaInterativa(p: Props) {
  const [videoOk, setVideoOk] = useState(p.videoOk);
  const [provaOk, setProvaOk] = useState(p.provaOk);
  const [faltam, setFaltam] = useState(p.faltamSegundos);
  const [aviso, setAviso] = useState<string | null>(null);
  // O vídeo de parabéns (fim do curso) pede para parar o vídeo da aula, para os dois não tocarem juntos.
  const [parado, setParado] = useState(false);
  const player = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    const parar = () => {
      try {
        player.current?.contentWindow?.postMessage({ type: "pause" }, "*");
      } catch {
        /* sem acesso ao player: basta tirar ele da tela */
      }
      setParado(true);
    };
    window.addEventListener("tecpro:parar-aula", parar);
    return () => window.removeEventListener("tecpro:parar-aula", parar);
  }, []);

  useEffect(() => { iniciarAula(p.slug, p.aulaId).catch(() => {}); }, [p.slug, p.aulaId]);

  const video = useVideoPanda(`${p.slug}:${p.aulaId}`, p.tipo === "panda" && !videoOk && !p.feita, player, (assistido, duracao) => {
    registrarVideo(p.slug, p.aulaId, assistido, duracao)
      .then((ok) => {
        if (ok) setVideoOk(true);
        else { setAviso("Não conseguimos confirmar que você assistiu ao vídeo. Continue assistindo."); video.reabrir(); }
      })
      .catch(() => video.reabrir());
  });

  // Drive / Slides: o player não informa o tempo; exigimos um tempo mínimo na aula.
  useEffect(() => {
    if (p.tipo !== "outro" || videoOk || p.feita) return;
    if (faltam <= 0) { setVideoOk(true); return; }
    const t = setTimeout(() => setFaltam((f) => f - 1), 1000);
    return () => clearTimeout(t);
  }, [p.tipo, videoOk, faltam, p.feita]);

  const pronto = p.feita || (videoOk && provaOk);
  // O vídeo chegou ao fim (ou o aluno já passou do meio) e ainda falta: mostra o atalho para o trecho não visto.
  const trechoQueFalta = p.tipo === "panda" && !p.feita && !videoOk && video.pct !== null && (video.fim || video.pct >= 20)
    ? () => { video.irParaTrechoQueFalta(); player.current?.scrollIntoView({ behavior: "smooth", block: "center" }); }
    : null;
  const pendencias: string[] = [];
  // O aviso completo do vídeo (com a porcentagem) fica logo abaixo do vídeo; aqui embaixo só o lembrete curto.
  if (!p.feita && !videoOk && p.tipo !== "nenhum") pendencias.push("Falta assistir o vídeo (veja acima)");
  if (!p.feita && !provaOk) pendencias.push("Acerte todas as questões da prova");

  return (
    <>
      {p.embed && parado ? (
        <div className="relative mt-4 flex aspect-video items-center justify-center overflow-hidden rounded-3xl bg-marca-950 text-center text-white">
          <div className="fundo-grade absolute inset-0" />
          <div className="relative px-6">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-green-500/20 text-green-400"><IconeCheck className="h-7 w-7" /></span>
            <p className="mt-3 font-semibold">Aula concluída</p>
            <button type="button" onClick={() => setParado(false)} className="mt-4 inline-flex items-center gap-2 rounded-full bg-white/10 px-5 py-2.5 text-sm font-semibold hover:bg-white/20">
              <IconePlay className="h-4 w-4" /> Rever esta aula
            </button>
          </div>
        </div>
      ) : p.embed ? (
        <div className="mt-4 aspect-video overflow-hidden rounded-3xl bg-marca-950">
          <iframe
            ref={player}
            src={p.embed}
            title={p.titulo}
            className="h-full w-full border-0"
            allow="accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
          />
        </div>
      ) : (
        <div className="relative mt-4 flex aspect-video items-center justify-center overflow-hidden rounded-3xl bg-marca-950 text-center text-white">
          <div className="fundo-grade absolute inset-0" />
          <div className="relative px-6">
            <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-white/10 text-laranja-500"><IconePlay className="h-8 w-8" /></span>
            <p className="mt-4 font-semibold">Esta aula não tem vídeo</p>
          </div>
        </div>
      )}

      {!p.feita && p.embed && !parado && p.tipo !== "nenhum" && (
        <AvisoVideo tipo={p.tipo} ok={videoOk} pct={video.pct} faltam={faltam} trechoQueFalta={trechoQueFalta} />
      )}

      {/* Sem prova: o botão fica logo abaixo do vídeo. Com prova: fica depois da prova, onde o aluno termina. */}
      {p.perguntas.length === 0 && children(p, pronto, pendencias, aviso)}
      {p.perguntas.length > 0 && !p.feita && (
        <p className="mt-4 text-sm text-slate-600">Depois do vídeo, faça a prova logo abaixo.</p>
      )}

      {p.perguntas.length > 0 && (
        <ProvaAula
          key={p.aulaId}
          slug={p.slug}
          aulaId={p.aulaId}
          perguntas={p.perguntas}
          jaAprovado={provaOk && !p.feita ? true : p.feita}
          onAprovado={() => setProvaOk(true)}
          faltaVideo={!p.feita && !videoOk}
        />
      )}
      {p.perguntas.length > 0 && children(p, pronto, pendencias, aviso)}
    </>
  );
}

function children(p: Props, pronto: boolean, pendencias: string[], aviso: string | null) {
  return (
    <div className="mt-6 flex flex-wrap items-center gap-3">
      {p.feita ? (
        <span className="inline-flex items-center gap-2 rounded-full border-2 border-green-600 px-6 py-3 font-bold text-green-700">
          <IconeCheck className="h-5 w-5" /> Aula concluída
        </span>
      ) : (
        <form action={alternarAula} className="w-full sm:w-auto">
          <input type="hidden" name="slug" value={p.slug} />
          <input type="hidden" name="aulaId" value={p.aulaId} />
          {p.proximaId && <input type="hidden" name="irPara" value={p.proximaId} />}
          <button
            disabled={!pronto}
            className="flex w-full items-center justify-center gap-2 rounded-full bg-laranja-500 px-6 py-4 text-lg font-bold text-marca-900 shadow-lg shadow-laranja-500/20 transition disabled:shadow-none sm:inline-flex sm:w-auto sm:py-3 sm:text-base hover:bg-laranja-400 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
          >
            {pronto ? <IconeCheck className="h-5 w-5" /> : <IconeCadeado className="h-5 w-5" />}
            {p.proximaId ? "Concluir e ir para a próxima" : "Concluir aula"}
          </button>
        </form>
      )}
      {p.apostila && (
        <a href={p.apostila} target="_blank" rel="noopener noreferrer" className="inline-flex w-full items-center justify-center gap-2 rounded-full border-2 border-marca-900 px-5 py-3 sm:w-auto sm:py-2.5 text-sm font-bold text-marca-900 hover:bg-marca-50">
          Baixar apostila (PDF)
        </a>
      )}
      {!p.feita && pendencias.length > 0 && (
        <ul className="w-full space-y-1 text-sm text-slate-600">
          {pendencias.map((t) => (
            <li key={t} className="flex items-center gap-2"><IconeCadeado className="h-4 w-4 text-laranja-600" /> {t}</li>
          ))}
        </ul>
      )}
      {aviso && <p className="w-full text-sm text-amber-700">{aviso}</p>}
    </div>
  );
}

/** Aviso logo abaixo do vídeo: quanto falta para liberar a aula (80% do vídeo) e o atalho para o trecho não visto. */
function AvisoVideo({ tipo, ok, pct, faltam, trechoQueFalta }: { tipo: Tipo; ok: boolean; pct: number | null; faltam: number; trechoQueFalta: (() => void) | null }) {
  if (ok) {
    return (
      <div className="mt-3 flex items-center gap-2 rounded-2xl border border-green-200 bg-green-50 px-4 py-3 text-sm font-semibold text-green-800">
        <IconeCheck className="h-5 w-5 shrink-0" /> Vídeo assistido
      </div>
    );
  }
  if (tipo === "outro") {
    return (
      <div className="mt-3 flex items-center gap-2 rounded-2xl border border-laranja-500/40 bg-laranja-500/10 px-4 py-3 text-sm font-semibold text-marca-900">
        <IconeCadeado className="h-5 w-5 shrink-0 text-laranja-600" />
        Acompanhe a aula: libera em {Math.floor(faltam / 60)}:{String(faltam % 60).padStart(2, "0")}
      </div>
    );
  }
  const visto = pct ?? 0;
  return (
    <div className="mt-3 rounded-2xl border border-laranja-500/40 bg-laranja-500/10 px-4 py-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <p className="flex flex-1 items-center gap-2 text-sm font-semibold text-marca-900">
          <IconeCadeado className="h-5 w-5 shrink-0 text-laranja-600" />
          Assista a pelo menos 80% do vídeo, sem pular
        </p>
        <span className="text-sm font-bold text-marca-900">Você já viu {visto}%</span>
      </div>
      <div className="relative mt-2 h-2.5 overflow-hidden rounded-full bg-white">
        <div className="h-full rounded-full bg-laranja-500 transition-all" style={{ width: `${visto}%` }} />
        <div className="absolute inset-y-0 left-[80%] w-0.5 bg-marca-900/60" title="80%" />
      </div>
      {trechoQueFalta && (
        <button type="button" onClick={trechoQueFalta} className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-full border-2 border-laranja-500 bg-white px-5 py-2.5 text-sm font-bold text-marca-900 hover:bg-laranja-500/10 sm:w-auto">
          <IconePlay className="h-4 w-4" /> Assistir o trecho que falta
        </button>
      )}
    </div>
  );
}
