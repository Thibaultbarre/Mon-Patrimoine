"use client";

import { useState, useMemo, useEffect, useRef } from "react";
import { BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ReferenceLine, ResponsiveContainer } from "recharts";
import { Plus, Trash2, Sun, Moon, ChevronDown, RefreshCw, GripVertical, Flame, Target, LogOut } from "lucide-react";
import { useClerk } from "@clerk/nextjs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { type BienImmo, capitalEmprunte, computeMensualite, currentYM, empruntAuto, estImmoComplet, projectImmobilier, resumeImmo } from "@/lib/immobilier";
import { Horizon, fmtArrondi, type PointHorizon } from "@/components/horizon";
import { Switch } from "@/components/ui/switch";
import { bornesAuto, enEurosConstants, estBloque, tauxScenario, type Scenario } from "@/lib/scenarios";

interface CryptoHolding {
  id: string;
  name: string;
  symbol: string;
  quantity: number;
  price?: number;
  image?: string;
}

interface MensuelSchedule {
  date: string;   // "YYYY-MM"
  montant: number;
  label?: string;
}

interface Apport {
  date: string;   // "YYYY-MM"
  montant: number;
  label?: string;
}

interface Cagnotte extends BienImmo {
  id: number;
  name: string;
  montant: number;
  mensuel: number;
  taux: number;
  visible?: boolean;
  type?: "epargne" | "immobilier" | "crypto";
  bloque?: boolean;        // pas vendable rapidement
  tauxPrudent?: number;    // fourchette, automatique si absente
  tauxOptimiste?: number;
  holdings?: CryptoHolding[];
  mensuelSchedule?: MensuelSchedule[];
  apports?: Apport[];
  color?: string;
}

const PALETTE = ["#6366f1","#10b981","#f59e0b","#ec4899","#3b82f6","#8b5cf6","#14b8a6","#f97316"];
const PRESET_COLORS = [
  "#6366f1","#3b82f6","#06b6d4","#10b981","#14b8a6","#22c55e",
  "#84cc16","#eab308","#f97316","#ef4444","#ec4899","#a855f7",
  "#8b5cf6","#f43f5e","#0ea5e9","#64748b",
];

function getColor(c: { color?: string }, idx: number): string {
  return c.color ?? PALETTE[idx % PALETTE.length];
}
const MAX_YEARS = 60;
const ETAPES = [5, 10, 20, 30];
const MONTHS_FR = ["janvier","février","mars","avril","mai","juin","juillet","août","septembre","octobre","novembre","décembre"];

const TAUX_PRESETS = {
  epargne: [
    { label: "Livret A", value: 3 },
    { label: "Conservateur", value: 5 },
    { label: "Historique", value: 8 },
    { label: "Optimiste", value: 12 },
  ],
  immobilier: [
    { label: "Baisse", value: -1 },
    { label: "Stable", value: 0 },
    { label: "Modéré", value: 1 },
    { label: "Optimiste", value: 3 },
  ],
  crypto: [
    { label: "Pessimiste", value: 20 },
    { label: "Historique", value: 40 },
    { label: "Optimiste", value: 80 },
    { label: "Bull run", value: 150 },
  ],
};

const POPULAR_CRYPTOS = [
  { id: "bitcoin",      name: "Bitcoin",      symbol: "BTC",  image: "https://assets.coingecko.com/coins/images/1/thumb/bitcoin.png" },
  { id: "ethereum",     name: "Ethereum",     symbol: "ETH",  image: "https://assets.coingecko.com/coins/images/279/thumb/ethereum.png" },
  { id: "solana",       name: "Solana",       symbol: "SOL",  image: "https://assets.coingecko.com/coins/images/4128/thumb/solana.png" },
  { id: "binancecoin",  name: "BNB",          symbol: "BNB",  image: "https://assets.coingecko.com/coins/images/825/thumb/bnb-icon2_2x.png" },
  { id: "ripple",       name: "XRP",          symbol: "XRP",  image: "https://assets.coingecko.com/coins/images/44/thumb/xrp-symbol-white-128.png" },
  { id: "cardano",      name: "Cardano",      symbol: "ADA",  image: "https://assets.coingecko.com/coins/images/975/thumb/cardano.png" },
  { id: "avalanche-2",  name: "Avalanche",    symbol: "AVAX", image: "https://assets.coingecko.com/coins/images/12559/thumb/Avalanche_Circle_RedWhite_Trans.png" },
  { id: "polkadot",     name: "Polkadot",     symbol: "DOT",  image: "https://assets.coingecko.com/coins/images/12171/thumb/polkadot.png" },
  { id: "chainlink",    name: "Chainlink",    symbol: "LINK", image: "https://assets.coingecko.com/coins/images/877/thumb/chainlink-new-logo.png" },
  { id: "uniswap",      name: "Uniswap",      symbol: "UNI",  image: "https://assets.coingecko.com/coins/images/12504/thumb/uni.jpg" },
  { id: "connect-token-wct", name: "WalletConnect", symbol: "WCT", image: "/wct.png" },
];

async function fetchCryptoPrices(ids: string[]): Promise<Record<string, { price: number; image?: string }>> {
  if (!ids.length) return {};
  const res = await fetch(
    `https://api.coingecko.com/api/v3/coins/markets?ids=${ids.join(",")}&vs_currency=eur`
  );
  const data = await res.json();
  const arr = Array.isArray(data) ? data : [];
  return Object.fromEntries(arr.map((c: any) => [c.id, { price: c.current_price ?? 0, image: c.image }]));
}

const DEFAULT_CAGNOTTES: Cagnotte[] = [
  { id: 1, name: "Bourse", montant: 10000, mensuel: 300, taux: 7 },
  { id: 2, name: "Livret A", montant: 5000, mensuel: 100, taux: 3 },
];

function projectMonthly(montant: number, mensuel: number, tauxAnnuel: number, years: number): number[] {
  const pts: number[] = [montant];
  const monthly = tauxAnnuel / 100 / 12;
  let val = montant;
  for (let m = 1; m <= years * 12; m++) { val = val * (1 + monthly) + mensuel; pts.push(val); }
  return pts;
}

function getCurrentMensuel(c: Cagnotte): number {
  if (!c.mensuelSchedule?.length) return c.mensuel;
  const now = new Date();
  const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  let result = c.mensuel;
  for (const s of [...c.mensuelSchedule].sort((a, b) => a.date.localeCompare(b.date))) {
    if (s.date <= ym) result = s.montant;
  }
  return result;
}

function addMonths(baseYear: number, baseMonth: number, n: number): string {
  const total = baseMonth + n;
  const y = baseYear + Math.floor(total / 12);
  const mo = total % 12;
  return `${y}-${String(mo + 1).padStart(2, "0")}`;
}

function projectMonthlyWithSchedule(
  montant: number,
  mensuelBase: number,
  schedule: MensuelSchedule[],
  taux: number,
  years: number,
  apports: Apport[] = []
): number[] {
  const monthly = taux / 100 / 12;
  const now = new Date();
  const baseYear = now.getFullYear();
  const baseMonth = now.getMonth(); // 0-indexed
  const sorted = [...schedule].sort((a, b) => a.date.localeCompare(b.date));
  let val = montant;
  const pts: number[] = [montant];
  for (let m = 1; m <= years * 12; m++) {
    const ym = addMonths(baseYear, baseMonth, m);
    let mensuel = mensuelBase;
    for (const s of sorted) { if (s.date <= ym) mensuel = s.montant; }
    let apportMonth = 0;
    for (const a of apports) { if (a.date === ym) apportMonth += a.montant; }
    val = val * (1 + monthly) + mensuel + apportMonth;
    pts.push(val);
  }
  return pts;
}

