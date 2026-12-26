"use client";

import { Area, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import * as SliderPrimitive from "@radix-ui/react-slider";
import { GrapheTactile } from "@/components/graphe-tactile";
import { Switch } from "@/components/ui/switch";

export interface PointHorizon {
  mois: number;
  label: string;
  prudent: number;
  probable: number;
  optimiste: number;
  avant?: number;   // projection sans les modifications en cours
}

const TICKS = [1, 10, 20, 30, 40, 50, 60];

// Un montant lointain n'est pas connu à l'euro près : on l'arrondit.
export function fmtArrondi(n: number): string {
  if (Math.abs(n) >= 1_000_000) return (n / 1_000_000).toLocaleString("fr-FR", { maximumFractionDigits: 2 }) + " M€";
  const pas = Math.abs(n) >= 10_000 ? 1000 : 100;
  return (Math.round(n / pas) * pas || 0).toLocaleString("fr-FR") + " €";
}

const fmtExact = (n: number) => (Math.round(n) || 0).toLocaleString("fr-FR") + " €";

function fmtAxe(n: number): string {
  if (n === 0) return "0";
  return Math.abs(n) >= 1_000_000
    ? (n / 1_000_000).toLocaleString("fr-FR", { maximumFractionDigits: 1 }) + "\u00a0M€"
    : Math.round(n / 1000).toLocaleString("fr-FR") + "\u00a0k€";
}

function Infobulle({ active, payload }: any) {
  const p: PointHorizon | undefined = active && payload?.[0]?.payload;
  if (!p) return null;
  return (
    <div className="rounded-xl bg-white px-4 py-3 text-sm text-[#10243A] shadow-xl">
      <p className="mb-1.5 font-semibold first-letter:uppercase">{p.label}</p>
      {([["Optimiste", p.optimiste], ["Probable", p.probable], ["Prudent", p.prudent]] as const).map(([nom, v]) => (
        <p key={nom} className={`flex justify-between gap-6 ${nom === "Probable" ? "font-semibold" : "text-[#51677A]"}`}>
          <span>{nom}</span><span>{fmtArrondi(v)}</span>
        </p>
      ))}
    </div>
  );
}

export function Horizon({
  points, disponible, bloque, masques, years, maxYears, onYears, anneeDepart,
  constants, onConstants, interets, onInterets, versements, onVersements, btc,
}: {
  points: PointHorizon[];
  disponible: number;
  bloque: number;
  masques: string[];
  years: number;
  maxYears: number;
  onYears: (y: number) => void;
  anneeDepart: number;
  constants: boolean;
  onConstants: (v: boolean) => void;
  interets: boolean;
  onInterets: (v: boolean) => void;
  versements: boolean;
  onVersements: (v: boolean) => void;
  btc?: { actif: boolean; onChange: (v: boolean) => void; record: number; gain: number }; // absent sans bitcoin sous son record
}) {
  const fin = points[points.length - 1];
  const anneeFin = anneeDepart + years;
  const duree = `${years} an${years > 1 ? "s" : ""}`;
  const pasAnnees = Math.max(1, Math.ceil(years / 6));
  const ticks = Array.from({ length: Math.floor(years / pasAnnees) + 1 }, (_, i) => i * pasAnnees * 12);
  const data = points.map((p) => ({ ...p, fourchette: [p.prudent, p.optimiste] }));

  return (
    <section aria-label="Mon patrimoine net, aujourd'hui et demain" className="overflow-hidden rounded-[28px] bg-horizon text-white">
      <div className="fiche-entree grid gap-x-10 gap-y-8 px-6 pt-8 sm:grid-cols-2 sm:px-10 sm:pt-10">
        <div>
          <p className="text-base font-medium text-horizon-soft">{btc?.actif ? "Aujourd'hui, si le bitcoin était à son record" : "Aujourd'hui, net de dettes"}</p>
          <p className="chiffre mt-2">{fmtExact(points[0].probable)}</p>
          {btc?.actif && (
            <p className="mt-3 text-sm font-medium text-[#F7C325]" role="status">
              Simulation : bitcoin à {fmtExact(btc.record)}, soit +{fmtExact(btc.gain)} par rapport à aujourd&apos;hui
            </p>
          )}
          <p className="mt-3 text-sm text-horizon-soft">
            <span className="font-semibold text-white">{fmtExact(disponible)}</span> disponibles,{" "}
            <span className="font-semibold text-white">{fmtExact(bloque)}</span> bloqués
          </p>
          {masques.length > 0 && (
            <p className="mt-1 text-sm text-horizon-soft">Non compté, car masqué : {masques.join(", ")}</p>
          )}
        </div>
        <div className="sm:text-right" aria-live="polite">
          <p className="text-base font-medium text-horizon-soft">
            Dans {duree}, en {anneeFin}
          </p>
          <p className="chiffre mt-2">{fmtArrondi(fin.probable)}</p>
          <p className="mt-3 text-sm text-horizon-soft">
            {fin.optimiste - fin.prudent < 1 ? "Sans rendement, il n'y a pas de fourchette" : (
              <>
                Entre <span className="font-semibold text-white">{fmtArrondi(fin.prudent)}</span> (prudent) et{" "}
                <span className="font-semibold text-white">{fmtArrondi(fin.optimiste)}</span> (optimiste)
              </>
            )}
          </p>
        </div>
      </div>

      <GrapheTactile className="horizon-reveal mt-6 h-[260px] sm:h-[320px]">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 28, right: 0, left: 0, bottom: 0 }}>
            <XAxis
              dataKey="mois" type="number" domain={[0, years * 12]} ticks={ticks.filter((t) => t > 0 && t < years * 12)}
              tickFormatter={(m) => String(anneeDepart + m / 12)} tickLine={false} axisLine={false}
              tick={{ fill: "#A9C7D3", fontSize: 13 }} height={32}
            />
            <YAxis
              mirror orientation="left" tickCount={4} tickFormatter={fmtAxe} tickLine={false} axisLine={false}
              tick={{ fill: "#A9C7D3", fontSize: 13, dx: 16, dy: -9 }} width={1}
            />
            <ReferenceLine y={0} stroke="#FFFFFF" strokeOpacity={0.25} />
            <Tooltip content={<Infobulle />} cursor={{ stroke: "#FFFFFF", strokeOpacity: 0.5 }} />
            <Area dataKey="fourchette" type="monotone" fill="#5CC3D6" fillOpacity={0.3} stroke="none" activeDot={false} isAnimationActive={false} />
            {fin.avant !== undefined && <Line dataKey="avant" type="monotone" stroke="#FFFFFF" strokeOpacity={0.7} strokeWidth={2} strokeDasharray="5 6" dot={false} activeDot={false} isAnimationActive={false} />}
            <Line dataKey="probable" type="monotone" stroke="#F7C325" strokeWidth={3} dot={false} activeDot={{ r: 6, fill: "#F7C325", stroke: "#0C3247", strokeWidth: 2 }} isAnimationActive={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </GrapheTactile>

      <div className="px-6 pb-8 pt-4 sm:px-10">
        <SliderPrimitive.Root
          min={1} max={maxYears} step={1} value={[years]} onValueChange={([v]) => onYears(v)}
          className="relative flex h-7 w-full touch-none select-none items-center"
        >
          <SliderPrimitive.Track className="relative h-1.5 w-full grow rounded-full bg-white/20">
            <SliderPrimitive.Range className="absolute h-full rounded-full bg-[#F7C325]" />
          </SliderPrimitive.Track>
          <SliderPrimitive.Thumb
            aria-label="Horizon en années"
            className="block h-7 w-7 cursor-grab rounded-full border-[6px] border-[#F7C325] bg-horizon focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-horizon active:cursor-grabbing"
          />
        </SliderPrimitive.Root>
        <div className="relative mx-3.5 mt-1 h-8 text-sm text-horizon-soft">
          {TICKS.map((t) => (
            <button
              key={t} type="button" onClick={() => onYears(t)} aria-label={`Horizon ${t} an${t > 1 ? "s" : ""}`}
              className={`absolute -translate-x-1/2 rounded px-1.5 py-1 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${t === years ? "font-semibold text-white" : ""}`}
              style={{ left: `${((t - 1) / (maxYears - 1)) * 100}%` }}
            >
              {t === 1 ? "1 an" : t}
            </button>
          ))}
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-x-8 gap-y-4 text-sm">
          {([["Tenir compte de l'inflation", constants, onConstants], ["Intérêts composés", interets, onInterets], ["Épargne mensuelle", versements, onVersements], ...(btc ? [["Bitcoin à son record", btc.actif, btc.onChange] as const] : [])] as const).map(([nom, v, on]) => (
            <div key={nom} className="flex items-center gap-2.5">
              <Switch
                checked={v} onChange={on} aria-label={nom}
                className={`focus-visible:ring-white focus-visible:ring-offset-horizon ${v ? "bg-[#2F93AB]" : "bg-white/25"}`}
              />
              <span className={v ? "text-white" : "text-horizon-soft"}>{nom}</span>
            </div>
          ))}
        </div>
        <p className="mt-4 max-w-[70ch] text-sm text-horizon-soft">
          {constants
            ? `Dans ${duree}, tout coûtera plus cher. Le montant affiché correspond à ce que tu pourrais acheter avec aujourd'hui (inflation de 2 % par an).`
            : `C'est la somme que tu verrais sur tes comptes dans ${duree}. Elle paraît plus grosse, mais elle achètera moins qu'aujourd'hui.`}
          <br />
          Les impôts et les frais de vente ne sont pas encore retirés.
        </p>
      </div>
    </section>
  );
}
