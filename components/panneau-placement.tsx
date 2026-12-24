"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, RefreshCw, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { BarreAbandon, BoutonSupprimer, Champ, ColorDot, GrandMontant, MoisField, NumberInput, OptionalNumberInput, TauxField } from "@/components/champs";
import { fmtArrondi } from "@/components/horizon";
import { POPULAR_CRYPTOS, fetchCryptoPrices } from "@/lib/cryptos";
import { ETFS, type Titre, appliquerCours, fetchCours, nomEtf, totalTitres } from "@/lib/etf";
import { duree, fmt, fmtTaux, ymLabel } from "@/lib/format";
import { currentYM, shiftYM } from "@/lib/immobilier";
import {
  type Cagnotte, type Changement, type CryptoHolding, type TypePlacement, LIVRET_A, TAUX_PRESETS,
  ajouterChangement, listeChangements, livretAPerime, modifierChangement, retirerChangement, totalCrypto,
} from "@/lib/placements";
import { type Scenario, bornesAuto, tauxScenario } from "@/lib/scenarios";

const TYPES: { type: TypePlacement; label: string }[] = [
  { type: "epargne", label: "Épargne" },
  { type: "immobilier", label: "Immobilier" },
  { type: "crypto", label: "Crypto" },
];

function Cryptos({ holdings, onChange }: { holdings: CryptoHolding[]; onChange: (h: CryptoHolding[]) => void }) {
  const [loading, setLoading] = useState(false);
  const ref = useRef({ holdings, onChange });
  ref.current = { holdings, onChange };

  // Va chercher le cours des cryptos qui n'en ont pas encore
  const manquantes = [...new Set(holdings.filter((h) => h.price === undefined).map((h) => h.id))].join(",");
  useEffect(() => {
    if (!manquantes) return;
    let actif = true;
    setLoading(true);
    fetchCryptoPrices(manquantes.split(","))
      .then((data) => actif && ref.current.onChange(ref.current.holdings.map((h) => ({
        ...h, price: h.price ?? data[h.id]?.price, image: h.image ?? data[h.id]?.image,
      }))))
      .catch(() => {})
      .finally(() => actif && setLoading(false));
    return () => { actif = false; };
  }, [manquantes]);

  const modifier = (i: number, patch: Partial<CryptoHolding>) => onChange(holdings.map((h, k) => (k === i ? { ...h, ...patch } : h)));

  return (
    <section>
      <div className="flex items-baseline justify-between">
        <h3 className="font-semibold">Ce que je possède</h3>
        <span className="flex items-center gap-2 text-xl font-semibold">
          {loading && <RefreshCw className="h-4 w-4 animate-spin text-muted-foreground" aria-label="Chargement des cours" />}
          {fmt(totalCrypto(holdings))}
        </span>
      </div>
      <ul className="mt-2 divide-y">
        {holdings.map((h, i) => {
          const logo = h.image ?? POPULAR_CRYPTOS.find((x) => x.id === h.id)?.image;
          return (
            <li key={i} className="flex items-center gap-2 py-3">
              {logo
                ? <img src={logo} alt="" className="h-6 w-6 flex-shrink-0 rounded-full object-contain" />
                : <span className="h-6 w-6 flex-shrink-0 rounded-full bg-muted" />}
              <div className="relative min-w-0 flex-1">
                <select
                  aria-label="Crypto" value={h.id}
                  onChange={(e) => {
                    const c = POPULAR_CRYPTOS.find((x) => x.id === e.target.value)!;
                    modifier(i, { id: c.id, name: c.name, symbol: c.symbol, price: undefined, image: undefined });
                  }}
                  className="h-10 w-full appearance-none truncate rounded-[10px] border border-input bg-background pl-3 pr-8 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {!POPULAR_CRYPTOS.some((c) => c.id === h.id) && <option value={h.id}>{h.name}</option>}
                  {POPULAR_CRYPTOS.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
                <ChevronDown className="pointer-events-none absolute right-2.5 top-3 h-4 w-4 text-muted-foreground" />
              </div>
              <NumberInput aria-label={`Quantité de ${h.name}`} value={h.quantity} min={0} step="any" className="w-24 flex-shrink-0 text-right" onChange={(v) => modifier(i, { quantity: v })} />
              <span className="w-[72px] flex-shrink-0 text-right text-sm text-muted-foreground">
                {h.price !== undefined && h.quantity > 0 ? fmt(h.quantity * h.price) : "—"}
              </span>
              <button
                type="button" aria-label={`Retirer ${h.name}`} onClick={() => onChange(holdings.filter((_, k) => k !== i))}
                className="-mr-2 flex h-10 w-9 flex-shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-accent hover:text-negative focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </li>
          );
        })}
      </ul>
      <button
        type="button" onClick={() => onChange([...holdings, { id: "bitcoin", name: "Bitcoin", symbol: "BTC", quantity: 0 }])}
        className="min-h-10 rounded text-sm font-semibold text-accent-strong hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-ring"
      >
        + Ajouter une crypto
      </button>
    </section>
  );
}

const LIEN = "min-h-10 rounded text-sm font-semibold text-accent-strong hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-ring";

function Etfs({ titres, onChange }: { titres: Titre[]; onChange: (t: Titre[]) => void }) {
  const [etat, setEtat] = useState<"" | "chargement" | "erreur">("");
  const ref = useRef({ titres, onChange });
  ref.current = { titres, onChange };

  // Va chercher le cours des ETF qui n'en ont pas encore
  const manquants = [...new Set(titres.filter((t) => t.prix === undefined).map((t) => t.symbole))].join(",");
  useEffect(() => {
    if (!manquants) { setEtat(""); return; }
    let actif = true;
    setEtat("chargement");
    fetchCours(manquants.split(","))
      .then((cours) => {
        if (!actif) return;
        ref.current.onChange(appliquerCours(ref.current.titres, cours));
        setEtat(manquants.split(",").every((s) => cours[s]) ? "" : "erreur");
      })
      .catch(() => actif && setEtat("erreur"));
    return () => { actif = false; };
  }, [manquants]);

  const modifier = (i: number, patch: Partial<Titre>) => onChange(titres.map((t, k) => (k === i ? { ...t, ...patch } : t)));
  const total = totalTitres(titres);
  const dates = titres.flatMap((t) => t.prixLe ?? []);

  return (
    <section>
      <div className="flex items-baseline justify-between">
        <h3 className="font-semibold">Mes ETF</h3>
        <span className="flex items-center gap-2 text-xl font-semibold">
          {etat === "chargement" && <RefreshCw className="h-4 w-4 animate-spin text-muted-foreground" aria-label="Chargement des cours" />}
          {total === null ? "—" : fmt(total)}
        </span>
      </div>
      <ul className="mt-2 divide-y">
        {titres.map((t, i) => (
          <li key={i} className="flex items-center gap-2 py-3">
            <div className="relative min-w-0 flex-1">
              <select
                aria-label="ETF" value={t.symbole}
                onChange={(e) => modifier(i, { symbole: e.target.value, prix: undefined, prixLe: undefined })}
                className="h-10 w-full appearance-none truncate rounded-[10px] border border-input bg-background pl-3 pr-8 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {!ETFS.some((e) => e.symbole === t.symbole) && <option value={t.symbole}>{t.symbole}</option>}
                {ETFS.map((e) => <option key={e.symbole} value={e.symbole}>{e.nom}</option>)}
              </select>
              <ChevronDown className="pointer-events-none absolute right-2.5 top-3 h-4 w-4 text-muted-foreground" />
            </div>
            <NumberInput aria-label={`Nombre de parts de ${nomEtf(t.symbole)}`} value={t.quantite} min={0} step="any" className="w-20 flex-shrink-0 text-right" onChange={(v) => modifier(i, { quantite: v })} />
            <span className="w-[72px] flex-shrink-0 text-right text-sm text-muted-foreground">
              {t.prix !== undefined && t.quantite > 0 ? fmt(t.quantite * t.prix) : "—"}
            </span>
            <button
              type="button" aria-label={`Retirer ${nomEtf(t.symbole)}`} onClick={() => onChange(titres.filter((_, k) => k !== i))}
              className="-mr-2 flex h-10 w-9 flex-shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-accent hover:text-negative focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </li>
        ))}
      </ul>
      <button type="button" onClick={() => onChange([...titres, { symbole: ETFS[0].symbole, quantite: 0 }])} className={LIEN}>+ Ajouter un ETF</button>
      <p className="text-sm text-muted-foreground" aria-live="polite">
        {etat === "erreur"
          ? "Un cours n'a pas pu être récupéré. L'ancien montant est gardé."
          : dates.length > 0 && `Cours du ${new Date(Math.min(...dates)).toLocaleString("fr-FR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}`}
      </p>
    </section>
  );
}

function Changements({ placement, onChange }: { placement: Cagnotte; onChange: (patch: Partial<Cagnotte>) => void }) {
  // `date` : position gardée dans la liste pendant qu'on modifie la date
  const [ouvert, setOuvert] = useState<{ genre: Changement["genre"]; index: number; date: string } | null>(null);
  const estOuvert = (c: Changement) => ouvert?.genre === c.genre && ouvert.index === c.index;
  const place = (c: Changement) => (estOuvert(c) ? ouvert!.date : c.date);
  const liste = listeChangements(placement).sort((a, b) => place(a).localeCompare(place(b)));

  function ajouter() {
    const valeur = { date: shiftYM(currentYM(), 1), montant: 0, label: "" };
    const index = placement.mensuelSchedule?.length ?? 0;
    onChange(ajouterChangement(placement, "mensuel", { ...valeur, montant: placement.mensuel }));
    setOuvert({ genre: "mensuel", index, date: valeur.date });
  }

  function changerGenre(c: Changement, genre: Changement["genre"]) {
    if (genre === c.genre) return;
    const cible = genre === "mensuel" ? placement.mensuelSchedule : placement.apports;
    onChange({
      ...retirerChangement(placement, c.genre, c.index),
      ...ajouterChangement(placement, genre, { date: c.date, montant: c.montant, label: c.label }),
    });
    setOuvert({ genre, index: cible?.length ?? 0, date: ouvert?.date ?? c.date });
  }

  return (
    <section>
      <h3 className="font-semibold">Ce qui va changer</h3>
      {liste.length === 0 && (
        <p className="mt-1 text-sm text-muted-foreground">Un crédit qui se termine, une prime, une augmentation : ajoute-les pour une projection plus juste.</p>
      )}
      <ul className="mt-1 divide-y">
        {liste.map((c) => {
          const modifier = (patch: Partial<Changement>) => onChange(modifierChangement(placement, c.genre, c.index, patch));
          return estOuvert(c) ? (
            <li key={`${c.genre}${c.index}`} className="my-2 space-y-4 rounded-2xl bg-accent p-4">
              <div role="group" aria-label="Type de changement" className="flex rounded-full bg-card p-1">
                {([["mensuel", "Chaque mois"], ["ponctuel", "En une fois"]] as const).map(([g, label]) => (
                  <button
                    key={g} type="button" aria-pressed={c.genre === g} onClick={() => changerGenre(c, g)}
                    className={`min-h-9 flex-1 rounded-full text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${c.genre === g ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
                  >{label}</button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Champ label={c.genre === "mensuel" ? "Nouveau versement (€)" : "Montant (€)"}>
                  {(id) => <NumberInput id={id} value={c.montant} step="any" onChange={(v) => modifier({ montant: v })} />}
                </Champ>
                <Champ label={c.genre === "mensuel" ? "À partir de" : "En"}>{() => <MoisField label="Date" value={c.date} onChange={(date) => modifier({ date })} />}</Champ>
              </div>
              <Champ label="Raison">
                {(id) => <Input id={id} value={c.label ?? ""} placeholder="Ex. fin du crédit, prime…" onChange={(e) => modifier({ label: e.target.value })} />}
              </Champ>
              <div className="flex items-center justify-between">
                <button
                  type="button" onClick={() => { onChange(retirerChangement(placement, c.genre, c.index)); setOuvert(null); }}
                  className="min-h-10 rounded text-sm font-medium text-negative hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >Retirer</button>
                <Button type="button" size="sm" onClick={() => setOuvert(null)}>C&apos;est bon</Button>
              </div>
            </li>
          ) : (
            <li key={`${c.genre}${c.index}`}>
              <button
                type="button" onClick={() => setOuvert({ genre: c.genre, index: c.index, date: c.date })}
                className="flex w-full items-center gap-4 rounded py-3 text-left hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className="w-20 flex-shrink-0 text-sm text-muted-foreground first-letter:uppercase">{ymLabel(c.date)}</span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{c.genre === "mensuel" ? `${fmt(c.montant)} par mois` : `${c.montant < 0 ? "−" : "+"} ${fmt(Math.abs(c.montant))} en une fois`}</span>
                  {c.label && <span className="block truncate text-sm text-muted-foreground">{c.label}</span>}
                </span>
                <span className="text-sm font-medium text-muted-foreground">Modifier</span>
              </button>
            </li>
          );
        })}
      </ul>
      <button
        type="button" onClick={ajouter}
        className="min-h-10 rounded text-sm font-semibold text-accent-strong hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-ring"
      >
        + Ajouter un changement
      </button>
    </section>
  );
}

export const DUREE_PANNEAU = 220; // ms, comme la transition de .panneau dans globals.css

// Cadre du panneau. Il reste en place quand on passe d'un placement à l'autre.
export function PanneauLateral({ ferme, label, onFermer, children }: { ferme: boolean; label: string; onFermer: () => void; children: React.ReactNode }) {
  const panneau = useRef<HTMLElement>(null);
  useEffect(() => { if (!panneau.current?.contains(document.activeElement)) panneau.current?.focus({ preventScroll: true }); }, [label]);
  return (
    <aside
      ref={panneau} tabIndex={-1} data-panneau data-ferme={ferme} aria-label={label}
      onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); onFermer(); } }}
      className="panneau fixed inset-y-0 right-0 z-30 flex w-full flex-col bg-card shadow-[-16px_0_48px_rgba(12,50,71,0.14)] focus:outline-none lg:w-[460px] lg:border-l"
    >
      {children}
    </aside>
  );
}

// Projection du placement, avec sa version enregistrée en pointillés
function MiniCourbe({ apres, avant }: { apres: number[]; avant: number[] | null }) {
  const tout = avant ? [...apres, ...avant] : apres;
  const haut = Math.max(1, ...tout), bas = Math.min(0, ...tout);
  const trace = (pts: number[]) => {
    const pas = Math.max(1, Math.floor(pts.length / 60));
    return "M" + pts.map((v, m) => [m, v]).filter(([m]) => m % pas === 0 || m === pts.length - 1)
      .map(([m, v]) => `${(m / (pts.length - 1) * 400).toFixed(1)} ${(70 - (v - bas) / (haut - bas) * 66).toFixed(1)}`).join(" L");
  };
  return (
    <svg aria-hidden="true" viewBox="0 0 400 72" preserveAspectRatio="none" className="mt-3 block h-[72px] w-full">
      {avant && <path d={trace(avant)} fill="none" stroke="#FFFFFF" strokeOpacity={0.6} strokeWidth={2} strokeDasharray="5 6" vectorEffect="non-scaling-stroke" />}
      <path d={trace(apres)} fill="none" stroke="#F7C325" strokeWidth={3} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function PanneauPlacement({
  placement: p, nouveau, couleur, modifie, years, courbe, courbeAvant, interets, demandeAbandon,
  onChange, onType, onFermer, onAbandonner, onRester, onEnregistrer, onSupprimer,
}: {
  placement: Cagnotte;
  nouveau: boolean;
  couleur: string;
  modifie: boolean;
  years: number;
  courbe: (s: Scenario) => number[];   // mois par mois, jusqu'à l'horizon choisi
  courbeAvant: number[] | null;        // version enregistrée
  interets: boolean;
  demandeAbandon: boolean;
  onChange: (patch: Partial<Cagnotte>) => void;
  onType: (t: TypePlacement) => void;
  onFermer: () => void;
  onAbandonner: () => void;
  onRester: () => void;
  onEnregistrer: () => void;
  onSupprimer?: () => void;
}) {
  const type = p.type ?? "epargne";
  const [bas, haut] = bornesAuto(p);
  const auto = (n: number) => `Auto : ${n.toLocaleString("fr-FR", { maximumFractionDigits: 1 })}`;
  const nom = useRef<HTMLInputElement>(null);
  useEffect(() => { if (nouveau) nom.current?.focus({ preventScroll: true }); }, [nouveau]);
  const valeurFin = (s: Scenario) => courbe(s).at(-1)!;
  const ecart = courbeAvant && valeurFin("probable") - courbeAvant.at(-1)!;

  // Ancien portefeuille saisi en un seul montant, sans le détail des cryptos
  const [montantLibre] = useState(type === "crypto" && !p.holdings?.length && p.montant > 0);

  return (
      <form className="panneau-contenu flex min-h-0 flex-1 flex-col" onSubmit={(e) => { e.preventDefault(); onEnregistrer(); }}>
        <div className="flex items-center gap-3 px-6 pb-3 pt-5 sm:px-8">
          <ColorDot color={couleur} onChange={(color) => onChange({ color })} />
          <input
            ref={nom} aria-label="Nom du placement" value={p.name} placeholder={type === "crypto" ? "Nom, ex. Crypto" : "Nom, ex. Bourse"} onChange={(e) => onChange({ name: e.target.value })}
            className="min-w-0 flex-1 rounded-md bg-transparent py-1 text-2xl font-semibold tracking-tight placeholder:text-muted-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          <Button type="button" variant="ghost" size="icon" aria-label="Fermer" onClick={onFermer} className="-mr-2 flex-shrink-0"><X className="h-5 w-5" /></Button>
        </div>

        <div className="min-h-0 flex-1 space-y-7 overflow-y-auto overscroll-contain px-6 pb-8 pt-1 sm:px-8">
          {nouveau && (
            <div role="group" aria-label="Type de placement" className="flex rounded-full bg-muted p-1">
              {TYPES.map((t) => (
                <button
                  key={t.type} type="button" aria-pressed={type === t.type} onClick={() => onType(t.type)}
                  className={`min-h-10 flex-1 rounded-full text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${type === t.type ? "bg-card shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
                >{t.label}</button>
              ))}
            </div>
          )}

          <div className="rounded-2xl bg-horizon px-5 py-4 text-white">
            <p className="text-sm text-horizon-soft">Ce placement dans {duree(years)}</p>
            <p className="mt-1 text-[2rem] font-semibold leading-tight tracking-tight">{fmtArrondi(valeurFin("probable"))}</p>
            <p className="mt-1 text-sm" aria-live="polite">
              {ecart === null ? "Il s'ajoutera à ta projection" : Math.abs(ecart) < 50 ? "Change un chiffre pour voir son effet" : `${ecart > 0 ? "+" : "−"} ${fmtArrondi(Math.abs(ecart))} par rapport à avant, en pointillés`}
            </p>
            <MiniCourbe apres={courbe("probable")} avant={modifie ? courbeAvant : null} />
          </div>

          {type === "crypto" ? (
            <>
              <Cryptos holdings={p.holdings ?? []} onChange={(holdings) => onChange({ holdings, montant: totalCrypto(holdings) })} />
              {montantLibre && !p.holdings?.length && <GrandMontant label="Montant total, sans détail" value={p.montant} onChange={(montant) => onChange({ montant })} />}
              <GrandMontant label="J'ajoute chaque mois" value={p.mensuel} onChange={(mensuel) => onChange({ mensuel })} />
            </>
          ) : p.titres?.length ? (
            <>
              <Etfs titres={p.titres} onChange={(titres) => onChange({ titres, montant: totalTitres(titres) ?? p.montant })} />
              <GrandMontant label="J'ajoute chaque mois" value={p.mensuel} onChange={(mensuel) => onChange({ mensuel })} />
            </>
          ) : (
            <div>
              <div className="grid grid-cols-2 gap-5">
                <GrandMontant label="J'ai aujourd'hui" value={p.montant} onChange={(montant) => onChange({ montant })} />
                <GrandMontant label="J'ajoute chaque mois" value={p.mensuel} onChange={(mensuel) => onChange({ mensuel })} />
              </div>
              <button type="button" onClick={() => onChange({ titres: [{ symbole: ETFS[0].symbole, quantite: 0 }] })} className={`mt-3 ${LIEN}`}>Suivre le cours d&apos;un ETF</button>
            </div>
          )}

          <section>
            <TauxField
              label="Rendement par an" value={p.taux} onChange={(taux) => onChange({ taux })} presets={TAUX_PRESETS[type]}
              min={type === "crypto" ? -20 : 0} max={type === "crypto" ? 30 : 12} step={type === "crypto" ? 1 : 0.1}
            />
            {livretAPerime(p) && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-brand px-4 py-2 text-sm text-brand-foreground">
                <span className="font-medium">Le Livret A est à {fmtTaux(LIVRET_A.taux)} en ce moment.</span>
                <button type="button" onClick={() => onChange({ taux: LIVRET_A.taux })} className="min-h-9 rounded font-semibold underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-foreground">Utiliser ce taux</button>
              </div>
            )}
            <p className="mt-3 text-sm text-muted-foreground">
              {interets
                ? <>Entre {fmtArrondi(valeurFin("prudent"))} (à {fmtTaux(tauxScenario(p, "prudent"))}) et {fmtArrondi(valeurFin("optimiste"))} (à {fmtTaux(tauxScenario(p, "optimiste"))}) dans {duree(years)}</>
                : "Les intérêts sont désactivés sur ton graphique : ce taux n'y change rien pour l'instant."}
            </p>
          </section>

          <Changements placement={p} onChange={onChange} />

          <details className="group border-t pt-4">
            <summary className="flex min-h-10 cursor-pointer list-none items-center justify-between rounded font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
              Réglages avancés
              <ChevronDown className="h-5 w-5 text-muted-foreground transition-transform group-open:rotate-180" />
            </summary>
            <div className="space-y-5 pt-3">
              <div className="grid grid-cols-2 gap-4">
                <Champ label="Taux prudent (%)">{(id) => <OptionalNumberInput id={id} value={p.tauxPrudent} step={0.1} placeholder={auto(bas)} onChange={(v) => onChange({ tauxPrudent: v })} />}</Champ>
                <Champ label="Taux optimiste (%)">{(id) => <OptionalNumberInput id={id} value={p.tauxOptimiste} step={0.1} placeholder={auto(haut)} onChange={(v) => onChange({ tauxOptimiste: v })} />}</Champ>
              </div>
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium">Argent bloqué</p>
                  <p className="text-sm text-muted-foreground">Impossible à vendre rapidement, comme des actions non cotées.</p>
                </div>
                <Switch checked={!!p.bloque} onChange={(v) => onChange({ bloque: v || undefined })} aria-label="Argent bloqué" />
              </div>
              {onSupprimer && <BoutonSupprimer label="Supprimer ce placement" onSupprimer={onSupprimer} />}
            </div>
          </details>
        </div>

        <div className="border-t px-6 py-4 sm:px-8">
          {demandeAbandon ? <BarreAbandon onAbandonner={onAbandonner} onRester={onRester} /> : (
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={onFermer}>{modifie ? "Annuler" : "Fermer"}</Button>
              <Button type="submit" variant="accent" disabled={!modifie && !nouveau} className="px-6">{nouveau ? "Ajouter" : "Enregistrer"}</Button>
            </div>
          )}
        </div>
      </form>
  );
}
