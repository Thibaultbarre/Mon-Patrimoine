// Écran d'attente : la silhouette de la vraie page, avec une comète qui suit la courbe.
// Tout est en CSS, pour s'animer avant même que le JavaScript soit prêt.

const COURBE = "M0 282 C 180 276, 330 262, 480 238 S 760 178, 880 128 S 1060 42, 1120 14";

function Barre({ className }: { className: string }) {
  return <span className={`attente-reflet block rounded-full bg-white/10 ${className}`} />;
}

export function ChargementHorizon() {
  return (
    <section role="status" aria-label="Chargement de tes données" className="overflow-hidden rounded-[28px] bg-horizon text-white">
      <div aria-hidden="true">
        <div className="grid gap-x-10 gap-y-8 px-6 pt-8 sm:grid-cols-2 sm:px-10 sm:pt-10">
          <div>
            <p className="text-base font-medium text-horizon-soft">Aujourd&apos;hui, net de dettes</p>
            <div className="chiffre mt-2 flex items-center"><Barre className="h-[0.72em] w-[4.6em] max-w-full" />&#8203;</div>
            <p className="mt-3 text-sm text-horizon-soft">Chargement de tes placements et des derniers cours…</p>
          </div>
          <div className="flex flex-col sm:items-end">
            <p className="text-base font-medium text-horizon-soft">Et plus tard</p>
            <div className="chiffre mt-2 flex w-full items-center sm:justify-end"><Barre className="h-[0.72em] w-[5.2em] max-w-full" />&#8203;</div>
            <div className="mt-3 flex h-[1.25rem] items-center"><Barre className="h-3 w-56" /></div>
          </div>
        </div>

        <div className="relative mt-6 h-[260px] sm:h-[320px]">
          <svg viewBox="0 0 1120 320" preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
            <path d={`${COURBE} V 290 H 0 Z`} fill="#5CC3D6" className="attente-aire" />
            <path d={COURBE} fill="none" stroke="#FFFFFF" strokeOpacity={0.14} strokeWidth={3} vectorEffect="non-scaling-stroke" />
            <path d="M0 290 H 1120" stroke="#FFFFFF" strokeOpacity={0.2} vectorEffect="non-scaling-stroke" />
          </svg>
          <div className="attente-comete absolute inset-0">
            <svg viewBox="0 0 1120 320" preserveAspectRatio="none" className="h-full w-full overflow-visible">
              <path d={COURBE} fill="none" stroke="#F7C325" strokeOpacity={0.25} strokeWidth={14} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
              <path d={COURBE} fill="none" stroke="#F7C325" strokeWidth={3.5} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
            </svg>
          </div>
        </div>

        <div className="px-6 pb-8 pt-4 sm:px-10">
          <div className="flex h-7 items-center"><Barre className="h-1.5 w-full" /></div>
          <div className="mt-[3.75rem] flex flex-wrap gap-x-8 gap-y-4">
            {["w-52", "w-40", "w-44", "w-48"].map((l) => <Barre key={l} className={`h-6 ${l}`} />)}
          </div>
          <div className="mt-5 space-y-2.5"><Barre className="h-3 w-full max-w-[34rem]" /><Barre className="h-3 w-2/3 max-w-[24rem]" /></div>
        </div>
      </div>
    </section>
  );
}

export function ChargementPlacements() {
  return (
    <div aria-hidden="true" className="mt-10 grid grid-cols-1 gap-x-12 gap-y-12 lg:grid-cols-[380px_minmax(0,1fr)]">
      {[["Placements", 6], ["Les prochaines étapes", 4]].map(([titre, lignes]) => (
        <div key={titre}>
          <p className="mb-2 flex min-h-9 items-center text-lg font-semibold tracking-tight">{titre}</p>
          <ul className="divide-y">
            {Array.from({ length: Number(lignes) }, (_, i) => (
              <li key={i} className="attente-ligne flex items-center justify-between py-4" style={{ animationDelay: `${i * 0.12}s` }}>
                <span className="block h-4 rounded-full bg-muted" style={{ width: `${46 - (i % 3) * 8}%` }} />
                <span className="block h-4 w-20 rounded-full bg-muted" />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
