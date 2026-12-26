"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ChevronDown } from "lucide-react";
import { Area, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { GrapheTactile } from "@/components/graphe-tactile";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { BarreAbandon, BoutonSupprimer, Champ, NumberInput, OptionalNumberInput, TauxField } from "@/components/champs";
import { fmtArrondi } from "@/components/horizon";
import { duree, fmt, fmtTaux, ymLabel } from "@/lib/format";
import { capitalEmprunte, currentYM, empruntAuto, estImmoComplet, monthsBetween, resumeImmo, simulerPret } from "@/lib/immobilier";
import { type Cagnotte, TAUX_PRESETS, getCurrentValeur } from "@/lib/placements";
import { bornesAuto } from "@/lib/scenarios";

const nombre = (n: number) => Math.round(n).toLocaleString("fr-FR");

function Bloc({ titre, aide, premier, children }: { titre: string; aide?: string; premier?: boolean; children: React.ReactNode }) {
  return (
    <section className={premier ? "order-first" : ""}>
      <h2 className="text-lg font-semibold tracking-tight">{titre}</h2>
      {aide && <p className="mt-1 max-w-[62ch] text-sm text-muted-foreground">{aide}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

// Informations saisies une fois : résumées sur une ligne, dépliées à la demande
function Repli({ titre, resume, ouvert, children }: { titre: string; resume: string; ouvert?: boolean; children: React.ReactNode }) {
  const [initial] = useState(ouvert);
  return (
    <details open={initial} className="group border-b last:border-b-0">
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-4 rounded py-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
        <span className="w-24 flex-shrink-0 font-semibold">{titre}</span>
        <span className="min-w-0 flex-1 text-sm text-muted-foreground">{resume}</span>
        <ChevronDown className="h-5 w-5 flex-shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
      </summary>
      <div className="pb-6 pt-2">{children}</div>
    </details>
  );
}

function Ligne({ label, value, negative }: { label: string; value: string; negative?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className="text-sm text-horizon-soft">{label}</dt>
      <dd className={`whitespace-nowrap text-right font-semibold ${negative ? "text-[#FFB4A8]" : ""}`}>{value}</dd>
    </div>
  );
}

function Infobulle({ active, payload }: any) {
  const p = active && payload?.[0]?.payload;
  if (!p) return null;
  return (
    <div className="rounded-xl bg-white px-4 py-3 text-sm text-[#10243A] shadow-xl">
      <p className="mb-1.5 font-semibold">{p.annee}</p>
      {([["Valeur", p.valeur], ["Dette", p.dette], ["À moi", p.valeur - p.dette]] as const).map(([nom, v]) => (
        <p key={nom} className="flex justify-between gap-6"><span>{nom}</span><span className="font-semibold">{fmtArrondi(v)}</span></p>
      ))}
    </div>
  );
}

export function FicheImmo({
  bien: b, nouveau, modifie, years, constants, unite, demandeAbandon,
  onChange, onFermer, onAbandonner, onRester, onEnregistrer, onSupprimer,
}: {
  bien: Cagnotte;
  nouveau: boolean;
  modifie: boolean;
  years: number;
  constants: boolean;
  unite: (n: number, mois: number) => number;
  demandeAbandon: boolean;
  onChange: (patch: Partial<Cagnotte>) => void;
  onFermer: () => void;
  onAbandonner: () => void;
  onRester: () => void;
  onEnregistrer: () => void;
  onSupprimer?: () => void;
}) {
  // Le clavier et les lecteurs d'écran arrivent sur la fiche dès son ouverture
  const page = useRef<HTMLFormElement>(null);
  useEffect(() => { if (!nouveau) page.current?.focus({ preventScroll: true }); }, [nouveau]);
  const r = resumeImmo(b);
  const net = estImmoComplet(b) ? r.valeurNette : getCurrentValeur(b);
  const anneeDepart = Number(currentYM().slice(0, 4));

  const courbe = useMemo(() => {
    const ecoules = Math.max(0, monthsBetween(b.dateAchat || currentYM(), currentYM()));
    const { soldes } = simulerPret(b, ecoules + years * 12);
    return Array.from({ length: years + 1 }, (_, a) => {
      const valeur = unite(r.valeur * Math.pow(1 + b.taux / 100, a), a * 12);
      const dette = unite(soldes[ecoules + a * 12], a * 12);
      return { annee: anneeDepart + a, valeur, dette, amoi: [dette, valeur] };
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [b, years, constants]);
  const fin = courbe[courbe.length - 1];

  const [bas, haut] = bornesAuto(b);
  const auto = (n: number) => `Auto : ${n.toLocaleString("fr-FR", { maximumFractionDigits: 1 })}`;
  const grand = "h-12 text-lg font-semibold";
  const grille = "grid gap-4 sm:grid-cols-2";

  return (
    <form
      ref={page} tabIndex={-1}
      onSubmit={(e) => { e.preventDefault(); onEnregistrer(); }}
      onKeyDown={(e) => { if (e.key === "Escape") onFermer(); }}
      className="focus:outline-none"
    >
      <div className="sticky top-0 z-20 -mx-4 mb-6 flex flex-wrap items-center gap-3 bg-background px-4 py-3 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
        <Button type="button" variant="secondary" size="icon" aria-label="Revenir à mon patrimoine" onClick={onFermer} className="flex-shrink-0"><ArrowLeft className="h-5 w-5" /></Button>
        <input
          aria-label="Nom du bien" value={b.name} placeholder="Nom, ex. Résidence principale" autoFocus={nouveau} onChange={(e) => onChange({ name: e.target.value })}
          className="min-w-0 flex-1 rounded-md bg-transparent px-1 py-1 text-2xl font-semibold tracking-tight placeholder:text-muted-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
        {demandeAbandon ? <BarreAbandon onAbandonner={onAbandonner} onRester={onRester} /> : (
          <div className="flex gap-2">
            {modifie && <Button type="button" variant="ghost" onClick={onFermer}>Annuler</Button>}
            <Button type="submit" variant="accent" disabled={!modifie && !nouveau} className="px-6">{nouveau ? "Ajouter" : "Enregistrer"}</Button>
          </div>
        )}
      </div>

      <div className="grid items-start gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,460px)]">
        <aside aria-label="Résumé du bien" className="overflow-hidden rounded-[28px] bg-horizon text-white lg:sticky lg:top-20 lg:order-2">
          <div className="px-6 pt-7 sm:px-8">
            <p className="font-medium text-horizon-soft">Valeur nette aujourd&apos;hui</p>
            <p className="mt-2 whitespace-nowrap text-[2.75rem] font-semibold leading-none tracking-tight" aria-live="polite">{fmt(net)}</p>
            <p className="mt-3 text-sm text-horizon-soft">Valeur du bien moins ce que tu dois, avant impôts et frais de vente</p>
          </div>
          <GrapheTactile className="mt-5 h-[220px]">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={courbe} margin={{ top: 8, right: 0, left: 0, bottom: 0 }}>
                <XAxis
                  dataKey="annee" type="number" domain={[anneeDepart, anneeDepart + years]} tickLine={false} axisLine={false} height={28}
                  ticks={[1, 2, 3].map((k) => anneeDepart + Math.round(years * k / 4)).filter((t, i, l) => l.indexOf(t) === i && t > anneeDepart)}
                  tick={{ fill: "#A9C7D3", fontSize: 13 }}
                />
                <YAxis hide domain={[0, "dataMax"]} />
                <Tooltip content={<Infobulle />} cursor={{ stroke: "#FFFFFF", strokeOpacity: 0.5 }} />
                <Area dataKey="amoi" type="monotone" fill="#5CC3D6" fillOpacity={0.35} stroke="none" activeDot={false} isAnimationActive={false} />
                <Line dataKey="valeur" type="monotone" stroke="#F7C325" strokeWidth={3} dot={false} isAnimationActive={false} />
                <Line dataKey="dette" type="monotone" stroke="#FFFFFF" strokeWidth={2} dot={false} isAnimationActive={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </GrapheTactile>
          <div className="flex flex-wrap gap-x-5 gap-y-1 px-6 pt-3 text-sm sm:px-8">
            {[["#F7C325", "Valeur"], ["#FFFFFF", "Dette"], ["#28657A", "À moi"]].map(([c, nom]) => (
              <span key={nom} className="inline-flex items-center gap-2"><span className="h-2.5 w-4 rounded-sm" style={{ background: c }} />{nom}</span>
            ))}
          </div>
          <dl className="space-y-3 px-6 pb-7 pt-6 sm:px-8">
            <Ligne label="Valeur du bien" value={fmt(r.valeur)} />
            <Ligne label="Capital restant dû" value={fmt(r.solde)} />
            {r.solde > 0 && <Ligne label={r.reprise ? `Mensualité à la reprise, ${ymLabel(r.reprise)}` : "Mensualité, assurance incluse"} value={fmt(r.mensualite)} />}
            {r.finPret && <Ligne label="Fin du prêt" value={ymLabel(r.finPret)} />}
            {r.tresorerie !== null && <Ligne label={r.reprise ? "Chaque mois après la reprise, avant impôt" : "Chaque mois, avant impôt"} value={`${r.tresorerie < 0 ? "−" : "+"} ${fmt(Math.abs(r.tresorerie))}`} negative={r.tresorerie < 0} />}
            <Ligne label={`À moi dans ${duree(years)}${constants ? ", en euros d'aujourd'hui" : ""}`} value={fmtArrondi(fin.valeur - fin.dette)} />
          </dl>
        </aside>

        <div className="flex min-w-0 flex-col gap-10 lg:order-1">
          <Bloc titre="Ce qu'il vaut" aide="Sans estimation, la valeur part du prix d'achat et suit l'évolution choisie.">
            <div className={grille}>
              <Champ label="Estimation du bien (€)">{(id) => <OptionalNumberInput id={id} className={grand} value={b.valeurActuelle} min={0} step="any" placeholder={`Calculée : ${nombre(r.valeur)}`} onChange={(v) => onChange({ valeurActuelle: v, valeurDate: v === undefined ? undefined : b.valeurDate ?? currentYM() })} />}</Champ>
              <Champ label="Estimé en">{(id) => <Input id={id} className="h-12" type="month" disabled={b.valeurActuelle === undefined} min={b.dateAchat} max={currentYM()} value={b.valeurDate ?? ""} onChange={(e) => onChange({ valeurDate: e.target.value || undefined })} />}</Champ>
            </div>
            <div className="mt-6">
              <TauxField label="Évolution du prix par an" value={b.taux} onChange={(taux) => onChange({ taux })} presets={TAUX_PRESETS.immobilier} min={-3} max={5} />
            </div>
          </Bloc>

          <Bloc titre="Ce que je dois" aide="Recopie le capital restant dû de ton échéancier. Sans lui, il est calculé à partir du prêt.">
            <div className={grille}>
              <Champ label="Capital restant dû (€)">{(id) => <OptionalNumberInput id={id} className={grand} value={b.capitalRestant} min={0} step="any" placeholder={`Calculé : ${nombre(r.solde)}`} onChange={(v) => onChange({ capitalRestant: v, capitalRestantDate: v === undefined ? undefined : b.capitalRestantDate ?? currentYM() })} />}</Champ>
              <Champ label="Relevé en">{(id) => <Input id={id} className="h-12" type="month" disabled={b.capitalRestant === undefined} min={b.dateAchat} max={currentYM()} value={b.capitalRestantDate ?? ""} onChange={(e) => onChange({ capitalRestantDate: e.target.value || undefined })} />}</Champ>
            </div>
          </Bloc>

          <Bloc titre="Ce qu'il me rapporte" aide="À remplir si tu le loues. Charges : copropriété, taxe foncière, assurance, gestion, ramenées au mois.">
            <div className={grille}>
              <Champ label="Loyer perçu (€ par mois)">{(id) => <OptionalNumberInput id={id} className={grand} value={b.loyerMensuel} min={0} step="any" placeholder="0" onChange={(v) => onChange({ loyerMensuel: v })} />}</Champ>
              <Champ label="Charges (€ par mois)">{(id) => <OptionalNumberInput id={id} className={grand} value={b.chargesMensuelles} min={0} step="any" placeholder="0" onChange={(v) => onChange({ chargesMensuelles: v })} />}</Champ>
            </div>
          </Bloc>

          <Bloc titre={nouveau ? "L'achat et le prêt" : "Rempli une fois pour toutes"} premier={nouveau}>
            <Repli
              titre="Achat" ouvert={nouveau || !b.prixBien}
              resume={b.prixBien ? `${b.dateAchat ? ymLabel(b.dateAchat) + ", " : ""}${nombre(b.prixBien)} €, frais ${nombre(b.fraisAchat ?? 0)} €, apport ${nombre(b.montant)} €` : "À remplir"}
            >
              <div className={grille}>
                <Champ label="Date d'achat">{(id) => <Input id={id} type="month" value={b.dateAchat ?? ""} max={currentYM()} onChange={(e) => onChange({ dateAchat: e.target.value || undefined })} />}</Champ>
                <Champ label="Prix hors frais (€)">{(id) => <NumberInput id={id} value={b.prixBien ?? 0} min={0} step="any" onChange={(v) => onChange({ prixBien: v })} />}</Champ>
                <Champ label="Frais d'achat (€)">{(id) => <OptionalNumberInput id={id} value={b.fraisAchat} min={0} step="any" placeholder="0" onChange={(v) => onChange({ fraisAchat: v })} />}</Champ>
                <Champ label="Apport (€)">{(id) => <NumberInput id={id} value={b.montant} step="any" onChange={(v) => onChange({ montant: v })} />}</Champ>
              </div>
              <p className="mt-3 text-sm text-muted-foreground">Frais : notaire, agence, courtier, garantie. Ils ne font pas partie de la valeur du bien.</p>
            </Repli>
            <Repli
              titre="Prêt" ouvert={nouveau || b.tauxPret === undefined}
              resume={`${nombre(capitalEmprunte(b))} € sur ${duree(b.dureePret ?? 0)} à ${fmtTaux(b.tauxPret ?? 0)}${b.assuranceMensuelle ? `, assurance ${fmt(b.assuranceMensuelle)} par mois` : ""}`}
            >
              <div className={grille}>
                <Champ label="Montant emprunté (€)">{(id) => <OptionalNumberInput id={id} value={b.montantEmprunte} min={0} step="any" placeholder={`Auto : ${nombre(empruntAuto(b))}`} onChange={(v) => onChange({ montantEmprunte: v })} />}</Champ>
                <Champ label="Durée (ans)">{(id) => <NumberInput id={id} value={b.dureePret ?? 0} min={0} max={30} step="any" onChange={(v) => onChange({ dureePret: v })} />}</Champ>
                <Champ label="Taux hors assurance (%)">{(id) => <NumberInput id={id} value={b.tauxPret ?? 0} min={0} step="any" onChange={(v) => onChange({ tauxPret: v })} />}</Champ>
                <Champ label="Assurance (€ par mois)">{(id) => <OptionalNumberInput id={id} value={b.assuranceMensuelle} min={0} step="any" placeholder="0" onChange={(v) => onChange({ assuranceMensuelle: v })} />}</Champ>
              </div>
            </Repli>
            <Repli titre="Pause" resume={b.pauseDebut && b.pauseFin ? `De ${ymLabel(b.pauseDebut)} à ${ymLabel(b.pauseFin)}` : "Aucune pause de remboursement"}>
              <div className={grille}>
                <Champ label="Début de pause">{(id) => <Input id={id} type="month" value={b.pauseDebut ?? ""} onChange={(e) => onChange({ pauseDebut: e.target.value || undefined })} />}</Champ>
                <Champ label="Reprise">{(id) => <Input id={id} type="month" value={b.pauseFin ?? ""} onChange={(e) => onChange({ pauseFin: e.target.value || undefined })} />}</Champ>
              </div>
              <p className="mt-3 text-sm text-muted-foreground">Les intérêts s&apos;ajoutent au capital, la fin du prêt recule et la mensualité est recalculée à la reprise.</p>
            </Repli>
            <Repli titre="Fourchette" resume={`Prix entre ${fmtTaux(b.tauxPrudent ?? bas)} et ${fmtTaux(b.tauxOptimiste ?? haut)} par an`}>
              <div className={grille}>
                <Champ label="Taux prudent (%)">{(id) => <OptionalNumberInput id={id} value={b.tauxPrudent} step={0.1} placeholder={auto(bas)} onChange={(v) => onChange({ tauxPrudent: v })} />}</Champ>
                <Champ label="Taux optimiste (%)">{(id) => <OptionalNumberInput id={id} value={b.tauxOptimiste} step={0.1} placeholder={auto(haut)} onChange={(v) => onChange({ tauxOptimiste: v })} />}</Champ>
              </div>
            </Repli>
          </Bloc>

          {onSupprimer && <div><BoutonSupprimer label="Supprimer ce bien" onSupprimer={onSupprimer} /></div>}
        </div>
      </div>
    </form>
  );
}
