import type { Canal } from "./origem";

/** Onde a escola posta os links (usado no gerador de links e ao salvar um link). */
export const LUGARES: { id: string; rotulo: string; fonte: Canal; anuncio: boolean }[] = [
  { id: "instagram", rotulo: "Instagram (bio, stories, posts)", fonte: "instagram", anuncio: false },
  { id: "instagram-ads", rotulo: "Anúncio no Instagram", fonte: "instagram", anuncio: true },
  { id: "facebook", rotulo: "Facebook (página, grupos)", fonte: "facebook", anuncio: false },
  { id: "facebook-ads", rotulo: "Anúncio no Facebook", fonte: "facebook", anuncio: true },
  { id: "whatsapp", rotulo: "WhatsApp (status, grupos, listas)", fonte: "whatsapp", anuncio: false },
  { id: "google-ads", rotulo: "Anúncio no Google", fonte: "google", anuncio: true },
  { id: "youtube", rotulo: "YouTube", fonte: "youtube", anuncio: false },
  { id: "tiktok", rotulo: "TikTok", fonte: "tiktok", anuncio: false },
  { id: "email", rotulo: "E-mail", fonte: "email", anuncio: false },
];

/** Nome da campanha como vai no endereço: sem acento, sem espaço, minúsculo. */
export const limparCampanha = (t: string) =>
  t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);

/** Monta o link com a marca. */
export function montarLink(site: string, caminho: string, fonte: string, anuncio: boolean, campanha: string): string {
  const params = new URLSearchParams({ origem: fonte });
  if (anuncio) params.set("utm_medium", "anuncio");
  if (campanha) params.set("utm_campaign", campanha);
  return `${site}${caminho}${caminho.includes("?") ? "&" : "?"}${params.toString()}`;
}
