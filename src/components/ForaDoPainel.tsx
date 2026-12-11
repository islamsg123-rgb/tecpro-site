"use client";

import { usePathname } from "next/navigation";

/** Mostra o conteúdo só fora do painel (/admin): o cabeçalho e o rodapé do site somem lá dentro. */
export function ForaDoPainel({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  if (pathname.startsWith("/admin")) return null;
  // data-site-tecpro: some na página do Forma Brasil (ver globals.css), que tem cabeçalho e rodapé próprios.
  return (
    <div className="contents" data-site-tecpro>
      {children}
    </div>
  );
}