function projectCagnotte(
  c: Cagnotte,
  years: number,
  opts?: { noInterest?: boolean; noSavings?: boolean; scenario?: Scenario }
): number[] {
  const taux = opts?.noInterest ? 0 : tauxScenario(c, opts?.scenario ?? "probable");
  const mensuel = opts?.noSavings ? 0 : c.mensuel;
  const schedule = opts?.noSavings ? [] : (c.mensuelSchedule ?? []);
  const apports = c.apports ?? [];
  if (estImmoComplet(c)) return projectImmobilier(c, years, taux);
  if (schedule.length || apports.length) {
    return projectMonthlyWithSchedule(c.montant, mensuel, schedule, taux, years, apports);
  }
  return projectMonthly(c.montant, mensuel, taux, years);
}

// Valeur nette "aujourd'hui" d'une cagnotte (équité réelle pour l'immobilier, montant saisi sinon)
function getCurrentValeur(c: Cagnotte): number {
  if (estImmoComplet(c)) return projectImmobilier(c, 0)[0];
  return c.montant;
}

function fmt(n: number): string {
  if (Math.abs(n) >= 1_000_000) return (n / 1_000_000).toFixed(2).replace(".", ",") + " M€";
  return Math.round(n).toLocaleString("fr-FR") + " €";
}

function fmtShort(n: number): string {
  if (Math.abs(n) >= 1_000_000) return (n / 1_000_000).toFixed(1).replace(".", ",") + "\u00a0M€";
  if (Math.abs(n) >= 1_000) return (n / 1_000).toFixed(0) + "\u00a0k€";
  return Math.round(n) + "€";
}

function monthLabel(monthIndex: number, startYear: number, startMonth: number = 0): string {
  const total = startMonth + monthIndex;
  const year = startYear + Math.floor(total / 12);
  const month = total % 12;
  return `${MONTHS_FR[month]} ${year}`;
}

// Number input that allows clearing (avoids the "stuck at 0" bug)
function NumberInput({ value, onChange, className, ...props }: {
  value: number;
  onChange: (v: number) => void;
  className?: string;
  [k: string]: any;
}) {
  const [local, setLocal] = useState(value === 0 ? "" : String(value));
  const prevRef = useRef(value);
  if (prevRef.current !== value) {
    prevRef.current = value;
    if (parseFloat(local) !== value) setLocal(value === 0 ? "" : String(value));
  }
  return (
    <Input
      {...props}
      type="number"
      className={className}
      value={local}
      onChange={(e) => {
        setLocal(e.target.value);
        const n = parseFloat(e.target.value);
        onChange(isNaN(n) ? 0 : n);
      }}
    />
  );
}

function TauxField({
  label, value, onChange, presets, step = 0.1,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  presets: { label: string; value: number }[];
  step?: number;
}) {
  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      <div className="flex flex-wrap gap-1.5">
        {presets.map((p) => (
          <button
            key={p.label}
            type="button"
            onClick={() => onChange(p.value)}
            className={`px-2.5 py-1 rounded-full text-xs border transition-colors ${
              value === p.value
                ? "bg-primary text-primary-foreground border-primary"
                : "bg-background text-muted-foreground border-border hover:border-foreground hover:text-foreground"
            }`}
          >
            {p.label} · {p.value}%
          </button>
        ))}
      </div>
      <div className="relative">
        <NumberInput value={value} onChange={onChange} step={step} placeholder="0" className="pr-8" />
        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground pointer-events-none">%</span>
      </div>
    </div>
  );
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

interface AddDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAdd: (c: Omit<Cagnotte, "id">) => void;
}

function ColorDot({ color, onChange }: { color: string; onChange: (c: string) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative flex-shrink-0">
      <button
        onClick={(e) => { e.stopPropagation(); setOpen((o) => !o); }}
        className="h-3.5 w-3.5 rounded-full block ring-1 ring-foreground/25 transition-transform hover:scale-125 focus:outline-none"
        style={{ background: color }}
        aria-label="Changer la couleur"
      />
      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute left-0 top-full mt-2 z-50 rounded-lg border bg-card shadow-xl p-2.5 w-[136px]" style={{ backgroundColor: "hsl(var(--card))" }}>
            <div className="grid grid-cols-4 gap-1.5 mb-2">
              {PRESET_COLORS.map((c) => (
                <button
                  key={c}
                  onClick={() => { onChange(c); setOpen(false); }}
                  className={`h-6 w-6 rounded-full transition-transform hover:scale-110 ${color === c ? "ring-2 ring-offset-1 ring-foreground" : ""}`}
                  style={{ background: c }}
                />
              ))}
            </div>
            <input
              type="color"
              value={color}
              onChange={(e) => onChange(e.target.value)}
              className="h-6 w-full rounded cursor-pointer border-0"
              title="Couleur personnalisée"
            />
          </div>
        </>
      )}
    </div>
  );
}

const MONTHS_SHORT_FR = ["Jan","Fév","Mar","Avr","Mai","Juin","Juil","Aoû","Sep","Oct","Nov","Déc"];

function ScheduleField({
  schedule, mensuelBase, onChange,
}: {
  schedule: MensuelSchedule[];
  mensuelBase: number;
  onChange: (s: MensuelSchedule[]) => void;
}) {
  const today = new Date();
  const minYear = today.getFullYear();

  function add() {
    const lastDate = schedule.length
      ? schedule[schedule.length - 1].date
      : `${minYear}-${String(today.getMonth() + 1).padStart(2, "0")}`;
    onChange([...schedule, { date: lastDate, montant: mensuelBase, label: "" }]);
  }

  return (
    <div className="space-y-1.5">
      {schedule.length === 0 ? (
        <p className="text-xs text-muted-foreground">Aucun changement programmé.</p>
      ) : (
        [...schedule]
          .sort((a, b) => a.date.localeCompare(b.date))
          .map((s, i) => {
            const origIdx = schedule.indexOf(s);
            const [yearStr, monthStr] = s.date.split("-");
            const year = parseInt(yearStr);
            const month = monthStr;
            return (
              <div key={i} className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={s.label ?? ""}
                  onChange={(e) => onChange(schedule.map((x, ii) => ii === origIdx ? { ...x, label: e.target.value } : x))}
                  placeholder="Nom"
                  className="rounded-md border bg-background px-2 py-1.5 text-sm flex-1 min-w-0 text-foreground placeholder:text-muted-foreground"
                />
                <select
                  value={month}
                  onChange={(e) => onChange(schedule.map((x, ii) => ii === origIdx ? { ...x, date: `${yearStr}-${e.target.value}` } : x))}
                  className="rounded-md border bg-background px-2 py-1.5 text-sm text-foreground flex-shrink-0"
                >
                  {MONTHS_SHORT_FR.map((m, idx) => (
                    <option key={idx} value={String(idx + 1).padStart(2, "0")}>{m}</option>
                  ))}
                </select>
                <input
                  type="number"
                  value={year}
                  min={minYear}
                  max={minYear + 30}
                  onChange={(e) => onChange(schedule.map((x, ii) => ii === origIdx ? { ...x, date: `${e.target.value}-${month}` } : x))}
                  className="rounded-md border bg-background px-2 py-1.5 text-sm w-16 text-foreground"
                />
                <div className="relative flex-shrink-0">
                  <NumberInput
                    value={s.montant}
                    min={0}
                    onChange={(v) => onChange(schedule.map((x, ii) => ii === origIdx ? { ...x, montant: v } : x))}
                    placeholder="0"
                    className="w-28 pr-12"
                  />
                  <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground pointer-events-none">€/mois</span>
                </div>
                <button
                  type="button"
                  onClick={() => onChange(schedule.filter((_, ii) => ii !== origIdx))}
                  className="p-1.5 rounded-md text-muted-foreground transition-colors hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-950/40 dark:hover:text-red-400 flex-shrink-0"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            );
          })
      )}
      <button type="button" onClick={add} className="text-xs text-primary hover:underline">
        + Ajouter un changement
      </button>
    </div>
  );
}

