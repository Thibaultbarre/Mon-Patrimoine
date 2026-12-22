"use client";

import { useId, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MONTHS_SHORT_FR, fmtTaux } from "@/lib/format";
import { cn } from "@/lib/utils";

const PRESET_COLORS = [
  "#6366f1","#3b82f6","#06b6d4","#10b981","#14b8a6","#22c55e",
  "#84cc16","#eab308","#f97316","#ef4444","#ec4899","#a855f7",
  "#8b5cf6","#f43f5e","#0ea5e9","#64748b",
];

// Number input that allows clearing (avoids the "stuck at 0" bug)
export function NumberInput({ value, onChange, className, ...props }: {
  value: number;
  onChange: (v: number) => void;
  className?: string;
  [k: string]: any;
}) {
  const [local, setLocal] = useState(value === 0 ? "" : String(value));
  const prevRef = useRef(value);
  if (prevRef.current !== value) {
    prevRef.current = value;
    if ((parseFloat(local) || 0) !== value) setLocal(value === 0 ? "" : String(value));
  }
  return (
    <Input
      placeholder="0"
      {...props}
      type="number"
      inputMode="decimal"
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

// Champ numérique facultatif : vide = non renseigné (différent de 0)
export function OptionalNumberInput({ value, onChange, ...props }: {
  value?: number;
  onChange: (v: number | undefined) => void;
  [k: string]: any;
}) {
  const [local, setLocal] = useState(value === undefined ? "" : String(value));
  return (
    <Input
      {...props}
      type="number"
      inputMode="decimal"
      value={local}
      onChange={(e) => {
        setLocal(e.target.value);
        const n = parseFloat(e.target.value);
        onChange(isNaN(n) ? undefined : n);
      }}
    />
  );
}

// Champ avec son libellé : l'enfant reçoit l'identifiant qui les relie
export function Champ({ label, className, children }: { label: string; className?: string; children: (id: string) => React.ReactNode }) {
  const id = useId();
  return (
    <div className={cn("space-y-2", className)}>
      <Label htmlFor={id} className="text-muted-foreground">{label}</Label>
      {children(id)}
    </div>
  );
}

// Grand montant souligné, pour les chiffres qu'on modifie le plus souvent
export function GrandMontant({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <Champ label={label} className="min-w-0">
      {(id) => (
        <div className="flex items-baseline gap-1.5 border-b-2 border-foreground/70 pb-1 focus-within:border-ring">
          <NumberInput
            id={id} value={value} min={0} step="any" onChange={onChange}
            className="h-10 min-w-0 rounded-none border-0 bg-transparent px-0 py-0 text-2xl font-semibold focus-visible:ring-0 focus-visible:ring-offset-0"
          />
          <span className="text-lg text-muted-foreground">€</span>
        </div>
      )}
    </Champ>
  );
}

export function TauxField({ label, value, onChange, presets, min, max, step = 0.1 }: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  presets: { label: string; value: number }[];
  min: number;
  max: number;
  step?: number;
}) {
  const id = useId();
  return (
    <div>
      <div className="flex items-center justify-between gap-4">
        <Label htmlFor={id} className="text-muted-foreground">{label}</Label>
        <div className="flex items-center gap-1.5">
          <NumberInput id={id} value={value} onChange={onChange} step={step} className="h-10 w-24 text-right text-base font-semibold" />
          <span className="text-muted-foreground">%</span>
        </div>
      </div>
      <input
        type="range" aria-label={`${label}, curseur`} min={Math.min(min, value)} max={Math.max(max, value)} step={step} value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="mt-2 block h-8 w-full cursor-pointer accent-[hsl(var(--accent-strong))]"
      />
      <div className="mt-1 flex flex-wrap gap-2">
        {presets.map((p) => (
          <button
            key={p.label} type="button" aria-pressed={value === p.value} onClick={() => onChange(p.value)}
            className={cn(
              "min-h-9 rounded-full border px-3 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              value === p.value ? "border-primary bg-primary text-primary-foreground" : "text-muted-foreground hover:border-foreground hover:text-foreground",
            )}
          >
            {p.label} {fmtTaux(p.value)}
          </button>
        ))}
      </div>
    </div>
  );
}

// Mois et année. Une année en cours de frappe n'est transmise qu'une fois complète.
export function MoisField({ value, onChange, label }: { value: string; onChange: (ym: string) => void; label: string }) {
  const [annee, mois] = value.split("-");
  const [local, setLocal] = useState(annee);
  return (
    <div className="flex gap-2">
      <select
        aria-label={`${label}, mois`} value={mois} onChange={(e) => onChange(`${annee}-${e.target.value}`)}
        className="h-10 min-w-0 flex-1 rounded-[10px] border border-input bg-background px-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {MONTHS_SHORT_FR.map((m, i) => <option key={m} value={String(i + 1).padStart(2, "0")}>{m}</option>)}
      </select>
      <Input
        type="number" aria-label={`${label}, année`} value={local} className="w-20"
        onChange={(e) => {
          setLocal(e.target.value);
          if (/^20\d\d$/.test(e.target.value)) onChange(`${e.target.value}-${mois}`);
        }}
        onBlur={() => setLocal(annee)}
      />
    </div>
  );
}

export function ColorDot({ color, onChange }: { color: string; onChange: (c: string) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative flex-shrink-0">
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); setOpen((o) => !o); }}
        className="block h-3.5 w-3.5 rounded-full ring-1 ring-foreground/25 transition-transform hover:scale-125 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        style={{ background: color }}
        aria-label="Changer la couleur"
        aria-expanded={open}
      />
      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute left-0 top-full z-50 mt-2 w-[136px] rounded-lg border bg-card p-2.5 shadow-xl">
            <div className="mb-2 grid grid-cols-4 gap-1.5">
              {PRESET_COLORS.map((c) => (
                <button
                  key={c} type="button" aria-label={`Couleur ${c}`}
                  onClick={() => { onChange(c); setOpen(false); }}
                  className={`h-6 w-6 rounded-full transition-transform hover:scale-110 ${color === c ? "ring-2 ring-foreground ring-offset-1" : ""}`}
                  style={{ background: c }}
                />
              ))}
            </div>
            <input
              type="color" value={color} onChange={(e) => onChange(e.target.value)}
              className="h-6 w-full cursor-pointer rounded border-0" title="Couleur personnalisée"
            />
          </div>
        </>
      )}
    </div>
  );
}

