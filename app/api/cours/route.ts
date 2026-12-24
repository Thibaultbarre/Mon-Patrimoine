import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { type Cours, estSymbole, lireCours } from "@/lib/etf";

// Cours des ETF. Passe par le serveur car Yahoo Finance refuse les appels depuis une autre page web.
export async function GET(request: Request) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const symboles = [...new Set((new URL(request.url).searchParams.get("symboles") ?? "").split(","))].filter(estSymbole).slice(0, 20);
  const cours: Cours = {};
  await Promise.all(symboles.map(async (s) => {
    try {
      const res = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${s}?interval=1d&range=1d`, {
        headers: { "User-Agent": "Mozilla/5.0" },
        next: { revalidate: 300 },
        signal: AbortSignal.timeout(8000),
      });
      const c = res.ok ? lireCours(await res.json()) : null;
      if (c) cours[s] = c;
    } catch {} // un ETF sans réponse garde son dernier cours connu
  }));
  return NextResponse.json(cours);
}
