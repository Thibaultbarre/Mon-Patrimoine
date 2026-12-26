"use client";

import { useEffect, useMemo, useState } from "react";
import { useAuth, useClerk } from "@clerk/nextjs";
import { fmtArrondi } from "@/components/horizon";
import { duree } from "@/lib/format";
import { projectCagnotte } from "@/lib/placements";
import { type Scenario, enEurosConstants } from "@/lib/scenarios";

const EXEMPLE = { id: 0, name: "Exemple", montant: 20_000, mensuel: 300, taux: 5 };
const MAX = 40;      // années sur toute la largeur
const DEPART = 25;   // année montrée à l'arrivée

function LogoGoogle() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className="h-5 w-5 flex-shrink-0">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59A14.5 14.5 0 0 1 9.77 24c0-1.6.27-3.14.76-4.59l-7.98-6.19A23.9 23.9 0 0 0 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

function BoutonGoogle() {
  const clerk = useClerk();
  const { isLoaded } = useAuth();
  const [etat, setEtat] = useState<"" | "ouverture" | "erreur">("");
  // Une connexion annulée ou refusée chez Google ramène ici, avec l'erreur
  const refuse = isLoaded && !!clerk.client?.signIn?.firstFactorVerification?.error;

  async function continuer() {
    setEtat("ouverture");
    try {
      await clerk.client!.signIn.authenticateWithRedirect({
        strategy: "oauth_google", redirectUrl: "/sign-in/sso-callback", redirectUrlComplete: "/",
      });
    } catch {
      setEtat("erreur");
    }
  }

  // Retour arrière depuis Google : la page réapparaît telle quelle, le bouton doit être de nouveau utilisable
  useEffect(() => {
    const reprendre = (e: PageTransitionEvent) => { if (e.persisted) setEtat(""); };
    window.addEventListener("pageshow", reprendre);
    return () => window.removeEventListener("pageshow", reprendre);
  }, []);

  return (
    <div>
      <button
        type="button" onClick={continuer} disabled={!isLoaded || etat === "ouverture"}
        className="inline-flex min-h-14 w-full items-center justify-center gap-3 rounded-full bg-white px-7 text-base font-semibold text-[#10243A] transition-colors hover:bg-[#E4EEF1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F7C325] focus-visible:ring-offset-4 focus-visible:ring-offset-horizon disabled:cursor-wait sm:w-auto"
      >
        <LogoGoogle />
        {etat === "ouverture" ? "Ouverture de Google…" : "Continuer avec Google"}
      </button>
      {etat !== "ouverture" && (etat === "erreur" || refuse) && (
        <p role="alert" className="mt-3 text-sm font-medium text-[#F7C325]">La connexion avec Google n&apos;a pas abouti. Réessaie, ou choisis un autre compte Google.</p>
      )}
    </div>
  );
}