function ApportsField({
  apports, onChange,
}: {
  apports: Apport[];
  onChange: (a: Apport[]) => void;
}) {
  const today = new Date();
  const minYear = today.getFullYear();

  function add() {
    const lastDate = apports.length
      ? apports[apports.length - 1].date
      : `${minYear}-${String(today.getMonth() + 1).padStart(2, "0")}`;
    onChange([...apports, { date: lastDate, montant: 0, label: "" }]);
  }

  return (
    <div className="space-y-1.5">
      {apports.length === 0 ? (
        <p className="text-xs text-muted-foreground">Aucun apport ponctuel programmé.</p>
      ) : (
        [...apports]
          .sort((a, b) => a.date.localeCompare(b.date))
          .map((a, i) => {
            const origIdx = apports.indexOf(a);
            const [yearStr, monthStr] = a.date.split("-");
            const year = parseInt(yearStr);
            const month = monthStr;
            return (
              <div key={i} className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={a.label ?? ""}
                  onChange={(e) => onChange(apports.map((x, ii) => ii === origIdx ? { ...x, label: e.target.value } : x))}
                  placeholder="Ex. Prime, Héritage…"
                  className="rounded-md border bg-background px-2 py-1.5 text-sm flex-1 min-w-0 text-foreground placeholder:text-muted-foreground"
                />
                <select
                  value={month}
                  onChange={(e) => onChange(apports.map((x, ii) => ii === origIdx ? { ...x, date: `${yearStr}-${e.target.value}` } : x))}
                  className="rounded-md border bg-background px-2 py-1.5 text-sm text-foreground flex-shrink-0"
                >
                  {MONTHS_SHORT_FR.map((m, idx) => (
                    <option key={idx} value={String(idx + 1).padStart(2, "0")}>{m}</option>
                  ))}
                </select>
                <input
                  type="number"
                  value={year}
                  min={minYear}
                  max={minYear + 50}
                  onChange={(e) => onChange(apports.map((x, ii) => ii === origIdx ? { ...x, date: `${e.target.value}-${month}` } : x))}
                  className="rounded-md border bg-background px-2 py-1.5 text-sm w-16 text-foreground"
                />
                <div className="relative flex-shrink-0">
                  <NumberInput
                    value={a.montant}
                    min={0}
                    onChange={(v) => onChange(apports.map((x, ii) => ii === origIdx ? { ...x, montant: v } : x))}
                    placeholder="0"
                    className="w-28 pr-7"
                  />
                  <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground pointer-events-none">€</span>
                </div>
                <button
                  type="button"
                  onClick={() => onChange(apports.filter((_, ii) => ii !== origIdx))}
                  className="p-1.5 rounded-md text-muted-foreground transition-colors hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-950/40 dark:hover:text-red-400 flex-shrink-0"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            );
          })
      )}
      <button type="button" onClick={add} className="text-xs text-primary hover:underline">
        + Ajouter un apport ponctuel
      </button>
    </div>
  );
}

function CryptoForm({
  holdings, taux, mensuel, mensuelSchedule, apports, onHoldingsChange, onTauxChange, onMensuelChange, onScheduleChange, onApportsChange,
}: {
  holdings: CryptoHolding[];
  taux: number;
  mensuel: number;
  mensuelSchedule: MensuelSchedule[];
  apports: Apport[];
  onHoldingsChange: (h: CryptoHolding[]) => void;
  onTauxChange: (t: number) => void;
  onMensuelChange: (v: number) => void;
  onScheduleChange: (s: MensuelSchedule[]) => void;
  onApportsChange: (a: Apport[]) => void;
}) {
  const [loading, setLoading] = useState(false);

  const totalValue = holdings.reduce((s, h) => s + h.quantity * (h.price ?? 0), 0);

  // Refs to always have current values in the effect without causing re-runs
  const holdingsRef = useRef(holdings);
  holdingsRef.current = holdings;
  const onHoldingsChangeRef = useRef(onHoldingsChange);
  onHoldingsChangeRef.current = onHoldingsChange;

  // Auto-fetch whenever a holding has no price yet
  const missingIds = holdings.filter((h) => h.price === undefined).map((h) => h.id).join(",");
  useEffect(() => {
    if (!missingIds) return;
    const ids = missingIds.split(",");
    setLoading(true);
    fetchCryptoPrices(ids)
      .then((data) => onHoldingsChangeRef.current(holdingsRef.current.map((h) => ({
        ...h,
        price: h.price ?? data[h.id]?.price,
        image: h.image ?? data[h.id]?.image,
      }))))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [missingIds]);

  function addHolding() {
    onHoldingsChange([...holdings, { id: "bitcoin", name: "Bitcoin", symbol: "BTC", quantity: 0 }]);
  }

  function removeHolding(i: number) {
    onHoldingsChange(holdings.filter((_, ii) => ii !== i));
  }

  function updateHolding(i: number, patch: Partial<CryptoHolding>) {
    onHoldingsChange(holdings.map((h, ii) => (ii === i ? { ...h, ...patch } : h)));
  }

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        {holdings.map((h, i) => {
          const meta = POPULAR_CRYPTOS.find((x) => x.id === h.id);
          const logoSrc = h.image ?? meta?.image;
          return (
          <div key={i} className="flex items-center gap-2">
            {logoSrc
              ? <img src={logoSrc} alt={h.symbol} className="h-5 w-5 rounded-full flex-shrink-0 object-contain" />
              : <span className="h-5 w-5 rounded-full bg-muted flex items-center justify-center text-xs flex-shrink-0">{h.symbol[0]}</span>
            }
            {/* Custom select with controlled chevron */}
            <div className="relative flex-1 min-w-0">
              <select
                value={h.id}
                onChange={(e) => {
                  const c = POPULAR_CRYPTOS.find((x) => x.id === e.target.value)!;
                  updateHolding(i, { id: c.id, name: c.name, symbol: c.symbol, price: undefined, image: undefined });
                }}
                className="w-full appearance-none rounded-md border bg-background px-3 pr-7 py-2 text-sm"
              >
                {POPULAR_CRYPTOS.map((c) => (
                  <option key={c.id} value={c.id}>{c.name} ({c.symbol})</option>
                ))}
              </select>
              <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
            </div>
            <NumberInput
              value={h.quantity} min={0} step={0.0001}
              placeholder="Qté"
              className="w-16 text-right flex-shrink-0"
              onChange={(v) => updateHolding(i, { quantity: v })}
            />
            <span className="text-xs text-muted-foreground w-14 text-right flex-shrink-0">
              {h.price !== undefined && h.quantity > 0 ? fmt(h.quantity * h.price) : "—"}
            </span>
            <button
              onClick={() => removeHolding(i)}
              className="p-1.5 rounded-md text-muted-foreground transition-colors hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-950/40 dark:hover:text-red-400 flex-shrink-0"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
          );
        })}
        <button onClick={addHolding} className="text-sm text-primary hover:underline">
          + Ajouter une crypto
        </button>
      </div>

      {holdings.length > 0 && (
        <div className="flex items-center justify-end gap-2">
          {loading && <RefreshCw className="h-3.5 w-3.5 animate-spin text-muted-foreground" />}
          {totalValue > 0 && (
            <div className="rounded-md bg-muted px-3 py-1.5 flex items-center gap-2">
              <span className="text-xs text-muted-foreground">Valeur totale</span>
              <span className="text-sm font-semibold">{fmt(totalValue)}</span>
            </div>
          )}
        </div>
      )}

      <div className="space-y-1.5">
        <Label>Versement mensuel DCA (€)</Label>
        <NumberInput value={mensuel} min={0} placeholder="0" onChange={onMensuelChange} />
      </div>

      <TauxField
        label="Taux de rendement annuel"
        value={taux}
        onChange={onTauxChange}
        presets={TAUX_PRESETS.crypto}
        step={1}
      />

      <div className="space-y-2 border-t pt-3">
        <Label className="text-sm font-medium">Évolution du versement mensuel</Label>
        <ScheduleField schedule={mensuelSchedule} mensuelBase={mensuel} onChange={onScheduleChange} />
      </div>

      <div className="space-y-2 border-t pt-3">
        <Label className="text-sm font-medium">Apports ponctuels</Label>
        <ApportsField apports={apports} onChange={onApportsChange} />
      </div>
    </div>
  );
}