// Question posée quand on quitte avec des modifications en cours
export function BarreAbandon({ onAbandonner, onRester }: { onAbandonner: () => void; onRester: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-3">
      <span className="text-sm font-medium">Abandonner tes modifications ?</span>
      <div className="flex gap-2">
        <button type="button" onClick={onAbandonner} className="min-h-10 rounded-full px-4 text-sm font-medium text-negative hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Abandonner</button>
        <button type="button" autoFocus onClick={onRester} className="min-h-10 rounded-full bg-secondary px-4 text-sm font-medium hover:bg-secondary/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Continuer</button>
      </div>
    </div>
  );
}

// Suppression en deux temps
export function BoutonSupprimer({ label, onSupprimer }: { label: string; onSupprimer: () => void }) {
  const [confirme, setConfirme] = useState(false);
  const style = "min-h-10 rounded-full text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
  if (!confirme) return <button type="button" onClick={() => setConfirme(true)} className={`${style} text-negative hover:underline`}>{label}</button>;
  return (
    <div role="alert" className="flex flex-wrap items-center gap-2">
      <span className="text-sm">Supprimer pour de bon ?</span>
      <button type="button" onClick={onSupprimer} className={`${style} bg-destructive px-4 text-destructive-foreground`}>Supprimer</button>
      <button type="button" onClick={() => setConfirme(false)} className={`${style} px-3 hover:bg-accent`}>Garder</button>
    </div>
  );
}
