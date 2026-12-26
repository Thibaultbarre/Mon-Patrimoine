"use client";

import { useState, useMemo, useEffect, useLayoutEffect, useRef } from "react";
import { BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ReferenceLine, ResponsiveContainer } from "recharts";
import { Plus, Sun, Moon, GripVertical, LogOut } from "lucide-react";
import { useClerk } from "@clerk/nextjs";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { ColorDot } from "@/components/champs";
import { ChargementHorizon, ChargementPlacements } from "@/components/chargement";
import { FicheImmo } from "@/components/fiche-immo";
import { GrapheTactile } from "@/components/graphe-tactile";
import { Retraite, type RevenuRetraite } from "@/components/retraite";
import { AGES_RETRAITE, apportsApres, estPlacable, loyerNet, moisAvantAge } from "@/lib/retraite";
import { Horizon, fmtArrondi, type PointHorizon } from "@/components/horizon";
import { DUREE_PANNEAU, PanneauLateral, PanneauPlacement } from "@/components/panneau-placement";
import { RECORD_BTC, fetchCryptoPrices } from "@/lib/cryptos";
import { appliquerCours, fetchCours, totalTitres } from "@/lib/etf";
import { MONTHS_FR, fmt, fmtShort, fmtTaux } from "@/lib/format";
import { currentYM, shiftYM } from "@/lib/immobilier";
import {
  type Cagnotte, type TypePlacement, LIVRET_A, auRecordBtc, empreinte, finaliser,
  getCurrentMensuel, getCurrentValeur, nouveauPlacement, projectCagnotte, totalCrypto,
} from "@/lib/placements";
import { enEurosConstants, estBloque, type Scenario } from "@/lib/scenarios";

const PALETTE = ["#6366f1","#10b981","#f59e0b","#ec4899","#3b82f6","#8b5cf6","#14b8a6","#f97316"];
function getColor(c: { color?: string }, idx: number): string {
  return c.color ?? PALETTE[idx % PALETTE.length];
}
const MAX_YEARS = 60;
const ETAPES = [5, 10, 20, 30];
const DEFAULT_CAGNOTTES: Cagnotte[] = [
  { id: 1, name: "Bourse", montant: 10000, mensuel: 300, taux: 7 },
  { id: 2, name: "Livret A", montant: 5000, mensuel: 100, taux: LIVRET_A.taux },
];

function monthLabel(monthIndex: number, startYear: number, startMonth: number = 0): string {
  const total = startMonth + monthIndex;
  const year = startYear + Math.floor(total / 12);
  const month = total % 12;
  return `${MONTHS_FR[month]} ${year}`;
}

function CustomTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border bg-card p-3 shadow-lg text-sm min-w-[200px]">
      <p className="font-semibold text-foreground mb-2 capitalize">{label}</p>
      {payload.map((entry: any) => (
        <div key={entry.name} className="flex items-center justify-between gap-4 py-0.5">
          <div className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-sm" style={{ background: entry.fill }} />
            <span className="text-muted-foreground text-xs">{entry.name}</span>
          </div>
          <span className="text-xs font-medium">{fmt(entry.value)}</span>
        </div>
      ))}
      <Separator className="my-1.5" />
      <div className="flex items-center justify-between gap-4">
        <span className="text-xs text-muted-foreground font-medium">Total</span>
        <span className="text-xs font-bold">{fmt(payload.reduce((s: number, e: any) => s + e.value, 0))}</span>
      </div>
    </div>
  );
}

function MensuelTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  const data = payload[0]?.payload;
  return (
    <div className="rounded-lg border bg-card p-3 shadow-lg text-sm min-w-[160px]">
      <p className="font-semibold text-foreground mb-1 capitalize">{label}</p>
      <p className="text-foreground font-bold">{fmt(data.total)}<span className="text-xs font-normal text-muted-foreground">/mois</span></p>
      {data.changeLabel && (
        <p className="text-xs text-primary mt-1.5 font-medium">↑ {data.changeLabel}</p>
      )}
    </div>
  );
}

function LogoutButton() {
  const { signOut } = useClerk();
  return (
    <Button variant="ghost" size="icon" onClick={() => signOut({ redirectUrl: "/sign-in" })} aria-label="Se déconnecter">
      <LogOut className="h-4 w-4" />
    </Button>
  );
}

interface SavedState {
  cagnottes: Cagnotte[]; years: number; nextId: number; dark: boolean;
  enableInterest: boolean; enableSavings: boolean;
  constants: boolean; btcRecord: boolean; activeChart: "projection" | "mensuel";
  naissance: string; ageRetraite: number; retrait: number;
}

