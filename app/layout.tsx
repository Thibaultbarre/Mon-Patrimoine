import type { Metadata } from "next";
import "@fontsource-variable/mona-sans/wdth.css";
import "./globals.css";
import { ClerkProvider } from "@clerk/nextjs";

export const metadata: Metadata = {
  title: "Mon Patrimoine",
  description: "Tableau de bord de projections patrimoniales",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <ClerkProvider>
      <html lang="fr">
        <body>
          {children}
        </body>
      </html>
    </ClerkProvider>
  );
}
