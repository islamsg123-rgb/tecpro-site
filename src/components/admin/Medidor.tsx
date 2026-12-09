/** Medidor em meia-lua (0 a 100%), para taxas como "de quem concluiu, quantos compraram o certificado". */
export function Medidor({ pct, rotulo, detalhe }: { pct: number | null; rotulo: string; detalhe?: string }) {
  const v = pct === null ? 0 : Math.max(0, Math.min(100, pct));
  // Arco de 180°: comprimento = π·r. Com r = 80, ~251,3.
  const comp = Math.PI * 80;
  return (
    <div className="flex flex-col items-center">
      <svg viewBox="0 0 200 112" className="w-full max-w-[240px]" role="img" aria-label={`${rotulo}: ${pct === null ? "sem dados" : `${Math.round(v)}%`}`}>
        <defs>
          <linearGradient id="medidor-cor" x1="0" x2="1" y1="0" y2="0">
            <stop offset="0" stopColor="#ffa500" />
            <stop offset="1" stopColor="#0b3283" />
          </linearGradient>
        </defs>
        <path d="M20,100 A80,80 0 0 1 180,100" fill="none" stroke="#eef2f7" strokeWidth={18} strokeLinecap="round" />
        <path d="M20,100 A80,80 0 0 1 180,100" fill="none" stroke="url(#medidor-cor)" strokeWidth={18} strokeLinecap="round" strokeDasharray={`${(v / 100) * comp} ${comp}`} />
        <text x="100" y="88" textAnchor="middle" className="fill-marca-900" style={{ fontSize: 30, fontWeight: 700 }}>{pct === null ? "—" : `${Math.round(v)}%`}</text>
      </svg>
      <p className="-mt-1 text-sm font-semibold text-marca-900">{rotulo}</p>
      {detalhe && <p className="mt-0.5 text-center text-xs text-slate-500">{detalhe}</p>}
    </div>
  );
}
