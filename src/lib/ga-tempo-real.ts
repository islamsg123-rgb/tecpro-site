import "server-only";
import { createSign } from "node:crypto";

/**
 * "Online agora" lido do Google Analytics (API de tempo real), em vez de cada visitante avisar o nosso servidor.
 * Assim a Vercel só trabalha quando o painel pergunta (1 vez por minuto com a aba do painel aberta, ou no botão Atualizar).
 *
 * Configuração (variáveis na Vercel):
 * - GA_PROPRIEDADE_ID: número da propriedade do Analytics (Administrador > Detalhes da propriedade), ex.: 512345678.
 * Acesso SEM chave (a conta Google da Tecpro bloqueia chaves de conta de serviço, e é melhor assim):
 * - GA_PROVEDOR_WIF: //iam.googleapis.com/projects/NUMERO/locations/global/workloadIdentityPools/vercel/providers/vercel
 * - GA_CONTA_SERVICO: e-mail da conta de serviço (Leitor na propriedade do Analytics).
 *   A Vercel entrega um token OIDC a cada chamada (cabeçalho x-vercel-oidc-token); o Google troca por um acesso de leitura.
 * Alternativa: GA_CREDENCIAIS com o .json de uma chave de conta de serviço.
 *
 * Loja x portal: o site grava a propriedade do usuário "area_site" (loja/portal) em cada página vista (GoogleAnalytics.tsx),
 * registrada no GA4 como dimensão personalizada de usuário "area_site" (o tempo real não cruza eventName com usuários).
 */

