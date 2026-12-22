"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Button } from "@/components/ui/button";
import { BarreAbandon, NumberInput } from "@/components/champs";
import { deMois, fmt, fmtEcart, moisSeul, ymLabel } from "@/lib/format";
import { currentYM, monthsBetween } from "@/lib/immobilier";
import { type Cagnotte, type Releve, ajouterReleve, creerReleve, getCurrentValeur, relevePrecedent, totalReleve } from "@/lib/placements";

function Infobulle({ active, payload }: any) {
  const p = active && payload?.[0]?.payload;
  if (!p) return null;
  return (
    <div className="rounded-xl bg-white px-4 py-3 text-sm text-[#10243A] shadow-xl">
      <p className="first-letter:uppercase">{ymLabel(p.mois)}</p>
      <p className="font-semibold">{fmt(p.total)}</p>
    </div>
  );
}

// Patrimoine net réellement relevé, mois après mois. `clair` : posé sur le fond de la page.
export function Parcours({ historique, masques, clair }: { historique: Releve[]; masques: number[]; clair?: boolean }) {
  const debut = historique[0].mois;
  const data = historique.map((r) => ({ mois: r.mois, x: monthsBetween(debut, r.mois), total: totalReleve(r, masques) }));
  const couleur = clair ? "hsl(var(--accent-strong))" : "#F7C325";
  const fin = data[data.length - 1];
  return (
    <div role="img" aria-label={`De ${fmt(data[0].total)} en ${ymLabel(debut)} à ${fmt(fin.total)} en ${ymLabel(fin.mois)}`}>
      <div className={clair ? "h-[180px]" : "h-[120px]"}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 8, right: 6, left: 6, bottom: 8 }}>
            <XAxis dataKey="x" type="number" domain={["dataMin", "dataMax"]} hide />
            <YAxis hide domain={["auto", "auto"]} />
            <Tooltip content={<Infobulle />} cursor={{ stroke: couleur, strokeOpacity: 0.5 }} />
            <Area dataKey="total" type="linear" stroke={couleur} strokeWidth={3} fill="none" dot={{ r: 4, fill: couleur, strokeWidth: 0, fillOpacity: 1 }} isAnimationActive={false} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <div className={`mt-2 flex justify-between text-sm ${clair ? "text-muted-foreground" : "text-horizon-soft"}`}>
        
        {[data[0], fin].map((p, i) => (
          <span key={p.mois} className={i ? "text-right" : ""}><span className="block first-letter:uppercase">{ymLabel(p.mois)}</span>{fmt(p.total)}</span>
        ))}
      
      </div>
    </div>
  );
}

