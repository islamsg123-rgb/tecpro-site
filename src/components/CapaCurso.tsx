import Image from "next/image";
import logoTecpro from "../../public/logo-tecpro-transparente.png";
import type { Curso } from "@/lib/types";
import { IconeCategoria } from "./Icones";

/**
 * Capa do curso no padrão Tecpro: fundo azul-marinho, área em laranja e o nome do curso bem legível.
 * A imagem que vem da Escola Avançada (".../imagemcursos/<código>.jpg") continua sendo usada,
 * só que dentro de um quadro à direita: assim todas as capas ficam com a mesma cara, mesmo
 * com as imagens da parceira cada uma de um jeito. Sem imagem, o quadro mostra o ícone da área.
 * As medidas usam a largura da própria capa (cqw), então o texto se ajusta do cartão pequeno ao grande.
 */
export function CapaCurso({ curso, className = "" }: { curso: Curso; className?: string; comTitulo?: boolean }) {
  const area = curso.area || curso.categoria;
  return (
    <div className={`@container relative aspect-[16/10] w-full overflow-hidden bg-marca-900 ${className}`}>
      <div className="fundo-grade absolute inset-0" aria-hidden />
      <div className="absolute -right-[12%] -top-[30%] h-[80%] w-[55%] rounded-full bg-laranja-500/25 blur-3xl" aria-hidden />
      <div className="absolute -bottom-[35%] -left-[10%] h-[80%] w-[50%] rounded-full bg-marca-500/40 blur-3xl" aria-hidden />

      {/* Quadro da imagem (à direita) */}
      <div className="absolute right-[6%] top-1/2 aspect-square w-[36%] -translate-y-1/2 rotate-3" aria-hidden>
        <div className="absolute inset-0 translate-x-[6%] translate-y-[6%] rounded-[12%] bg-laranja-500" />
        <div className="relative h-full w-full overflow-hidden rounded-[12%] bg-marca-800 ring-[0.8cqw] ring-white/90">
          {curso.capaUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={curso.capaUrl} alt="" loading="lazy" className="h-full w-full object-cover" />
          ) : (
            <span className="flex h-full w-full items-center justify-center text-laranja-500">
              <IconeCategoria categoria={area} className="h-1/2 w-1/2" />
            </span>
          )}
        </div>
      </div>

      {/* Textos (à esquerda) */}
      <div className="relative flex h-full w-[56%] flex-col justify-between p-[5.5%]">
        <Image src={logoTecpro} alt="" width={240} height={88} className="h-auto w-[30%] min-w-12" aria-hidden />
        <div>
          <span className="flex items-center gap-[1.5cqw] text-[max(9px,2.6cqw)] font-bold uppercase tracking-wider text-laranja-500">
            <IconeCategoria categoria={area} className="h-[max(12px,4cqw)] w-[max(12px,4cqw)] shrink-0" />
            <span className="line-clamp-2 leading-tight">{area}</span>
          </span>
          <span
            className="mt-[1.5cqw] line-clamp-3 font-display text-[max(14px,5.6cqw)] font-bold leading-[1.1] text-white [hyphens:auto] [overflow-wrap:anywhere]"
            lang="pt-BR"
            role="img"
            aria-label={`Capa do curso ${curso.nome}`}
          >
            {curso.nome}
          </span>
        </div>
        <span className="h-[1cqw] min-h-1 w-[18%] rounded-full bg-laranja-500" aria-hidden />
      </div>
    </div>
  );
}