const PROPRIEDADE = process.env.GA_PROPRIEDADE_ID?.trim().replace(/^properties\//, "");

interface Credenciais {
  client_email: string;
  private_key: string;
}

function lerCredenciais(): Credenciais | null {
  const bruto = process.env.GA_CREDENCIAIS?.trim();
  if (!bruto) return null;
  try {
    const texto = bruto.startsWith("{") ? bruto : Buffer.from(bruto, "base64").toString("utf8");
    const c = JSON.parse(texto) as Partial<Credenciais>;
    if (!c.client_email || !c.private_key) return null;
    return { client_email: c.client_email, private_key: c.private_key.replace(/\\n/g, "\n") };
  } catch {
    return null;
  }
}

const PROVEDOR_WIF = process.env.GA_PROVEDOR_WIF?.trim();
const CONTA_SERVICO = process.env.GA_CONTA_SERVICO?.trim();
const usaWIF = () => Boolean(PROVEDOR_WIF && CONTA_SERVICO);

export const gaTempoRealConfigurado = () => Boolean(PROPRIEDADE && /^\d+$/.test(PROPRIEDADE) && (usaWIF() || lerCredenciais()));

/** Acesso sem chave: token OIDC da Vercel -> token do Google (STS) -> acesso de leitura da conta de serviço. */
async function tokenPorFederacao(oidc: string): Promise<string> {
  if (g.__gaToken && g.__gaToken.ate > Date.now() + 60_000) return g.__gaToken.valor;
  const sts = await fetch("https://sts.googleapis.com/v1/token", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      grantType: "urn:ietf:params:oauth:grant-type:token-exchange",
      audience: PROVEDOR_WIF,
      scope: "https://www.googleapis.com/auth/cloud-platform",
      requestedTokenType: "urn:ietf:params:oauth:token-type:access_token",
      subjectTokenType: "urn:ietf:params:oauth:token-type:jwt",
      subjectToken: oidc,
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  const a = (await sts.json()) as { access_token?: string; error_description?: string; error?: string };
  if (!sts.ok || !a.access_token) throw new Error(`Google (STS) recusou: ${a.error_description ?? a.error ?? sts.status}`);
  const r = await fetch(`https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/${encodeURIComponent(CONTA_SERVICO!)}:generateAccessToken`, {
    method: "POST",
    headers: { Authorization: `Bearer ${a.access_token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ scope: ["https://www.googleapis.com/auth/analytics.readonly"], lifetime: "3600s" }),
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  const b = (await r.json()) as { accessToken?: string; expireTime?: string; error?: { message?: string } };
  if (!r.ok || !b.accessToken) throw new Error(`Google (conta de serviço) recusou: ${b.error?.message ?? r.status}`);
  g.__gaToken = { valor: b.accessToken, ate: b.expireTime ? Date.parse(b.expireTime) : Date.now() + 3_000_000 };
  return b.accessToken;
}

const b64url = (x: string | Buffer) => Buffer.from(x).toString("base64url");

/** Chave de acesso do Google (vale 1 hora; guardada na memória do servidor). */
const g = globalThis as unknown as { __gaToken?: { valor: string; ate: number }; __gaCache?: { em: number; dados: OnlineGA } };

async function tokenGoogle(c: Credenciais): Promise<string> {
  if (g.__gaToken && g.__gaToken.ate > Date.now() + 60_000) return g.__gaToken.valor;
  const agora = Math.floor(Date.now() / 1000);
  const cabeca = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const corpo = b64url(JSON.stringify({
    iss: c.client_email,
    scope: "https://www.googleapis.com/auth/analytics.readonly",
    aud: "https://oauth2.googleapis.com/token",
    iat: agora,
    exp: agora + 3600,
  }));
  const assinatura = createSign("RSA-SHA256").update(`${cabeca}.${corpo}`).sign(c.private_key).toString("base64url");
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${cabeca}.${corpo}.${assinatura}` }),
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  const j = (await r.json()) as { access_token?: string; expires_in?: number; error_description?: string; error?: string };
  if (!r.ok || !j.access_token) throw new Error(`Google recusou a chave: ${j.error_description ?? j.error ?? r.status}`);
  g.__gaToken = { valor: j.access_token, ate: Date.now() + (j.expires_in ?? 3600) * 1000 };
  return j.access_token;
}

type Linha = { dimensionValues?: { value?: string }[]; metricValues?: { value?: string }[] };

async function relatorio(token: string, pedido: Record<string, unknown>): Promise<Linha[]> {
  const r = await fetch(`https://analyticsdata.googleapis.com/v1beta/properties/${PROPRIEDADE}:runRealtimeReport`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(pedido),
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  const j = (await r.json()) as { rows?: Linha[]; error?: { message?: string } };
  if (!r.ok) throw new Error(`Analytics recusou: ${j.error?.message ?? r.status}`);
  return j.rows ?? [];
}

const num = (l: Linha, i = 0) => Number(l.metricValues?.[i]?.value ?? 0) || 0;
const dim = (l: Linha, i = 0) => l.dimensionValues?.[i]?.value ?? "";

export interface ItemGA {
  nome: string;
  n: number;
}

export interface OnlineGA {
  /** Pessoas nos últimos 5 minutos ("agora"). */
  agora: { total: number; loja: number; portal: number };
  /** Pessoas nos últimos 30 minutos. */
  meiaHora: { total: number; loja: number; portal: number };
  paginas: ItemGA[];
  aparelhos: ItemGA[];
  cidades: ItemGA[];
  atualizadoEm: string;
}

const NOME_APARELHO: Record<string, string> = { mobile: "Celular", desktop: "Computador", tablet: "Tablet" };

/** Busca no Google. Guarda a resposta por 30 segundos (várias abas do painel abertas não multiplicam as consultas). */
export async function onlineDoGA(forcar = false, oidc?: string | null): Promise<OnlineGA> {
  if (!forcar && g.__gaCache && Date.now() - g.__gaCache.em < 30_000) return g.__gaCache.dados;
  if (forcar && g.__gaCache && Date.now() - g.__gaCache.em < 10_000) return g.__gaCache.dados;
  if (!PROPRIEDADE) throw new Error("Google Analytics não configurado");
  let token: string;
  if (usaWIF()) {
    const t = oidc || process.env.VERCEL_OIDC_TOKEN;
    if (!t) throw new Error("Sem o token OIDC da Vercel (ligar em Settings > Security > OIDC Federation)");
    token = await tokenPorFederacao(t);
  } else {
    const c = lerCredenciais();
    if (!c) throw new Error("Google Analytics não configurado");
    token = await tokenGoogle(c);
  }
  const faixas = [
    { name: "agora", startMinutesAgo: 4, endMinutesAgo: 0 },
    { name: "meia", startMinutesAgo: 29, endMinutesAgo: 0 },
  ];
  // Cada consulta separada: se uma falhar, as outras ainda aparecem (e o erro fica no log com o nome dela).
  const pedir = async (nome: string, pedido: Record<string, unknown>): Promise<Linha[] | null> => {
    try {
      return await relatorio(token, pedido);
    } catch (e) {
      console.error(`[online-ga] ${nome}:`, e instanceof Error ? e.message : e);
      return null;
    }
  };
  const [porAreaUsuario, total, paginas, aparelhos, cidades] = await Promise.all([
    // "area_site" é a propriedade do usuário (loja/portal) registrada como dimensão personalizada no GA4.
    pedir("area", { dimensions: [{ name: "customUser:area_site" }], metrics: [{ name: "activeUsers" }], minuteRanges: faixas }),
    pedir("total", { metrics: [{ name: "activeUsers" }], minuteRanges: faixas }),
    pedir("paginas", { dimensions: [{ name: "unifiedScreenName" }], metrics: [{ name: "activeUsers" }], limit: 10 }),
    pedir("aparelhos", { dimensions: [{ name: "deviceCategory" }], metrics: [{ name: "activeUsers" }] }),
    pedir("cidades", { dimensions: [{ name: "city" }], metrics: [{ name: "activeUsers" }], limit: 8 }),
  ]);
  if (!total) throw new Error("Analytics não respondeu o total");
  const porArea = (porAreaUsuario ?? []).map((l) => ({
    ...l,
    dimensionValues: [{ value: dim(l) === "portal" ? "no_portal" : dim(l) === "loja" ? "na_loja" : dim(l) }, ...(l.dimensionValues ?? []).slice(1)],
  }));
  // Com minuteRanges, o Google acrescenta a dimensão "dateRange" (nome da faixa) no fim de cada linha.
  const faixa = (l: Linha) => l.dimensionValues?.[l.dimensionValues.length - 1]?.value ?? "";
  const somar = (linhas: Linha[], f: string, evento?: string) =>
    linhas.filter((l) => faixa(l) === f && (!evento || dim(l) === evento)).reduce((s, l) => s + num(l), 0);
  const lista = (linhas: Linha[], nomear: (x: string) => string = (x) => x) =>
    linhas.map((l) => ({ nome: nomear(dim(l)) || "(sem nome)", n: num(l) })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n);
  const dados: OnlineGA = {
    agora: { total: somar(total, "agora"), loja: somar(porArea, "agora", "na_loja"), portal: somar(porArea, "agora", "no_portal") },
    meiaHora: { total: somar(total, "meia"), loja: somar(porArea, "meia", "na_loja"), portal: somar(porArea, "meia", "no_portal") },
    paginas: lista(paginas ?? [], (t) => (/^Tecpro Multi Ensino\s*\|/.test(t) ? "Página inicial" : t.replace(/\s*\|\s*Tecpro Multi Ensino$/, ""))),
    aparelhos: lista(aparelhos ?? [], (a) => NOME_APARELHO[a] ?? a),
    cidades: lista(cidades ?? [], (c) => (c === "(not set)" ? "Não identificada" : c)),
    atualizadoEm: new Date().toISOString(),
  };
  g.__gaCache = { em: Date.now(), dados };
  return dados;
}