export function MiseAJour({ cagnottes, historique, couleur, onFermer, onEnregistrer }: {
  cagnottes: Cagnotte[];
  historique: Releve[];
  couleur: (c: Cagnotte, i: number) => string;
  onFermer: () => void;
  onEnregistrer: (montants: Record<number, number>, mois: string) => void;
}) {
  const page = useRef<HTMLFormElement>(null);
  useEffect(() => { page.current?.focus({ preventScroll: true }); }, []);
  const [mois] = useState(currentYM());
  const [montants, setMontants] = useState<Record<number, number>>({});
  const [demande, setDemande] = useState(false);
  const [depart] = useState(() => Object.fromEntries(cagnottes.map((c) => [c.id, getCurrentValeur(c)])));

  const precedent = relevePrecedent(historique, mois);
  // Sans relevé précédent, on compare à ce que l'outil affichait en arrivant
  const avant = (id: number): number | undefined => (precedent ? precedent.valeurs[id] : depart[id]);
  const aJour = cagnottes.map((c) => (c.id in montants ? { ...c, montant: montants[c.id] } : c));
  const masques = cagnottes.filter((c) => c.visible === false).map((c) => c.id);
  const complet = ajouterReleve(historique, creerReleve(aJour, mois));
  const comptes = aJour.filter((c) => c.visible !== false);
  const total = comptes.reduce((s, c) => s + getCurrentValeur(c), 0);
  const totalAvant = precedent ? totalReleve(precedent, masques) : comptes.reduce((s, c) => s + (depart[c.id] ?? 0), 0);

  const quitter = () => (Object.keys(montants).length && !demande ? setDemande(true) : onFermer());

  return (
    <form
      ref={page} tabIndex={-1}
      onSubmit={(e) => { e.preventDefault(); onEnregistrer(montants, mois); }}
      onKeyDown={(e) => { if (e.key === "Escape") quitter(); }}
      className="mx-auto max-w-[880px] pb-10 focus:outline-none"
    >
      <Button type="button" variant="secondary" size="icon" aria-label="Revenir à mon patrimoine" onClick={quitter}><ArrowLeft className="h-5 w-5" /></Button>
      <h1 className="mt-6 text-3xl font-semibold tracking-tight">Mise à jour {deMois(mois)}</h1>
      <p className="mt-2 max-w-[60ch] text-muted-foreground">Ouvre tes comptes et recopie les montants. L&apos;immobilier et les cours crypto se mettent à jour tout seuls.</p>

      <div className="mt-8 rounded-3xl bg-card px-4 py-2 sm:px-7">
        <table className="w-full">
          <thead className="text-sm text-muted-foreground">
            <tr className="border-b">
              <th scope="col" className="py-4 text-left font-medium">Placement</th>
              <th scope="col" className="hidden py-4 text-right font-medium sm:table-cell">{precedent ? <span className="inline-block first-letter:uppercase">{ymLabel(precedent.mois)}</span> : "Avant"}</th>
              <th scope="col" className="py-4 text-right font-medium">Aujourd&apos;hui</th>
              <th scope="col" className="hidden py-4 text-right font-medium sm:table-cell">Écart</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {aJour.map((c, i) => {
              const valeur = getCurrentValeur(c);
              const ancien = avant(c.id);
              const ecart = ancien === undefined ? null : valeur - ancien;
              const auto = c.type === "immobilier" ? "Suit ton prêt" : c.type === "crypto" && c.holdings?.length ? "Cours en direct" : null;
              const ecartTexte = ecart === null ? "Nouveau" : fmtEcart(ecart);
              const ecartStyle = ecart !== null && Math.round(ecart) < 0 ? "text-negative" : "";
              return (
                <tr key={c.id}>
                  <th scope="row" className="py-4 pr-3 text-left font-semibold">
                    <span className="flex items-center gap-3">
                      <span className="h-3 w-3 flex-shrink-0 rounded-full" style={{ background: couleur(c, i) }} />
                      <span className="min-w-0">
                        {c.name}
                        {(auto || c.visible === false) && <span className="block text-sm font-normal text-muted-foreground">{[auto, c.visible === false && "Non compté dans le total"].filter(Boolean).join(", ")}</span>}
                        <span className={`block text-sm font-normal sm:hidden ${ecartStyle || "text-muted-foreground"}`}>{ecartTexte}</span>
                      </span>
                    </span>
                  </th>
                  <td className="hidden whitespace-nowrap py-4 text-right text-muted-foreground sm:table-cell">{ancien === undefined ? "—" : fmt(ancien)}</td>
                  <td className="whitespace-nowrap py-4 text-right">
                    {auto ? <span className="pr-3 text-lg font-semibold">{fmt(valeur)}</span> : (
                      <span className="inline-flex items-center gap-1.5">
                        <NumberInput
                          aria-label={`${c.name} aujourd'hui, en euros`} value={c.montant} step="any"
                          onFocus={(e: React.FocusEvent<HTMLInputElement>) => e.target.select()}
                          onChange={(v) => setMontants((m) => ({ ...m, [c.id]: v }))}
                          className="h-12 w-32 text-right text-lg font-semibold"
                        />
                        €
                      </span>
                    )}
                  </td>
                  <td className={`hidden whitespace-nowrap py-4 pl-3 text-right font-semibold sm:table-cell ${ecartStyle}`}>{ecartTexte}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <section aria-label="Total" className="mt-8 grid items-end gap-8 rounded-[28px] bg-horizon px-6 py-7 text-white sm:grid-cols-2 sm:px-8">
        <div>
          <p className="font-medium text-horizon-soft">Net aujourd&apos;hui</p>
          <p className="mt-2 whitespace-nowrap text-[2.75rem] font-semibold leading-none tracking-tight">{fmt(total)}</p>
          <p className="mt-3">{fmtEcart(total - totalAvant)} {precedent ? `depuis ${moisSeul(precedent.mois)}` : "avec cette mise à jour"}</p>
        </div>
        {complet.length > 1
          ? <Parcours historique={complet} masques={masques} />
          : <p className="text-sm text-horizon-soft">C&apos;est ton premier relevé. Dès le mois prochain, tu verras ici ton vrai parcours, mois après mois.</p>}
      </section>

      <div className="mt-8">
        {demande ? <BarreAbandon onAbandonner={onFermer} onRester={() => setDemande(false)} /> : (
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={quitter}>Plus tard</Button>
            <Button type="submit" variant="accent" className="px-6">Enregistrer {moisSeul(mois)}</Button>
          </div>
        )}
      </div>
    </form>
  );
}