// La courbe du produit, manipulable avant même de se connecter
function Essai() {
  const [annee, setAnnee] = useState(0);

  // À l'arrivée, le temps avance tout seul une fois, pour montrer que la courbe se manipule
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setAnnee(DEPART); return; }
    let image = 0;
    let debut: number | null = null;
    const avancer = (t: number) => {
      debut ??= t;
      const p = Math.min(1, (t - debut) / 1600);
      setAnnee(DEPART * (1 - (1 - p) ** 3));
      if (p < 1) image = requestAnimationFrame(avancer);
    };
    image = requestAnimationFrame(avancer);
    const arreter = () => cancelAnimationFrame(image);
    window.addEventListener("pointerdown", arreter, { once: true });
    window.addEventListener("keydown", arreter, { once: true });
    return () => { arreter(); window.removeEventListener("pointerdown", arreter); window.removeEventListener("keydown", arreter); };
  }, []);

  const { courbe, bande, valeur } = useMemo(() => {
    const serie = (scenario: Scenario) => projectCagnotte(EXEMPLE, MAX, { scenario }).map(enEurosConstants);
    const probable = serie("probable"), prudent = serie("prudent"), optimiste = serie("optimiste");
    const haut = optimiste[MAX * 12] * 1.2; // de la place pour le montant au-dessus de la fourchette
    const mois = Array.from({ length: MAX * 2 + 1 }, (_, i) => i * 6);
    const pt = (s: number[]) => (m: number) => `${(m / (MAX * 12) * 1000).toFixed(1)} ${(1000 - s[m] / haut * 1000).toFixed(1)}`;
    return {
      courbe: `M${mois.map(pt(probable)).join(" L")}`,
      bande: `M${mois.map(pt(optimiste)).join(" L")} L${[...mois].reverse().map(pt(prudent)).join(" L")} Z`,
      valeur: (a: number) => {
        const m = Math.round(a * 12);
        return { v: probable[m], y: 100 - probable[m] / haut * 100, yBande: 100 - optimiste[m] / haut * 100 };
      },
    };
  }, []);

  const x = annee / MAX * 100;
  const { v, y, yBande } = valeur(annee);
  const an = Math.round(annee);
  const texte = an === 0 ? "Aujourd'hui" : `Dans ${duree(an)}`;

  return (
    <div className="relative min-h-[320px] flex-1 select-none lg:absolute lg:bottom-[3.4rem] lg:left-[38%] lg:right-0 lg:top-[8%] lg:min-h-0">
      <svg viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true" className="absolute inset-0 h-full w-full">
        <path d={courbe} fill="none" stroke="#FFFFFF" strokeOpacity={0.22} strokeWidth={2} strokeDasharray="2 7" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="absolute inset-0" style={{ clipPath: `inset(0 ${100 - x}% 0 0)` }}>
        <svg viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true" className="h-full w-full">
          <path d={bande} fill="#5CC3D6" fillOpacity={0.3} />
          <path d={courbe} fill="none" stroke="#F7C325" strokeWidth={4} vectorEffect="non-scaling-stroke" />
        </svg>
      </div>

      <span aria-hidden="true" className="pointer-events-none absolute left-0 h-3 w-3 -translate-y-1/2 rounded-full bg-white max-lg:hidden lg:-ml-1.5" style={{ top: `${valeur(0).y}%` }} />
      <p aria-hidden="true" className="pointer-events-none absolute right-full mr-5 hidden -translate-y-1/2 whitespace-nowrap text-sm font-medium lg:block" style={{ top: `${valeur(0).y}%` }}>
        {`Aujourd'hui, ${fmtArrondi(EXEMPLE.montant)}`}
      </p>

      <input
        type="range" min={0} max={MAX} step={1} value={an} onChange={(e) => setAnnee(Number(e.target.value))}
        aria-label="Avancer dans le temps, exemple" aria-valuetext={`${texte}, ${fmtArrondi(v)}`}
        className="essai-temps peer absolute inset-0 z-10 h-full w-full cursor-ew-resize"
      />
      <span aria-hidden="true" className="pointer-events-none absolute w-px bg-white/30" style={{ left: `${x}%`, top: `${y}%`, bottom: 0 }} />
      <span
        aria-hidden="true" style={{ left: `${x}%`, top: `${y}%` }}
        className="pointer-events-none absolute -ml-4 -mt-4 h-8 w-8 rounded-full border-[7px] border-[#F7C325] bg-horizon peer-focus-visible:ring-2 peer-focus-visible:ring-white peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-horizon"
      />
      <div
        aria-hidden="true" className="pointer-events-none absolute whitespace-nowrap pb-4"
        style={{ left: `${x}%`, top: `min(${y}% - 1rem, ${yBande}%)`, transform: `translate(${-Math.min(94, Math.max(6, x))}%, -100%)` }}
      >
        <p className="text-base font-medium text-horizon-soft">{texte}</p>
        <p className="mt-1 text-[clamp(1.9rem,3.4vw,3rem)] font-[650] leading-none tracking-[-0.03em] [font-stretch:112%]">{fmtArrondi(v)}</p>
      </div>
    </div>
  );
}

export function Accueil() {
  return (
    <main className="relative flex min-h-dvh flex-col overflow-hidden bg-horizon text-white">
      <div className="pointer-events-none relative z-20 px-6 pt-7 sm:px-12 sm:pt-10 lg:px-16 [&_button]:pointer-events-auto">
        <p className="text-lg font-semibold tracking-tight">Mon Patrimoine</p>
        <h1 className="mt-10 text-[clamp(2.1rem,min(6.2vw,11.5vh),5.6rem)] font-[680] leading-[0.98] tracking-[-0.04em] [font-stretch:118%] sm:mt-[min(9vh,6rem)]">
          <span className="block">Ce que tu as.</span> <span className="block">Ce que tu auras.</span>
        </h1>
        <p className="mt-6 max-w-[36ch] text-lg leading-relaxed text-horizon-soft">
          Livrets, ETF, cryptos, appartement : un seul chiffre, net de dettes. Puis avance dans le temps pour voir où il te mène.
        </p>
        <div className="mt-8"><BoutonGoogle /></div>
        <p className="mt-4 max-w-[38ch] text-sm leading-relaxed text-horizon-soft">
          Tu saisis tes montants toi-même : l&apos;outil ne se connecte à aucune banque.
        </p>
      </div>
      <div className="mt-14 flex flex-1 flex-col lg:mt-8 lg:justify-end">
        <Essai />
        <p className="relative z-20 bg-[#08283A] px-6 py-4 text-sm text-horizon-soft sm:px-12 lg:px-16">
          Fais glisser la courbe. Exemple avec 20 000 € au départ, 300 € par mois et 5 % par an, en euros d&apos;aujourd&apos;hui. Ce n&apos;est pas une promesse.
        </p>
      </div>
    </main>
  );
}