// Champ numérique facultatif : vide = non renseigné (différent de 0)
function OptionalNumberInput({ value, onChange, ...props }: {
  value?: number;
  onChange: (v: number | undefined) => void;
  [k: string]: any;
}) {
  const [local, setLocal] = useState(value === undefined ? "" : String(value));
  return (
    <Input
      {...props}
      type="number"
      value={local}
      onChange={(e) => {
        setLocal(e.target.value);
        const n = parseFloat(e.target.value);
        onChange(isNaN(n) ? undefined : n);
      }}
    />
  );
}

function ymLabel(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  return `${MONTHS_FR[m - 1]} ${y}`;
}

function ResumeLigne({ label, value, strong, negative }: { label: string; value: string; strong?: boolean; negative?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <span className={`text-xs ${strong ? "font-medium text-foreground" : "text-muted-foreground"}`}>{label}</span>
      <span className={`text-sm text-right ${strong ? "font-bold" : "font-medium"} ${negative ? "text-red-500" : ""}`}>{value}</span>
    </div>
  );
}

function ImmoForm({ bien, onChange }: { bien: BienImmo; onChange: (patch: Partial<BienImmo>) => void }) {
  const r = resumeImmo(bien);
  const section = "text-sm font-semibold";
  const aide = "text-xs text-muted-foreground";
  return (
    <>
      <div className="space-y-3 border-t pt-4">
        <p className={section}>Achat</p>
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label htmlFor="immo-date">Date d'achat</Label>
            <Input id="immo-date" type="month" value={bien.dateAchat ?? currentYM()} max={currentYM()} onChange={(e) => onChange({ dateAchat: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="immo-prix">Prix hors frais (€)</Label>
            <NumberInput id="immo-prix" value={bien.prixBien ?? 0} min={0} onChange={(v) => onChange({ prixBien: v })} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="immo-frais">Frais d'achat (€)</Label>
            <OptionalNumberInput id="immo-frais" value={bien.fraisAchat} min={0} placeholder="0" onChange={(v) => onChange({ fraisAchat: v })} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="immo-apport">Apport (€)</Label>
            <NumberInput id="immo-apport" value={bien.montant} placeholder="0" onChange={(v) => onChange({ montant: v })} />
          </div>
        </div>
        <p className={aide}>Frais : notaire, agence, courtier, garantie. Ils ne font pas partie de la valeur du bien.</p>
      </div>

      <div className="space-y-3 border-t pt-4">
        <p className={section}>Prêt</p>
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label htmlFor="immo-emprunt">Montant emprunté (€)</Label>
            <OptionalNumberInput id="immo-emprunt" value={bien.montantEmprunte} min={0} placeholder={`Auto : ${Math.round(empruntAuto(bien)).toLocaleString("fr-FR")}`} onChange={(v) => onChange({ montantEmprunte: v })} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="immo-duree">Durée (ans)</Label>
            <NumberInput id="immo-duree" value={bien.dureePret ?? 20} min={1} max={30} onChange={(v) => onChange({ dureePret: v })} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="immo-taux">Taux hors assurance (%)</Label>
            <NumberInput id="immo-taux" value={bien.tauxPret ?? 0} min={0} step={0.01} placeholder="0" onChange={(v) => onChange({ tauxPret: v })} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="immo-assurance">Assurance (€/mois)</Label>
            <OptionalNumberInput id="immo-assurance" value={bien.assuranceMensuelle} min={0} step={0.01} placeholder="0" onChange={(v) => onChange({ assuranceMensuelle: v })} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="immo-pause-debut">Début de pause</Label>
            <Input id="immo-pause-debut" type="month" value={bien.pauseDebut ?? ""} onChange={(e) => onChange({ pauseDebut: e.target.value || undefined })} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="immo-pause-fin">Reprise</Label>
            <Input id="immo-pause-fin" type="month" value={bien.pauseFin ?? ""} onChange={(e) => onChange({ pauseFin: e.target.value || undefined })} />
          </div>
        </div>
        <p className={aide}>Pause facultative : les intérêts s'ajoutent au capital, la fin du prêt recule et la mensualité est recalculée à la reprise.</p>
      </div>

      <div className="space-y-3 border-t pt-4">
        <p className={section}>Chiffres réels (facultatif)</p>
        <p className={aide}>Ils remplacent les valeurs calculées à partir de leur date.</p>
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label htmlFor="immo-valeur">Estimation du bien (€)</Label>
            <OptionalNumberInput id="immo-valeur" value={bien.valeurActuelle} min={0} placeholder="Calculée" onChange={(v) => onChange({ valeurActuelle: v, valeurDate: v === undefined ? undefined : bien.valeurDate ?? currentYM() })} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="immo-valeur-date">Estimé en</Label>
            <Input id="immo-valeur-date" type="month" disabled={bien.valeurActuelle === undefined} min={bien.dateAchat} max={currentYM()} value={bien.valeurDate ?? ""} onChange={(e) => onChange({ valeurDate: e.target.value || undefined })} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="immo-crd">Capital restant dû (€)</Label>
            <OptionalNumberInput id="immo-crd" value={bien.capitalRestant} min={0} placeholder="Calculé" onChange={(v) => onChange({ capitalRestant: v, capitalRestantDate: v === undefined ? undefined : bien.capitalRestantDate ?? currentYM() })} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="immo-crd-date">Relevé en</Label>
            <Input id="immo-crd-date" type="month" disabled={bien.capitalRestant === undefined} min={bien.dateAchat} max={currentYM()} value={bien.capitalRestantDate ?? ""} onChange={(e) => onChange({ capitalRestantDate: e.target.value || undefined })} />
          </div>
        </div>
      </div>

      <div className="space-y-3 border-t pt-4">
        <p className={section}>Location (facultatif)</p>
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label htmlFor="immo-loyer">Loyer perçu (€/mois)</Label>
            <OptionalNumberInput id="immo-loyer" value={bien.loyerMensuel} min={0} placeholder="0" onChange={(v) => onChange({ loyerMensuel: v })} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="immo-charges">Charges (€/mois)</Label>
            <OptionalNumberInput id="immo-charges" value={bien.chargesMensuelles} min={0} placeholder="0" onChange={(v) => onChange({ chargesMensuelles: v })} />
          </div>
        </div>
        <p className={aide}>Charges : copropriété, taxe foncière, assurance, gestion, ramenées au mois.</p>
      </div>

      <div className="border-t pt-4">
        <TauxField label="Évolution annuelle du prix" value={bien.taux} onChange={(v) => onChange({ taux: v })} presets={TAUX_PRESETS.immobilier} />
      </div>

      <div className="rounded-md bg-muted px-3 py-3 space-y-2">
        <ResumeLigne label="Valeur du bien aujourd'hui" value={fmt(r.valeur)} />
        <ResumeLigne label="Capital restant dû" value={fmt(-r.solde)} />
        <Separator />
        <ResumeLigne label="Valeur nette" value={fmt(r.valeurNette)} strong negative={r.valeurNette < 0} />
        <Separator />
        {r.solde > 0 && (
          <ResumeLigne
            label={r.reprise ? `Mensualité à la reprise (${ymLabel(r.reprise)})` : "Mensualité, assurance incluse"}
            value={`${fmt(r.mensualite)}/mois`}
          />
        )}
        {r.finPret && <ResumeLigne label="Fin du prêt" value={ymLabel(r.finPret)} />}
        {r.tresorerie !== null && (
          <ResumeLigne label={r.reprise ? "Trésorerie après la reprise, avant impôt" : "Trésorerie, avant impôt"} value={`${fmt(r.tresorerie)}/mois`} negative={r.tresorerie < 0} />
        )}
      </div>
    </>
  );
}

function HypothesesField({ placement, onChange }: {
  placement: { type?: Cagnotte["type"]; taux: number; bloque?: boolean; tauxPrudent?: number; tauxOptimiste?: number };
  onChange: (patch: Pick<Cagnotte, "bloque" | "tauxPrudent" | "tauxOptimiste">) => void;
}) {
  const [bas, haut] = bornesAuto(placement);
  const auto = (n: number) => `Auto : ${n.toLocaleString("fr-FR", { maximumFractionDigits: 1 })}`;
  return (
    <div className="space-y-3 border-t pt-4">
      <p className="text-sm font-semibold">Fourchette</p>
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <Label htmlFor="taux-prudent">Taux prudent (%)</Label>
          <OptionalNumberInput id="taux-prudent" value={placement.tauxPrudent} step={0.1} placeholder={auto(bas)} onChange={(v) => onChange({ tauxPrudent: v })} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="taux-optimiste">Taux optimiste (%)</Label>
          <OptionalNumberInput id="taux-optimiste" value={placement.tauxOptimiste} step={0.1} placeholder={auto(haut)} onChange={(v) => onChange({ tauxOptimiste: v })} />
        </div>
      </div>
      {placement.type !== "immobilier" && (
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium">Argent bloqué</p>
            <p className="text-xs text-muted-foreground">Impossible à vendre rapidement, comme des actions non cotées.</p>
          </div>
          <Switch checked={!!placement.bloque} onChange={(v) => onChange({ bloque: v || undefined })} aria-label="Argent bloqué" />
        </div>
      )}
    </div>
  );
}

function AddDialog({ open, onOpenChange, onAdd }: AddDialogProps) {
  const [type, setType] = useState<"epargne" | "immobilier" | "crypto">("epargne");
  const [draft, setDraft] = useState<BienImmo & Pick<Cagnotte, "bloque" | "tauxPrudent" | "tauxOptimiste"> & { name: string; mensuel: number }>({ name: "", montant: 0, mensuel: 0, taux: 5, prixBien: 300000, tauxPret: 3.5, dureePret: 20, dateAchat: currentYM() });
  const [holdings, setHoldings] = useState<CryptoHolding[]>([]);
  const [schedules, setSchedules] = useState<MensuelSchedule[]>([]);
  const [apports, setApports] = useState<Apport[]>([]);

  useMemo(() => {
    if (open) {
      setType("epargne");
      setDraft({ name: "", montant: 0, mensuel: 0, taux: 5, prixBien: 300000, tauxPret: 3.5, dureePret: 20, dateAchat: currentYM() });
      setHoldings([]);
      setSchedules([]);
      setApports([]);
    }
  }, [open]);

  function field(key: string, value: string) {
    setDraft((prev) => ({ ...prev, [key]: key === "name" ? value : parseFloat(value) || 0 }));
  }

  const totalCrypto = holdings.reduce((s, h) => s + h.quantity * (h.price ?? 0), 0);

  function handleSave() {
    const hypotheses = { bloque: draft.bloque, tauxPrudent: draft.tauxPrudent, tauxOptimiste: draft.tauxOptimiste };
    const sched = schedules.length ? schedules : undefined;
    const aps = apports.length ? apports : undefined;
    if (type === "epargne") {
      onAdd({ name: draft.name || "Nouveau placement", montant: draft.montant, mensuel: draft.mensuel, taux: draft.taux, mensuelSchedule: sched, apports: aps, ...hypotheses });
    } else if (type === "immobilier") {
      onAdd({
        ...draft,
        name: draft.name || "Résidence principale", type: "immobilier",
        mensuel: computeMensualite(capitalEmprunte(draft), draft.tauxPret ?? 0, (draft.dureePret ?? 0) * 12),
      });
    } else {
      onAdd({
        name: draft.name || "Crypto", type: "crypto",
        montant: totalCrypto, mensuel: draft.mensuel, taux: draft.taux,
        holdings, mensuelSchedule: sched, apports: aps, ...hypotheses,
      });
    }
    onOpenChange(false);
  }

  const TYPE_LABELS: Record<string, string> = { epargne: "Épargne", immobilier: "Immobilier", crypto: "Crypto" };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Ajouter un placement</DialogTitle>
        </DialogHeader>
        {/* Type selector */}
        <div className="flex rounded-lg border bg-muted p-1 gap-1">
          {(["epargne", "immobilier", "crypto"] as const).map((t) => (
            <button
              key={t}
              onClick={() => {
                if (t !== type && (t === "immobilier" || type === "immobilier")) {
                  setDraft((p) => ({ ...p, taux: t === "immobilier" ? 1 : 5 }));
                }
                setType(t);
              }}
              className={`flex-1 py-1.5 rounded-md text-sm font-medium transition-colors ${type === t ? "bg-background shadow-sm text-foreground" : "text-muted-foreground hover:text-foreground"}`}
            >
              {TYPE_LABELS[t]}
            </button>
          ))}
        </div>
        <div className="space-y-4 py-1 overflow-y-auto max-h-[65vh]">
          <div className="space-y-1.5">
            <Label>Nom</Label>
            <Input
              value={draft.name}
              onChange={(e) => field("name", e.target.value)}
              placeholder={type === "epargne" ? "ex. Bourse, Livret A…" : type === "immobilier" ? "ex. Résidence principale…" : "ex. Mon portefeuille crypto…"}
            />
          </div>

          {type === "immobilier" && <ImmoForm bien={draft} onChange={(patch) => setDraft((p) => ({ ...p, ...patch }))} />}

          {type === "epargne" && (
            <>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label>Montant actuel (€)</Label>
                  <NumberInput value={draft.montant} min={0} onChange={(v) => setDraft((p) => ({ ...p, montant: v }))} />
                </div>
                <div className="space-y-1.5">
                  <Label>Versement mensuel (€)</Label>
                  <NumberInput value={draft.mensuel} min={0} onChange={(v) => setDraft((p) => ({ ...p, mensuel: v }))} />
                </div>
              </div>
              <TauxField
                label="Taux de rendement annuel"
                value={draft.taux}
                onChange={(v) => setDraft((p) => ({ ...p, taux: v }))}
                presets={TAUX_PRESETS.epargne}
              />
              <div className="space-y-2 border-t pt-3">
                <Label className="text-sm font-medium">Évolution du versement mensuel</Label>
                <ScheduleField schedule={schedules} mensuelBase={draft.mensuel} onChange={setSchedules} />
              </div>
              <div className="space-y-2 border-t pt-3">
                <Label className="text-sm font-medium">Apports ponctuels</Label>
                <ApportsField apports={apports} onChange={setApports} />
              </div>
            </>
          )}

          {type === "crypto" && (
            <CryptoForm
              holdings={holdings}
              taux={draft.taux}
              mensuel={draft.mensuel}
              mensuelSchedule={schedules}
              apports={apports}
              onHoldingsChange={setHoldings}
              onTauxChange={(t) => setDraft((prev) => ({ ...prev, taux: t }))}
              onMensuelChange={(v) => setDraft((prev) => ({ ...prev, mensuel: v }))}
              onScheduleChange={setSchedules}
              onApportsChange={setApports}
            />
          )}

          <HypothesesField key={type} placement={{ ...draft, type }} onChange={(patch) => setDraft((p) => ({ ...p, ...patch }))} />
        </div>
        <DialogFooter>
          <Button onClick={handleSave} variant="accent">Ajouter</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

interface CagnotteDialogProps {
  cagnotte: Cagnotte | null; color: string; canDelete: boolean; open: boolean;
  onOpenChange: (open: boolean) => void; onSave: (updated: Cagnotte) => void; onDelete: (id: number) => void;
}

function CagnotteDialog({ cagnotte, color, canDelete, open, onOpenChange, onSave, onDelete }: CagnotteDialogProps) {
  const [draft, setDraft] = useState<Cagnotte | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (open && cagnotte) { setDraft({ ...cagnotte }); setConfirmDelete(false); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, cagnotte?.id]);
  if (!draft) return null;

  const isImmo = draft.type === "immobilier";
  const isCrypto = draft.type === "crypto";

  function field(key: keyof Cagnotte, value: string) {
    setDraft((prev) => prev ? ({ ...prev, [key]: key === "name" ? value : parseFloat(value) || 0 }) : prev);
  }

  const dialogTitle = isImmo ? "Modifier le bien immobilier" : isCrypto ? "Modifier le portefeuille crypto" : "Modifier le placement";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <span className="h-3 w-3 rounded-full flex-shrink-0" style={{ background: color }} />
            {dialogTitle}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-2 overflow-y-auto max-h-[65vh]">
          <div className="space-y-1.5">
            <Label>Nom</Label>
            <Input value={draft.name} onChange={(e) => field("name", e.target.value)} placeholder="Nom du placement" />
          </div>

          {isImmo && <ImmoForm key={draft.id} bien={draft} onChange={(patch) => setDraft((p) => p ? { ...p, ...patch } : p)} />}

          {isCrypto && (
            <CryptoForm
              holdings={draft.holdings ?? []}
              taux={draft.taux}
              mensuel={draft.mensuel}
              mensuelSchedule={draft.mensuelSchedule ?? []}
              apports={draft.apports ?? []}
              onHoldingsChange={(h) => {
                const total = h.reduce((s, x) => s + x.quantity * (x.price ?? 0), 0);
                setDraft((prev) => prev ? { ...prev, holdings: h, montant: total > 0 ? total : prev.montant } : prev);
              }}
              onTauxChange={(t) => setDraft((prev) => prev ? { ...prev, taux: t } : prev)}
              onMensuelChange={(v) => setDraft((prev) => prev ? { ...prev, mensuel: v } : prev)}
              onScheduleChange={(s) => setDraft((prev) => prev ? { ...prev, mensuelSchedule: s } : prev)}
              onApportsChange={(a) => setDraft((prev) => prev ? { ...prev, apports: a } : prev)}
            />
          )}

          {!isImmo && !isCrypto && (
            <>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label>Montant actuel (€)</Label>
                  <NumberInput value={draft.montant} min={0} onChange={(v) => setDraft((p) => p ? { ...p, montant: v } : p)} />
                </div>
                <div className="space-y-1.5">
                  <Label>Versement mensuel (€)</Label>
                  <NumberInput value={draft.mensuel} min={0} onChange={(v) => setDraft((p) => p ? { ...p, mensuel: v } : p)} />
                </div>
              </div>
              <TauxField
                label="Taux de rendement annuel"
                value={draft.taux}
                onChange={(v) => setDraft((p) => p ? { ...p, taux: v } : p)}
                presets={TAUX_PRESETS.epargne}
              />
              <div className="space-y-2 border-t pt-3">
                <Label className="text-sm font-medium">Évolution du versement mensuel</Label>
                <ScheduleField
                  schedule={draft.mensuelSchedule ?? []}
                  mensuelBase={draft.mensuel}
                  onChange={(s) => setDraft((p) => p ? { ...p, mensuelSchedule: s } : p)}
                />
              </div>
              <div className="space-y-2 border-t pt-3">
                <Label className="text-sm font-medium">Apports ponctuels</Label>
                <ApportsField
                  apports={draft.apports ?? []}
                  onChange={(a) => setDraft((p) => p ? { ...p, apports: a } : p)}
                />
              </div>
            </>
          )}

          <HypothesesField key={`h${draft.id}`} placement={draft} onChange={(patch) => setDraft((p) => p ? { ...p, ...patch } : p)} />
        </div>
        <DialogFooter className="flex-row items-center justify-between sm:justify-between gap-2">
          <div>
            {canDelete && !confirmDelete && (
              <button
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium text-red-500 transition-colors hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 dark:hover:text-red-400"
              >
                <Trash2 className="h-4 w-4" />Supprimer
              </button>
            )}
            {canDelete && confirmDelete && (
              <div className="flex items-center gap-2">
                <span className="text-sm text-muted-foreground">Confirmer ?</span>
                <button
                  onClick={() => { onDelete(draft.id); onOpenChange(false); }}
                  className="inline-flex items-center justify-center rounded-md px-3 h-9 text-sm font-medium bg-red-500 text-white transition-colors hover:bg-red-600 dark:bg-red-600 dark:hover:bg-red-700"
                >Oui</button>
                <Button variant="ghost" size="sm" onClick={() => setConfirmDelete(false)}>Non</Button>
              </div>
            )}
          </div>
          <Button onClick={() => { onSave(draft); onOpenChange(false); }} variant="accent">Enregistrer</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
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

interface FireResult { capital: number; monthsLeft: number | null; date: string | null; already: boolean; }

function FireCard({ fireResult, fireTarget, onFireTargetChange, fireRate, onFireRateChange, totalNow }: {
  fireResult: FireResult; fireTarget: number; onFireTargetChange: (n: number) => void;
  fireRate: number; onFireRateChange: (n: number) => void; totalNow: number;
}) {
  const FIRE_RATES = [3, 3.5, 4, 5];
  return (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          <div className="space-y-2">
            <p className="text-sm font-medium text-foreground">Dépenses mensuelles souhaitées</p>
            <div className="relative">
              <NumberInput value={fireTarget} onChange={onFireTargetChange} className="pr-8" />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground pointer-events-none">€</span>
            </div>
            <p className="text-xs text-muted-foreground">Capital cible : <span className="font-semibold text-foreground">{fmt(fireResult.capital)}</span></p>
          </div>
          <div className="space-y-2">
            <p className="text-sm font-medium text-foreground">Taux de retrait annuel</p>
            <div className="relative">
              <NumberInput value={fireRate} onChange={onFireRateChange} className="pr-8" />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground pointer-events-none">%</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {FIRE_RATES.map((r) => (
                <button key={r} onClick={() => onFireRateChange(r)}
                  className={`px-2.5 py-1 rounded-full text-xs border transition-colors ${fireRate === r ? "bg-primary text-primary-foreground border-primary font-semibold" : "border-border text-muted-foreground hover:border-foreground hover:text-foreground"}`}>
                  {r}%
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-3">
            {fireResult.already ? (
              <div className="flex items-center gap-2">
                <Flame className="h-6 w-6 text-orange-500" />
                <div>
                  <p className="font-bold text-accent-strong text-lg">Objectif atteint !</p>
                  <p className="text-xs text-muted-foreground">Ton patrimoine actuel couvre déjà cet objectif.</p>
                </div>
              </div>
            ) : fireResult.date ? (
              <div className="space-y-2">
                <div>
                  <p className="text-2xl font-bold capitalize">{fireResult.date}</p>
                  <p className="text-xs text-muted-foreground">
                    dans {Math.floor(fireResult.monthsLeft! / 12)} ans{fireResult.monthsLeft! % 12 > 0 ? ` et ${fireResult.monthsLeft! % 12} mois` : ""}
                  </p>
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between text-xs text-muted-foreground">
                    <span>Progression</span>
                    <span>{Math.max(0, Math.min(100, Math.round(totalNow / fireResult.capital * 100)))}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-muted overflow-hidden">
                    <div className="h-full rounded-full bg-orange-500 transition-all duration-500" style={{ width: `${Math.max(0, Math.min(100, totalNow / fireResult.capital * 100))}%` }} />
                  </div>
                  <div className="flex justify-between text-xs text-muted-foreground">
                    <span>{fmt(totalNow)}</span>
                    <span>{fmt(fireResult.capital)}</span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2 text-muted-foreground">
                <Target className="h-5 w-5" />
                <p className="text-sm">Objectif hors de portée dans les 50 prochaines années avec les projections actuelles.</p>
              </div>
            )}
          </div>
        </div>
  );
}

interface SavedState {
  cagnottes: Cagnotte[]; years: number; nextId: number; dark: boolean;
  fireTarget: number; fireRate: number; enableInterest: boolean; enableSavings: boolean;
}

const DEFAULT_STATE: SavedState = {
  cagnottes: DEFAULT_CAGNOTTES, years: 20, nextId: 10, dark: false,
  fireTarget: 3000, fireRate: 4, enableInterest: true, enableSavings: true,
};

// Empreinte de ce que l'utilisateur a saisi. Les cours crypto n'en font pas partie : leur actualisation
// automatique ne doit pas déclencher d'enregistrement.
function saveKey(s: SavedState): string {
  return JSON.stringify([
    s.cagnottes.map((c) => c.type === "crypto" && c.holdings?.length
      ? { ...c, montant: 0, holdings: c.holdings.map(({ id, quantity }) => ({ id, quantity })) }
      : c),
    s.years, s.nextId, s.dark, s.fireTarget, s.fireRate, s.enableInterest, s.enableSavings,
  ]);
}

export default function Dashboard() {
  const [loaded, setLoaded] = useState(false);
  const [cagnottes, setCagnottes] = useState<Cagnotte[]>(DEFAULT_CAGNOTTES);
  const [years, setYears] = useState(20);
  const [nextId, setNextId] = useState(10);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [addDialogOpen, setAddDialogOpen] = useState(false);
  const [dark, setDark] = useState(false);
  const [activeChart, setActiveChart] = useState<"projection" | "mensuel">("projection");
  const [enableInterest, setEnableInterest] = useState(true);
  const [enableSavings, setEnableSavings] = useState(true);
  const [fireTarget, setFireTarget] = useState<number>(3000);
  const [fireRate, setFireRate] = useState<number>(4);
  const dragSrcRef = useRef<number | null>(null);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [dragOverIdx, setDragOverIdx] = useState<number | null>(null);

  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const current: SavedState = { cagnottes, years, nextId, dark, fireTarget, fireRate, enableInterest, enableSavings };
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
      setFireTarget(next.fireTarget);
      setFireRate(next.fireRate);
      setEnableInterest(next.enableInterest);
      setEnableSavings(next.enableSavings);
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
  }, [cagnottes, years, nextId, dark, fireTarget, fireRate, enableInterest, enableSavings, loaded]);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
  }, [dark]);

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
        setCagnottes((prev) => prev.map((c) => {
          if (c.type !== "crypto" || !c.holdings?.length) return c;
          const updatedHoldings = c.holdings.map((h) => ({
            ...h,
            price: data[h.id]?.price ?? h.price,
            image: h.image ?? data[h.id]?.image,
          }));
          const total = updatedHoldings.reduce((s, h) => s + h.quantity * (h.price ?? 0), 0);
          return { ...c, holdings: updatedHoldings, montant: total > 0 ? total : c.montant };
        }));
      } catch {}
    }
    refreshCrypto();
    const id = setInterval(refreshCrypto, 60_000);
    return () => clearInterval(id);
  }, [loaded]);

  const currentYear = new Date().getFullYear();
  const currentMonth = new Date().getMonth(); // 0-indexed
  const editingCagnotte = cagnottes.find((c) => c.id === editingId) ?? null;
  const editingIndex = cagnottes.findIndex((c) => c.id === editingId);

  const visibleCagnottes = cagnottes.filter((c) => c.visible !== false);

  const [constants, setConstants] = useState(true);
  const unite = (n: number, m: number) => (constants ? enEurosConstants(n, m) : n);

  // Projections de chaque placement visible, dans les trois scénarios, jusqu'à la plus lointaine étape affichée
  const horizonMax = Math.max(years, ETAPES[ETAPES.length - 1]);
  const projections = useMemo(() => {
    const opts = { noInterest: !enableInterest, noSavings: !enableSavings };
    return visibleCagnottes.map((c) => ({
      c,
      prudent: projectCagnotte(c, horizonMax, { ...opts, scenario: "prudent" }),
      probable: projectCagnotte(c, horizonMax, opts),
      optimiste: projectCagnotte(c, horizonMax, { ...opts, scenario: "optimiste" }),
    }));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cagnottes, horizonMax, enableInterest, enableSavings]);

  function totalA(m: number, scenario: Scenario, filtre: (c: Cagnotte) => boolean = () => true): number {
    return unite(projections.reduce((s, p) => s + (filtre(p.c) ? p[scenario][m] : 0), 0), m);
  }
  function pointA(m: number): PointHorizon {
    return {
      mois: m, label: monthLabel(m, currentYear, currentMonth),
      prudent: totalA(m, "prudent"), probable: totalA(m, "probable"), optimiste: totalA(m, "optimiste"),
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
      const ym = addMonths(currentYear, currentMonth, m);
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
  }, [cagnottes, years, currentYear, currentMonth]);

  const totalNow = visibleCagnottes.reduce((s, c) => s + getCurrentValeur(c), 0);
  const mensuelTotal = visibleCagnottes.filter((c) => c.type !== "immobilier").reduce((s, c) => s + getCurrentMensuel(c), 0);

  const fireResult = useMemo(() => {
    const fireCapital = fireTarget * 12 / (fireRate / 100);
    if (totalNow >= fireCapital) return { capital: fireCapital, monthsLeft: 0, date: null, already: true };
    const MAX_MONTHS = 50 * 12;
    for (let m = 1; m <= MAX_MONTHS; m++) {
      const ym = addMonths(currentYear, currentMonth, m);
      let total = 0;
      visibleCagnottes.forEach((c) => {
        const pts = projectCagnotte(c, Math.ceil(m / 12) + 1);
        total += pts[m] ?? pts[pts.length - 1];
      });
      if (total >= fireCapital) {
        return { capital: fireCapital, monthsLeft: m, date: monthLabel(m, currentYear, currentMonth), already: false };
      }
    }
    return { capital: fireCapital, monthsLeft: null, date: null, already: false };
  }, [fireTarget, fireRate, cagnottes, currentYear, currentMonth]);

  function openEdit(id: number) { setEditingId(id); setDialogOpen(true); }

  function addCagnotte(data: Omit<Cagnotte, "id">) {
    const newId = nextId;
    setCagnottes((prev) => [...prev, { id: newId, ...data }]);
    setNextId((n) => n + 1);
  }

  function toggleVisible(id: number) {
    setCagnottes((prev) => prev.map((c) => c.id === id ? { ...c, visible: c.visible === false ? true : false } : c));
  }

  function saveCagnotte(updated: Cagnotte) {
    // Recalculate mensualité for immobilier
    if (updated.type === "immobilier" && updated.prixBien && updated.tauxPret && updated.dureePret) {
      updated.mensuel = computeMensualite(capitalEmprunte(updated), updated.tauxPret, updated.dureePret * 12);
    }
    setCagnottes((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
  }

  function deleteCagnotte(id: number) { setCagnottes((prev) => prev.filter((c) => c.id !== id)); }

  const segment = (actif: boolean) =>
    `rounded-full px-4 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${actif ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`;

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

        {syncMessage && (
          <p role="status" className="mb-5 rounded-xl bg-brand px-4 py-3 text-sm font-medium text-brand-foreground">{syncMessage}</p>
        )}

        {loaded ? (
          <Horizon
            points={points}
            disponible={visibleCagnottes.reduce((t, c) => t + (estBloque(c) ? 0 : getCurrentValeur(c)), 0)}
            bloque={visibleCagnottes.reduce((t, c) => t + (estBloque(c) ? getCurrentValeur(c) : 0), 0)}
            masques={cagnottes.filter((c) => c.visible === false).map((c) => `${c.name} (${fmt(getCurrentValeur(c))})`)}
            years={years} maxYears={MAX_YEARS} onYears={setYears} anneeDepart={currentYear}
            constants={constants} onConstants={setConstants}
            interets={enableInterest} onInterets={setEnableInterest}
            versements={enableSavings} onVersements={setEnableSavings}
          />
        ) : (
          <div className="flex min-h-[640px] items-center justify-center rounded-[28px] bg-horizon text-horizon-soft">
            {syncMessage ? "Données indisponibles" : "Chargement de tes données…"}
          </div>
        )}

        {loaded && (
        <div className="mt-10 grid grid-cols-1 gap-x-12 gap-y-12 lg:grid-cols-[380px_minmax(0,1fr)]">

          <section aria-labelledby="titre-placements">
            <div className="mb-2 flex items-center justify-between">
              <h2 id="titre-placements" className="text-lg font-semibold tracking-tight">Placements</h2>
              <Button variant="accent" size="sm" onClick={() => setAddDialogOpen(true)}>
                <Plus className="h-4 w-4" />Ajouter
              </Button>
            </div>
            <ul className="divide-y">
              {cagnottes.map((c, i) => {
                const color = getColor(c, i);
                const isVisible = c.visible !== false;
                const valeur = getCurrentValeur(c);
                const isOver = dragOverIdx === i && dragIdx !== i;
                return (
                  <li
                    key={c.id}
                    draggable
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
                    className={`group flex select-none items-center gap-3 py-3.5 ${dragIdx === i ? "opacity-40" : ""} ${isOver ? "bg-accent" : ""}`}
                  >
                    <GripVertical className="-ml-1 h-4 w-4 flex-shrink-0 cursor-grab text-muted-foreground/60 active:cursor-grabbing" />
                    <ColorDot color={color} onChange={(newColor) =>
                      setCagnottes((prev) => prev.map((x) => x.id === c.id ? { ...x, color: newColor } : x))
                    } />
                    <button
                      onClick={() => openEdit(c.id)}
                      className={`flex min-w-0 flex-1 items-center justify-between gap-3 rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${isVisible ? "" : "opacity-60"}`}
                    >
                      <span className="min-w-0">
                        <span className="block truncate font-semibold group-hover:underline group-hover:underline-offset-4">{c.name}</span>
                        <span className="block text-sm text-muted-foreground">
                          {c.taux.toLocaleString("fr-FR")} % par an{estBloque(c) ? ", bloqué" : ""}
                        </span>
                      </span>
                      <span className={`flex-shrink-0 font-semibold ${valeur < 0 ? "text-negative" : ""}`}>{fmt(valeur)}</span>
                    </button>
                    <Switch checked={isVisible} onChange={() => toggleVisible(c.id)} aria-label={`Compter ${c.name}`} />
                  </li>
                );
              })}
            </ul>
          </section>

          <div className="min-w-0 space-y-12">
            <section aria-labelledby="titre-etapes">
              <h2 id="titre-etapes" className="text-lg font-semibold tracking-tight">Les prochaines étapes</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Montants nets en {constants ? "euros d'aujourd'hui" : "euros de chaque année"}. Choisis une ligne pour la voir sur le graphique.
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
              <div className="mt-5 h-[340px]">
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
                        payload={visibleCagnottes.map((c) => ({ value: c.name, type: "circle" as const, color: getColor(c, cagnottes.indexOf(c)) }))}
                      />
                      {[...visibleCagnottes].reverse().map((c) => (
                        <Bar key={c.id} dataKey={`p${c.id}`} name={c.name} stackId="stack" fill={getColor(c, cagnottes.indexOf(c))} stroke="hsl(var(--background))" strokeWidth={1} isAnimationActive={false} />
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
              </div>
            </section>

            <details className="group border-t pt-5">
              <summary className="flex cursor-pointer list-none items-center justify-between rounded-md text-lg font-semibold tracking-tight focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
                Objectif FIRE
                <ChevronDown className="h-5 w-5 text-muted-foreground transition-transform group-open:rotate-180" />
              </summary>
              <div className="mt-4">
                <FireCard
                  fireResult={fireResult} fireTarget={fireTarget} onFireTargetChange={setFireTarget}
                  fireRate={fireRate} onFireRateChange={setFireRate} totalNow={totalNow}
                />
              </div>
            </details>
          </div>
        </div>
        )}
      </div>

      <AddDialog open={addDialogOpen} onOpenChange={setAddDialogOpen} onAdd={addCagnotte} />
      <CagnotteDialog
        cagnotte={editingCagnotte}
        color={editingCagnotte ? getColor(editingCagnotte, editingIndex >= 0 ? editingIndex : 0) : PALETTE[0]}
        canDelete={cagnottes.length > 1}
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        onSave={saveCagnotte}
        onDelete={deleteCagnotte}
      />
    </div>
  );
}
