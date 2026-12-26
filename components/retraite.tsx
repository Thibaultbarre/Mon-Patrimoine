"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";
import { fmtArrondi } from "@/components/horizon";
import { fmt, ymLabel } from "@/lib/format";
import { AGES_RETRAITE, RETRAITS } from "@/lib/retraite";

export interface RevenuRetraite {
  age: number;
  annee: number;
  capital: number;                                  // scénario probable
  retrait: number;                                  // ce que ce capital verse par mois
  loyers: { nom: string; montant: number }[];
  prudent: number; probable: number; optimiste: number; // totaux par mois
  apres: { nom: string; date: string }[];           // sommes attendues plus tard
}

const mois = (n: number) => fmt(Math.round(n / 10) * 10);

export function Retraite({ naissance, onNaissance, revenus, age, onAge, taux, onTaux, constants }: {
  naissance: string; onNaissance: (v: string) => void;
  revenus: RevenuRetraite[];
  age: number; onAge: (v: number) => void;
  taux: number; onTaux: (v: number) => void;
  constants: boolean;
}) {
  const [modifier, setModifier] = useState(false);
  const r = revenus.find((x) => x.age === age) ?? revenus[0];

  if (!naissance || modifier) {
    return (
      <section aria-labelledby="titre-retraite">
        <h2 id="titre-retraite" className="text-lg font-semibold tracking-tight">À la retraite</h2>
        <label htmlFor="naissance" className="mt-1 block text-sm text-muted-foreground">
          Indique ton mois de naissance pour voir ce que ton capital pourrait te verser entre {AGES_RETRAITE[0]} et {AGES_RETRAITE[AGES_RETRAITE.length - 1]} ans.
        </label>
        <form className="mt-3 flex max-w-sm gap-2" onSubmit={(e) => {
          e.preventDefault();
          const v = String(new FormData(e.currentTarget).get("naissance") ?? "");
          if (/^(19|20)\d\d-(0[1-9]|1[0-2])$/.test(v)) { onNaissance(v); setModifier(false); }
        }}>
          <Input id="naissance" name="naissance" type="month" required placeholder="1990-06" pattern="(19|20)\d\d-(0[1-9]|1[0-2])" defaultValue={naissance} className="h-11" />
          <button type="submit" className="h-11 flex-shrink-0 rounded-full bg-brand px-5 text-sm font-semibold text-brand-foreground hover:bg-brand/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Calculer</button>
        </form>
      </section>
    );
  }

  return (
    <section aria-labelledby="titre-retraite">
      <h2 id="titre-retraite" className="text-lg font-semibold tracking-tight">À la retraite</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Ce que ton capital pourrait te verser chaque mois, en plus de ta pension{constants ? ", en euros d'aujourd'hui" : ""}. Avant impôts.
      </p>

      <div role="group" aria-label="Âge de départ" className="mt-4 grid grid-cols-2 border-y sm:grid-cols-4">
        {revenus.map((x) => {
          const actif = x.age === r.age;
          return (
            <button
              key={x.age} type="button" aria-pressed={actif} onClick={() => onAge(x.age)}
              className={`relative px-3 py-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring ${actif ? "bg-accent" : "hover:bg-accent/60"}`}
            >
              {actif && <span aria-hidden="true" className="absolute inset-x-0 -bottom-px h-[3px] bg-brand" />}
              <span className="block text-sm text-muted-foreground">{x.age} ans <span className="whitespace-nowrap">({x.annee})</span></span>
              <span className={`mt-1 block whitespace-nowrap text-xl tracking-tight sm:text-2xl ${actif ? "font-bold" : "font-medium text-muted-foreground"}`}>{mois(x.probable)}</span>
            </button>
          );
        })}
      </div>

      <dl className="mt-4 text-sm sm:text-base">
        <div className="flex items-baseline justify-between gap-4 py-2">
          <dt>Tes placements <span className="text-muted-foreground">: {fmtArrondi(r.capital)}, dont tu retires {taux} % par an</span></dt>
          <dd className="whitespace-nowrap font-semibold">{mois(r.retrait)}</dd>
        </div>
        {r.loyers.map((l) => (
          <div key={l.nom} className="flex items-baseline justify-between gap-4 border-t py-2">
            <dt>{l.nom} <span className="text-muted-foreground">: loyer, charges déduites</span></dt>
            <dd className="whitespace-nowrap font-semibold">{mois(l.montant)}</dd>
          </div>
        ))}
        <div className="flex items-baseline justify-between gap-4 border-t py-2 text-muted-foreground">
          <dt>Fourchette, du prudent à l&apos;optimiste</dt>
          <dd className="whitespace-nowrap">{mois(r.prudent)} à {mois(r.optimiste)}</dd>
        </div>
      </dl>

      {r.apres.length > 0 && (
        <p className="mt-2 rounded-xl bg-accent px-4 py-3 text-sm">
          {r.apres.map((a) => `${a.nom} (${ymLabel(a.date)})`).join(", ")} : prévu après tes {r.age} ans, donc pas compté ici.
        </p>
      )}

      <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2">
        <span id="retrait-label" className="text-sm font-medium">Je retire chaque année</span>
        <div role="group" aria-labelledby="retrait-label" className="flex rounded-full bg-muted p-1">
          {RETRAITS.map((x) => (
            <button
              key={x.taux} type="button" aria-pressed={x.taux === taux} onClick={() => onTaux(x.taux)}
              className={`rounded-full px-4 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${x.taux === taux ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
            >{x.taux} %</button>
          ))}
        </div>
      </div>
      <p className="mt-2 text-sm text-muted-foreground" aria-live="polite">{RETRAITS.find((x) => x.taux === taux)?.effet} Ce n&apos;est jamais garanti.</p>
      <button type="button" onClick={() => setModifier(true)} className="mt-1 min-h-10 rounded text-sm font-semibold text-accent-strong hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-ring">
        Changer ma date de naissance ({ymLabel(naissance)})
      </button>
    </section>
  );
}
