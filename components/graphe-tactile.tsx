"use client";

import { useEffect, useRef } from "react";

const DELAI = 1500; // ms, le temps de lire après avoir levé le doigt

// Au doigt, il n'y a pas de souris qui quitte le graphique : l'infobulle resterait affichée. On signale ce départ nous-mêmes.
export function GrapheTactile({ className, children }: { className: string; children: React.ReactNode }) {
  const cadre = useRef<HTMLDivElement>(null);
  const minuterie = useRef<ReturnType<typeof setTimeout>>(undefined);

  const annuler = () => clearTimeout(minuterie.current);
  const cacher = () => cadre.current?.querySelector(".recharts-wrapper")
    ?.dispatchEvent(new MouseEvent("mouseout", { bubbles: true, relatedTarget: document.body }));
  const cacherDans = (ms: number) => { annuler(); minuterie.current = setTimeout(cacher, ms); };

  useEffect(() => annuler, []);

  return (
    <div ref={cadre} className={className} onTouchStart={annuler} onTouchEnd={() => cacherDans(DELAI)} onTouchCancel={() => cacherDans(0)}>
      {children}
    </div>
  );
}
