import { auth } from "@clerk/nextjs/server";
import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

const supabase = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_KEY!
);

export async function GET() {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data, error } = await supabase
    .from("user_data")
    .select("data, updated_at")
    .eq("user_id", userId)
    .single();

  if (error && error.code !== "PGRST116") {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ data: data?.data ?? null, updatedAt: data?.updated_at ?? null });
}

export async function POST(request: Request) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  // `baseUpdatedAt` : version que la page avait chargée. Si la base a changé depuis (autre onglet, autre
  // appareil), on refuse l'écriture pour ne pas écraser des données plus récentes.
  const body = await request.json();
  if (!body || typeof body.data !== "object" || body.data === null || body.baseUpdatedAt === undefined) {
    return NextResponse.json({ error: "Page périmée" }, { status: 409 });
  }

  const row = { data: body.data, updated_at: new Date().toISOString() };
  const { data, error } = body.baseUpdatedAt === null
    ? await supabase.from("user_data").insert({ user_id: userId, ...row }).select("updated_at")
    : await supabase.from("user_data").update(row).eq("user_id", userId).eq("updated_at", body.baseUpdatedAt).select("updated_at");

  if (error && error.code !== "23505") return NextResponse.json({ error: error.message }, { status: 500 });
  if (error || !data?.length) return NextResponse.json({ error: "Données modifiées ailleurs" }, { status: 409 });

  return NextResponse.json({ updatedAt: data[0].updated_at });
}
