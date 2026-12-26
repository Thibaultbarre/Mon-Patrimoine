import type { Metadata } from "next";
import { SignIn } from "@clerk/nextjs";
import { Accueil } from "@/components/accueil";

export const metadata: Metadata = { title: "Connexion | Mon Patrimoine" };

// /sign-in montre notre page. Les étapes suivantes (retour de Google, vérification) restent gérées par Clerk.
export default async function SignInPage({ params }: { params: Promise<{ "sign-in"?: string[] }> }) {
  if (!(await params)["sign-in"]?.length) return <Accueil />;
  return (
    <main className="flex min-h-dvh items-center justify-center bg-horizon px-4">
      <SignIn />
    </main>
  );
}