const DEFAULT_STATE: SavedState = {
  cagnottes: DEFAULT_CAGNOTTES, years: 20, nextId: 10, dark: false,
  enableInterest: true, enableSavings: true,
  constants: true, btcRecord: false, activeChart: "projection",
  naissance: "", ageRetraite: 65, retrait: 4,
};

// Empreinte de ce que l'utilisateur a saisi. Les cours (crypto, ETF) n'en font pas partie : leur actualisation
// automatique ne doit pas déclencher d'enregistrement.
function saveKey(s: SavedState): string {
  return JSON.stringify([
    s.cagnottes.map((c) => c.type === "crypto" && c.holdings?.length
      ? { ...c, montant: 0, holdings: c.holdings.map(({ id, quantity }) => ({ id, quantity })) }
      : c.titres?.length
        ? { ...c, montant: 0, titres: c.titres.map(({ symbole, quantite }) => ({ symbole, quantite })) }
        : c),
    s.years, s.nextId, s.dark, s.enableInterest, s.enableSavings,
    s.constants, s.btcRecord, s.activeChart,
    s.naissance, s.ageRetraite, s.retrait,
  ]);
}

export default function Dashboard() {
  const [loaded, setLoaded] = useState(false);
  const [cagnottes, setCagnottes] = useState<Cagnotte[]>(DEFAULT_CAGNOTTES);
  const [years, setYears] = useState(20);
  const [nextId, setNextId] = useState(10);
  // Placement ouvert : le brouillon alimente le graphique, mais rien n'est enregistré avant la validation.
  const [edition, setEdition] = useState<{ original: Cagnotte | null; draft: Cagnotte } | null>(null);
  const [suite, setSuite] = useState<(() => void) | null>(null); // à faire si on abandonne le brouillon
  const [fermeture, setFermeture] = useState(false); // le panneau glisse vers la sortie, puis le brouillon disparaît
  const minuterie = useRef<ReturnType<typeof setTimeout> | null>(null);
  const defilement = useRef(0); // position dans la page avant d'ouvrir une fiche pleine page
  const [dark, setDark] = useState(false);
  const [activeChart, setActiveChart] = useState<"projection" | "mensuel">("projection");
  const [enableInterest, setEnableInterest] = useState(true);
  const [enableSavings, setEnableSavings] = useState(true);
  const [constants, setConstants] = useState(true);
  const [btcRecord, setBtcRecord] = useState(false);
  const [naissance, setNaissance] = useState("");
  const [ageRetraite, setAgeRetraite] = useState(65);
  const [retrait, setRetrait] = useState(4);
  const dragSrcRef = useRef<number | null>(null);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [dragOverIdx, setDragOverIdx] = useState<number | null>(null);

  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const current: SavedState = { cagnottes, years, nextId, dark, enableInterest, enableSavings, constants, btcRecord, activeChart, naissance, ageRetraite, retrait };
  const currentRef = useRef(current);
  currentRef.current = current;
  const savedKeyRef = useRef(saveKey(DEFAULT_STATE)); // dernier état connu de la base
  const versionRef = useRef<string | null>(null);     // updated_at correspondant
  const savingRef = useRef(false);

  // Charge la base. Sauf si `force`, ne remplace jamais une modification pas encore enregistrée.
  async function load(force = false): Promise<boolean> {
    try {
      const res = await fetch("/api/data", { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      const { data, updatedAt } = await res.json();
      if (!force && (savingRef.current || saveKey(currentRef.current) !== savedKeyRef.current)) return true;
      const next: SavedState = { ...DEFAULT_STATE, ...(data ?? {}) };
      versionRef.current = updatedAt;
      savedKeyRef.current = saveKey(next);
      currentRef.current = next;
      setCagnottes(next.cagnottes);
      setYears(next.years);
      setNextId(next.nextId);
      setDark(next.dark);
      setEnableInterest(next.enableInterest);
      setEnableSavings(next.enableSavings);
      setConstants(next.constants);
      setBtcRecord(next.btcRecord);
      setActiveChart(next.activeChart);
      setNaissance(next.naissance);
      setAgeRetraite(next.ageRetraite);
      setRetrait(next.retrait);
      setLoaded(true);
      return true;
    } catch {
      return false;
    }
  }

  // Enregistre un état à la fois ; les modifications faites entre-temps partent à la suite.
  async function save() {
    if (savingRef.current) return;
    savingRef.current = true;
    try {
      while (saveKey(currentRef.current) !== savedKeyRef.current) {
        const snapshot = currentRef.current;
        const res = await fetch("/api/data", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ data: snapshot, baseUpdatedAt: versionRef.current }),
        });
        if (res.status === 409) {
          const ok = await load(true);
          setSyncMessage(ok
            ? "Tes données avaient changé sur une autre page. La version la plus récente est affichée : refais ta dernière modification."
            : "Tes données ont changé sur une autre page. Recharge celle-ci.");
          return;
        }
        if (!res.ok) throw new Error(String(res.status));
        versionRef.current = (await res.json()).updatedAt;
        savedKeyRef.current = saveKey(snapshot);
        setSyncMessage(null);
      }
    } catch {
      setSyncMessage("La dernière modification n'a pas pu être enregistrée. Vérifie ta connexion.");
    } finally {
      savingRef.current = false;
    }
  }

  // Chargement initial, puis à chaque retour sur la page
  useEffect(() => {
    load().then((ok) => { if (!ok) setSyncMessage("Impossible de charger tes données. Recharge la page."); });
    const onVisible = () => { if (document.visibilityState === "visible") load(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (loaded) save();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cagnottes, years, nextId, dark, enableInterest, enableSavings, constants, btcRecord, activeChart, naissance, ageRetraite, retrait, loaded]);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
  }, [dark]);

  // Simulation « Bitcoin à son record » : elle ne change que l'affichage, jamais les montants enregistrés
  const [recordBtc, setRecordBtc] = useState(RECORD_BTC);
  const simuler = (c: Cagnotte) => (btcRecord ? auRecordBtc(c, recordBtc) : c);

  // Auto-refresh crypto prices: once data is loaded, then every 60s
  const cagnottesRef = useRef(cagnottes);
  useEffect(() => { cagnottesRef.current = cagnottes; }, [cagnottes]);
  useEffect(() => {
    if (!loaded) return;
    async function refreshCrypto() {
      const current = cagnottesRef.current;
      const cryptos = current.filter((c) => c.type === "crypto" && c.holdings?.length);
      if (!cryptos.length) return;
      const allIds = [...new Set(cryptos.flatMap((c) => c.holdings!.map((h) => h.id)))];
      try {
        const data = await fetchCryptoPrices(allIds);
        if (data.bitcoin?.ath) setRecordBtc(data.bitcoin.ath);
        const actualiser = (c: Cagnotte): Cagnotte => {
          if (c.type !== "crypto" || !c.holdings?.length) return c;
          const holdings = c.holdings.map((h) => ({
            ...h,
            price: data[h.id]?.price ?? h.price,
            image: h.image ?? data[h.id]?.image,
          }));
          const total = totalCrypto(holdings);
          return { ...c, holdings, montant: total > 0 ? total : c.montant };
        };
        setCagnottes((prev) => prev.map(actualiser));
        // Même cours des deux côtés, pour que l'écart affiché vienne seulement de la saisie
        setEdition((e) => e && { original: e.original && actualiser(e.original), draft: actualiser(e.draft) });
      } catch {}
    }
    refreshCrypto();
    const id = setInterval(refreshCrypto, 60_000);
    return () => clearInterval(id);
  }, [loaded]);

  // Cours des ETF : au chargement, puis toutes les 5 minutes
  useEffect(() => {
    if (!loaded) return;
    async function refreshEtf() {
      const symboles = [...new Set(cagnottesRef.current.flatMap((c) => (c.titres ?? []).map((t) => t.symbole)))];
      if (!symboles.length) return;
      try {
        const cours = await fetchCours(symboles);
        const actualiser = (c: Cagnotte): Cagnotte => {
          if (!c.titres?.length) return c;
          const titres = appliquerCours(c.titres, cours);
          return { ...c, titres, montant: totalTitres(titres) ?? c.montant };
        };
        setCagnottes((prev) => prev.map(actualiser));
        setEdition((e) => e && { original: e.original && actualiser(e.original), draft: actualiser(e.draft) });
      } catch {}
    }
    refreshEtf();
    const id = setInterval(refreshEtf, 300_000);
    return () => clearInterval(id);
  }, [loaded]);

  const currentYear = new Date().getFullYear();
  const currentMonth = new Date().getMonth(); // 0-indexed

  // Ce que montre la page : les placements enregistrés, avec le brouillon à la place de sa version d'origine
  const reelles = useMemo(() => {
    if (!edition) return cagnottes;
    return edition.original
      ? cagnottes.map((c) => (c.id === edition.draft.id ? edition.draft : c))
      : [...cagnottes, edition.draft];
  }, [cagnottes, edition]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const affichees = useMemo(() => reelles.map(simuler), [reelles, btcRecord, recordBtc]);
  const gainBtc = reelles.reduce((s, c) => s + (c.visible !== false ? auRecordBtc(c, recordBtc).montant - c.montant : 0), 0);
  const visibleCagnottes = affichees.filter((c) => c.visible !== false);
  const modifie = !!edition && (edition.original
    ? empreinte(edition.draft) !== empreinte(edition.original)
    : empreinte(edition.draft) !== empreinte(nouveauPlacement(edition.draft.id, edition.draft.type ?? "epargne")));

  const unite = (n: number, m: number) => (constants ? enEurosConstants(n, m) : n);

  // Projections de chaque placement visible, dans les trois scénarios, jusqu'à la plus lointaine étape affichée
  const horizonMax = Math.max(
    years, ETAPES[ETAPES.length - 1],
    naissance ? Math.ceil(moisAvantAge(naissance, AGES_RETRAITE[AGES_RETRAITE.length - 1]) / 12) : 0,
  );
  const opts = { noInterest: !enableInterest, noSavings: !enableSavings };
  const projections = useMemo(() => {
    return visibleCagnottes.map((c) => ({
      c,
      prudent: projectCagnotte(c, horizonMax, { ...opts, scenario: "prudent" }),
      probable: projectCagnotte(c, horizonMax, opts),
      optimiste: projectCagnotte(c, horizonMax, { ...opts, scenario: "optimiste" }),
    }));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [affichees, horizonMax, enableInterest, enableSavings]);

  function totalA(m: number, scenario: Scenario, filtre: (c: Cagnotte) => boolean = () => true): number {
    return unite(projections.reduce((s, p) => s + (filtre(p.c) ? p[scenario][m] : 0), 0), m);
  }
  // Revenu mensuel tiré du capital à chaque âge de départ
  const revenusRetraite: RevenuRetraite[] = !naissance ? [] : AGES_RETRAITE.map((age) => {
    const m = moisAvantAge(naissance, age);
    const date = shiftYM(currentYM(), m);
    // Un loyer suit à peu près l'inflation : son montant actuel est déjà en euros d'aujourd'hui
    const hausse = constants ? 1 : 1 / enEurosConstants(1, m);
    const loyers = visibleCagnottes.flatMap((c) => {
      const net = loyerNet(c, date);
      return net === null ? [] : [{ nom: c.name, montant: net * hausse }];
    });
    const loyer = loyers.reduce((t, l) => t + l.montant, 0);
    const parMois = (s: Scenario) => Math.max(0, totalA(m, s, estPlacable)) * retrait / 1200;
    return {
      age, annee: Number(date.slice(0, 4)), capital: totalA(m, "probable", estPlacable), retrait: parMois("probable"), loyers,
      prudent: parMois("prudent") + loyer, probable: parMois("probable") + loyer, optimiste: parMois("optimiste") + loyer,
      apres: apportsApres(visibleCagnottes, date),
    };
  });
  // Projection sans le brouillon, pour montrer l'effet des modifications
  const avant = useMemo(() => {
    if (!edition || !modifie || edition.draft.visible === false) return null;
    const p = (c: Cagnotte | null) => (c ? projectCagnotte(simuler(c), horizonMax, opts) : null);
    return { original: p(edition.original), draft: p(edition.draft)! };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [edition, modifie, horizonMax, enableInterest, enableSavings, btcRecord, recordBtc]);
  function pointA(m: number): PointHorizon {
    return {
      mois: m, label: monthLabel(m, currentYear, currentMonth),
      prudent: totalA(m, "prudent"), probable: totalA(m, "probable"), optimiste: totalA(m, "optimiste"),
      ...(avant && { avant: totalA(m, "probable") + unite((avant.original?.[m] ?? 0) - avant.draft[m], m) }),
    };
  }
  // Au plus ~60 points affichés, le dernier mois toujours compris
  const pas = Math.max(1, Math.ceil((years * 12) / 60));
  const moisAffiches = Array.from({ length: Math.floor((years * 12) / pas) + 1 }, (_, i) => i * pas);
  if (moisAffiches[moisAffiches.length - 1] !== years * 12) moisAffiches.push(years * 12);
  const points = moisAffiches.map(pointA);
  // Barres : une vingtaine suffit, plus elles deviennent illisibles
  const pasBarres = Math.max(1, Math.ceil((years * 12) / 24));
  const moisBarres = Array.from({ length: Math.floor((years * 12) / pasBarres) + 1 }, (_, i) => i * pasBarres);
  const chartData = moisBarres.map((m) => {
    const row: Record<string, number | string> = { month: monthLabel(m, currentYear, currentMonth) };
    projections.forEach((p) => { row[`p${p.c.id}`] = Math.round(unite(p.probable[m], m)); });
    return row;
  });
  // Échelle ajustée : un petit montant négatif ne doit pas réserver une grande bande vide
  const sommes = moisBarres.map((m) => projections.reduce(([pos, neg], p) => {
    const v = unite(p.probable[m], m);
    return v >= 0 ? [pos + v, neg] : [pos, neg + v];
  }, [0, 0]));
  const hautMax = Math.max(1, ...sommes.map(([pos]) => pos));
  const basMin = Math.min(0, ...sommes.map(([, neg]) => neg));
  const ordre = Math.pow(10, Math.floor(Math.log10((hautMax - basMin) / 4)));
  const ecart = [1, 2, 2.5, 5, 10].map((k) => k * ordre).find((e) => (hautMax - basMin) / e <= 5)!;
  const graduations: number[] = [];
  for (let k = Math.ceil(basMin / ecart); k * ecart <= hautMax; k++) graduations.push(k * ecart);

  const mensuelCagnottes = visibleCagnottes.filter((c) => c.type !== "immobilier");

  const chartDataMensuel = useMemo(() => {
    const totalMonths = years * 12;
    const allPoints = Array.from({ length: totalMonths + 1 }, (_, m) => {
      const ym = shiftYM(currentYM(), m);
      let total = 0;
      const changeLabels: string[] = [];
      mensuelCagnottes.forEach((c) => {
        const sorted = [...(c.mensuelSchedule ?? [])].sort((a, b) => a.date.localeCompare(b.date));
        let mensuel = c.mensuel;
        for (const s of sorted) {
          if (s.date <= ym) mensuel = s.montant;
          if (s.date === ym && s.label) changeLabels.push(s.label);
        }
        total += mensuel;
      });
      return {
        month: monthLabel(m, currentYear, currentMonth),
        total,
        changeLabel: changeLabels.length > 0 ? changeLabels.join(", ") : null,
      };
    });
    const maxPoints = 60;
    if (allPoints.length <= maxPoints) return allPoints;
    const step = Math.ceil(allPoints.length / maxPoints);
    return allPoints.filter((p, i) => i % step === 0 || i === allPoints.length - 1 || !!p.changeLabel);
  }, [affichees, years, currentYear, currentMonth]);

  const mensuelTotal = visibleCagnottes.filter((c) => c.type !== "immobilier").reduce((s, c) => s + getCurrentMensuel(c), 0);

  const enPageEntiere = (type?: TypePlacement) => type === "immobilier";

  // Laisse le panneau sortir de l'écran avant de retirer le brouillon
  function fermer() {
    setSuite(null);
    if (enPageEntiere(edition?.draft.type)) { setEdition(null); return; }
    if (minuterie.current) clearTimeout(minuterie.current);
    setFermeture(true);
    minuterie.current = setTimeout(() => { setEdition(null); setFermeture(false); }, DUREE_PANNEAU);
  }

  // Quitte le brouillon, après confirmation s'il contient des modifications
  function quitterBrouillon(action: () => void = fermer) {
    if (modifie && !fermeture) setSuite(() => action); else action();
  }

  function ouvrir(original: Cagnotte | null, draft: Cagnotte) {
    quitterBrouillon(() => {
      if (minuterie.current) clearTimeout(minuterie.current);
      setFermeture(false);
      setSuite(null);
      if (enPageEntiere(draft.type)) defilement.current = window.scrollY;
      setEdition({ original, draft });
    });
  }

  function openEdit(id: number) {
    if (edition?.draft.id === id && !fermeture) return;
    const c = cagnottes.find((x) => x.id === id);
    if (c) ouvrir(c, c);
  }

  // Change le type d'un nouveau placement en gardant ce qui est commun
  function changerType(type: TypePlacement) {
    setEdition((e) => {
      if (!e || (e.draft.type ?? "epargne") === type) return e;
      const { name, color } = e.draft;
      return { original: null, draft: { ...nouveauPlacement(e.draft.id, type), name, ...(color && { color }) } };
    });
    if (enPageEntiere(type)) defilement.current = window.scrollY;
  }

  function patchBrouillon(patch: Partial<Cagnotte>) {
    setSuite(null);
    setEdition((e) => e && { ...e, draft: { ...e.draft, ...patch } });
  }

  function enregistrerBrouillon() {
    if (!edition) return;
    const fini = finaliser(edition.draft);
    setCagnottes((prev) => prev.some((c) => c.id === fini.id) ? prev.map((c) => (c.id === fini.id ? fini : c)) : [...prev, fini]);
    if (!edition.original) setNextId((n) => Math.max(n, fini.id + 1));
    setEdition({ original: fini, draft: fini });
    fermer();
  }

  function supprimerBrouillon() {
    if (!edition) return;
    const { id } = edition.draft;
    setCagnottes((prev) => prev.filter((c) => c.id !== id));
    fermer();
  }

  // Prévient avant de fermer l'onglet avec des modifications en cours
  useEffect(() => {
    if (!modifie) return;
    const prevenir = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", prevenir);
    return () => window.removeEventListener("beforeunload", prevenir);
  }, [modifie]);

  // Couleur et visibilité s'appliquent tout de suite, même si le placement est en cours de modification
  function modifierDirect(id: number, patch: Partial<Cagnotte>) {
    const appliquer = (c: Cagnotte) => (c.id === id ? { ...c, ...patch } : c);
    setCagnottes((prev) => prev.map(appliquer));
    setEdition((e) => e && { original: e.original && appliquer(e.original), draft: appliquer(e.draft) });
  }

  const ficheOuverte = !!edition && enPageEntiere(edition.draft.type);
  const panneauOuvert = !!edition && !ficheOuverte;

  // La fiche s'ouvre en haut ; en revenant, on retrouve la page là où on l'avait laissée
  const ficheAvant = useRef(false);
  useLayoutEffect(() => {
    if (ficheOuverte !== ficheAvant.current) window.scrollTo({ top: ficheOuverte ? 0 : defilement.current, behavior: "instant" });
    ficheAvant.current = ficheOuverte;
  }, [ficheOuverte]);

  const communs = edition && {
    nouveau: !edition.original, modifie, years, demandeAbandon: suite !== null,
    onChange: patchBrouillon, onFermer: () => quitterBrouillon(),
    onAbandonner: () => suite?.(), onRester: () => setSuite(null),
    onEnregistrer: enregistrerBrouillon,
    onSupprimer: edition.original && cagnottes.length > 1 ? supprimerBrouillon : undefined,
  };
  const courbeDe = (c: Cagnotte, scenario: Scenario) => projectCagnotte(simuler(c), years, { ...opts, scenario }).map(unite);
  const masques = affichees.filter((c) => c.visible === false);

  const segment = (actif: boolean) =>
    `rounded-full px-4 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${actif ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`;

  const message = syncMessage && (
    <p role="status" className="mb-5 rounded-xl bg-brand px-4 py-3 text-sm font-medium text-brand-foreground">{syncMessage}</p>
  );

  if (ficheOuverte) {
    return (
      <div className="min-h-screen bg-background px-4 py-5 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-[1280px]">
          {message}
          <div className="fiche-entree">
            <FicheImmo key={edition!.draft.id} bien={edition!.draft} constants={constants} unite={unite} {...communs!} />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background px-4 py-5 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-[1280px]">

        <header className="mb-5 flex items-center justify-between">
          <h1 className="text-xl font-semibold tracking-tight">Mon patrimoine</h1>
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="icon" onClick={() => setDark((d) => !d)} aria-label="Changer le thème">
              {dark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
            </Button>
            <LogoutButton />
          </div>
        </header>

        {message}

        {loaded ? (
          <Horizon
            points={points}
            disponible={visibleCagnottes.reduce((t, c) => t + (estBloque(c) ? 0 : getCurrentValeur(c)), 0)}
            bloque={visibleCagnottes.reduce((t, c) => t + (estBloque(c) ? getCurrentValeur(c) : 0), 0)}
            masques={masques.map((c) => `${c.name} (${fmt(getCurrentValeur(c))})`)}
            years={years} maxYears={MAX_YEARS} onYears={setYears} anneeDepart={currentYear}
            constants={constants} onConstants={setConstants}
            interets={enableInterest} onInterets={setEnableInterest}
            versements={enableSavings} onVersements={setEnableSavings}
            btc={gainBtc > 0 ? { actif: btcRecord, onChange: setBtcRecord, record: recordBtc, gain: gainBtc } : undefined}
          />
        ) : syncMessage ? (
          <div className="flex min-h-[640px] items-center justify-center rounded-[28px] bg-horizon text-horizon-soft">Données indisponibles</div>
        ) : (
          <><ChargementHorizon /><ChargementPlacements /></>
        )}

        {loaded && (
        <div className="mt-10 grid grid-cols-1 gap-x-12 gap-y-12 lg:grid-cols-[380px_minmax(0,1fr)]">

          <section aria-labelledby="titre-placements">
            <div className="mb-2 flex items-center justify-between">
              <h2 id="titre-placements" className="text-lg font-semibold tracking-tight">Placements</h2>
              <Button variant="accent" size="sm" onClick={() => ouvrir(null, nouveauPlacement(nextId, "epargne"))}>
                <Plus className="h-4 w-4" />Ajouter
              </Button>
            </div>
            <ul className="divide-y">
              {affichees.map((c, i) => {
                const color = getColor(c, i);
                const isVisible = c.visible !== false;
                const valeur = getCurrentValeur(c);
                const enCours = edition?.draft.id === c.id && !fermeture;
                const isOver = dragOverIdx === i && dragIdx !== i;
                return (
                  <li
                    key={c.id}
                    draggable={!edition}
                    onDragStart={(e) => { dragSrcRef.current = i; setDragIdx(i); e.dataTransfer.effectAllowed = "move"; }}
                    onDragEnter={(e) => { e.preventDefault(); if (dragSrcRef.current !== i) setDragOverIdx(i); }}
                    onDragOver={(e) => { e.preventDefault(); }}
                    onDrop={(e) => {
                      e.preventDefault();
                      const from = dragSrcRef.current;
                      if (from === null || from === i) { setDragOverIdx(null); return; }
                      const next = [...cagnottes];
                      const [item] = next.splice(from, 1);
                      next.splice(i, 0, item);
                      setCagnottes(next);
                      dragSrcRef.current = null; setDragIdx(null); setDragOverIdx(null);
                    }}
                    onDragEnd={() => { dragSrcRef.current = null; setDragIdx(null); setDragOverIdx(null); }}
                    className={`group flex select-none items-center gap-3 py-3.5 ${dragIdx === i ? "opacity-40" : ""} ${isOver ? "bg-accent" : ""} ${enCours ? "-mx-3 rounded-2xl bg-card px-3" : ""} transition-colors duration-200`}
                  >
                    <GripVertical className="-ml-1 h-4 w-4 flex-shrink-0 cursor-grab text-muted-foreground/60 active:cursor-grabbing" />
                    <ColorDot color={color} onChange={(newColor) => modifierDirect(c.id, { color: newColor })} />
                    <button
                      type="button" aria-expanded={enCours} onClick={() => openEdit(c.id)}
                      className={`flex min-w-0 flex-1 items-center justify-between gap-3 rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${isVisible ? "" : "opacity-60"}`}
                    >
                      <span className="min-w-0">
                        <span className="block truncate font-semibold group-hover:underline group-hover:underline-offset-4">{c.name || "Nouveau placement"}</span>
                        <span className="block text-sm text-muted-foreground">
                          {fmtTaux(c.taux)} par an{estBloque(c) ? ", bloqué" : ""}
                        </span>
                      </span>
                      <span className={`flex-shrink-0 font-semibold ${valeur < 0 ? "text-negative" : ""}`}>{fmt(valeur)}</span>
                    </button>
                    <Switch checked={isVisible} onChange={(v) => modifierDirect(c.id, { visible: v })} aria-label={`Compter ${c.name}`} />
                  </li>
                );
              })}
            </ul>
          </section>

          <div className="min-w-0 space-y-12">
            <section aria-labelledby="titre-etapes">
              <h2 id="titre-etapes" className="text-lg font-semibold tracking-tight">Les prochaines étapes</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Montants nets, {constants ? "inflation comprise" : "sans l'inflation"}. Choisis une ligne pour la voir sur le graphique.
              </p>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-right text-sm sm:text-base">
                  <thead className="text-sm text-muted-foreground">
                    <tr className="border-b">
                      <th scope="col" className="py-2.5 pl-1 pr-2 text-left font-medium">Dans</th>
                      <th scope="col" className="px-1.5 py-2.5 font-medium sm:px-3">Prudent</th>
                      <th scope="col" className="px-1.5 py-2.5 font-medium sm:px-3">Probable</th>
                      <th scope="col" className="px-1.5 py-2.5 font-medium sm:px-3">Optimiste</th>
                      <th scope="col" className="hidden py-2.5 pl-3 pr-1 font-medium sm:table-cell">Dont disponible</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ETAPES.map((a) => {
                      const p = pointA(a * 12);
                      return (
                        <tr key={a} onClick={() => setYears(a)} className={`cursor-pointer border-b transition-colors hover:bg-accent ${a === years ? "bg-accent" : ""}`}>
                          <th scope="row" className="whitespace-nowrap py-3 pr-2 text-left font-medium">
                            <button type="button" aria-pressed={a === years} onClick={(e) => { e.stopPropagation(); setYears(a); }} className="rounded px-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                              {a} ans <span className="hidden font-normal text-muted-foreground sm:inline">({currentYear + a})</span>
                            </button>
                          </th>
                          <td className="whitespace-nowrap px-1.5 py-3 sm:px-3 text-muted-foreground">{fmtArrondi(p.prudent)}</td>
                          <td className="whitespace-nowrap px-1.5 py-3 sm:px-3 font-semibold">{fmtArrondi(p.probable)}</td>
                          <td className="whitespace-nowrap px-1.5 py-3 sm:px-3 text-muted-foreground">{fmtArrondi(p.optimiste)}</td>
                          <td className="hidden whitespace-nowrap py-3 pl-3 pr-1 text-muted-foreground sm:table-cell">{fmtArrondi(totalA(a * 12, "probable", (c) => !estBloque(c)))}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>

            <Retraite
              naissance={naissance} onNaissance={setNaissance} revenus={revenusRetraite}
              age={ageRetraite} onAge={setAgeRetraite} taux={retrait} onTaux={setRetrait} constants={constants}
            />

            <section aria-labelledby="titre-detail">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 id="titre-detail" className="text-lg font-semibold tracking-tight">
                    {activeChart === "projection" ? "Ce qui compose ton patrimoine" : "Ce que tu mets de côté"}
                  </h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {activeChart === "projection" ? "Scénario probable, placement par placement" : `${fmt(mensuelTotal)} par mois actuellement`}
                  </p>
                </div>
                <div className="flex rounded-full bg-muted p-1">
                  {([["projection", "Répartition"], ["mensuel", "Épargne mensuelle"]] as const).map(([key, label]) => (
                    <button key={key} type="button" aria-pressed={activeChart === key} onClick={() => setActiveChart(key)} className={segment(activeChart === key)}>{label}</button>
                  ))}
                </div>
              </div>
              <GrapheTactile className="mt-5 h-[340px]">
                <ResponsiveContainer width="100%" height="100%">
                  {activeChart === "projection" ? (
                    <BarChart data={chartData} margin={{ top: 4, right: 0, left: 0, bottom: 0 }} barCategoryGap="25%" stackOffset="sign">
                      <CartesianGrid stroke="hsl(var(--border))" vertical={false} />
                      <ReferenceLine y={0} stroke="hsl(var(--muted-foreground))" />
                      <XAxis dataKey="month" tickFormatter={(v: string) => v.split(" ")[1]} tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 13 }} tickLine={false} axisLine={false} interval={Math.max(0, Math.ceil(chartData.length / 6) - 1)} />
                      <YAxis tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 13 }} tickLine={false} axisLine={false} tickFormatter={fmtShort} width={62} ticks={graduations} domain={[basMin, hautMax]} interval={0} />
                      <Tooltip content={<CustomTooltip />} cursor={{ fill: "hsl(var(--muted))", opacity: 0.6 }} />
                      <Legend iconType="circle" iconSize={9} wrapperStyle={{ fontSize: "14px", paddingTop: "12px" }}
                        formatter={(value) => <span style={{ color: "hsl(var(--foreground))" }}>{value}</span>}
                        payload={visibleCagnottes.map((c) => ({ value: c.name || "Nouveau placement", type: "circle" as const, color: getColor(c, affichees.indexOf(c)) }))}
                      />
                      {[...visibleCagnottes].reverse().map((c) => (
                        <Bar key={c.id} dataKey={`p${c.id}`} name={c.name} stackId="stack" fill={getColor(c, affichees.indexOf(c))} stroke="hsl(var(--background))" strokeWidth={1} isAnimationActive={false} />
                      ))}
                    </BarChart>
                  ) : (
                    <LineChart data={chartDataMensuel} margin={{ top: 24, right: 8, left: 0, bottom: 0 }}>
                      <CartesianGrid stroke="hsl(var(--border))" vertical={false} />
                      <XAxis dataKey="month" tickFormatter={(v: string) => v.split(" ")[1]} tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 13 }} tickLine={false} axisLine={false} interval={Math.max(0, Math.ceil(chartDataMensuel.length / 6) - 1)} />
                      <YAxis tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 13 }} tickLine={false} axisLine={false} tickFormatter={fmtShort} width={58} domain={[0, (max: number) => Math.round(max * 1.25)]} />
                      <Tooltip content={<MensuelTooltip />} cursor={{ stroke: "hsl(var(--border))" }} />
                      <Line
                        type="stepAfter" dataKey="total" name="Total mensuel" stroke="hsl(var(--accent-strong))" strokeWidth={2.5} isAnimationActive={false}
                        dot={(props: any) => {
                          const { cx, cy, payload } = props;
                          return <circle key={`d-${cx}`} cx={cx} cy={cy} r={payload.changeLabel ? 5 : 0} fill="hsl(var(--accent-strong))" stroke="hsl(var(--background))" strokeWidth={2} />;
                        }}
                        activeDot={{ r: 5, fill: "hsl(var(--accent-strong))", stroke: "hsl(var(--background))", strokeWidth: 2 }}
                      />
                    </LineChart>
                  )}
                </ResponsiveContainer>
              </GrapheTactile>
            </section>

          </div>
        </div>
        )}
      </div>

      {panneauOuvert && (
        <PanneauLateral ferme={fermeture} label={edition!.original ? `Modifier ${edition!.original.name}` : "Ajouter un placement"} onFermer={() => quitterBrouillon()}>
          <PanneauPlacement
            key={`${edition!.draft.id}-${edition!.draft.type ?? "epargne"}`}
            placement={edition!.draft} couleur={getColor(edition!.draft, affichees.findIndex((c) => c.id === edition!.draft.id))}
            courbe={(scenario) => courbeDe(edition!.draft, scenario)}
            courbeAvant={edition!.original && courbeDe(edition!.original, "probable")}
            interets={enableInterest} onType={changerType} {...communs!}
          />
        </PanneauLateral>
      )}
    </div>
  );
}
