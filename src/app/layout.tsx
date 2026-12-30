import type { Metadata, Viewport } from "next";
import { connection } from "next/server";
import type { ReactNode } from "react";
import "@fontsource-variable/red-hat-display";
import "@fontsource-variable/red-hat-text";
import "@fontsource-variable/red-hat-mono";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "CyberLab: learn cybersecurity by doing it", template: "%s | CyberLab" },
  description: "Structured cybersecurity lessons with simulated terminals, investigations and web labs, from the first command to security engineering.",
};
export const viewport: Viewport = { themeColor: "#0b0f14" };

export default async function RootLayout({ children }: { children: ReactNode }) {
  // The Content Security Policy uses a new nonce per request, so pages cannot be prerendered.
  await connection();
  return (
    <html lang="en">
      <body className="font-sans antialiased">
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-control focus:bg-accent focus:px-4 focus:py-2 focus:font-semibold focus:text-ground">Skip to content</a>
        {children}
      </body>
    </html>
  );
}
