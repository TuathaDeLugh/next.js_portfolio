import type { Metadata, Viewport } from "next";
import { Archivo } from "next/font/google";
import "./globals.css";
import { SessionProvider } from "@/components/Providers";
import { ThemeScript, ThemeSync } from "@/components/ui/ThemeToggle";
import Toasts from "@/components/ui/Toasts";
import { site } from "@/lib/site";

const archivo = Archivo({
  subsets: ["latin"],
  axes: ["wdth"],
  variable: "--font-archivo",
  display: "swap",
});

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#E6EEF2" },
    { media: "(prefers-color-scheme: dark)", color: "#0B1936" },
  ],
  viewportFit: "cover",
};

export const metadata: Metadata = {
  title: {
    default: `${site.name}, web developer in Surat`,
    template: `%s | ${site.name}`,
  },
  description:
    "Umang Sailor builds web apps with React, Next.js, Node.js and MongoDB. Projects, experience and contact details.",
  manifest: "/manifest.webmanifest",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={archivo.variable} suppressHydrationWarning>
      <head>
        <ThemeScript />
      </head>
      <body>
        <SessionProvider>{children}</SessionProvider>
        <ThemeSync />
        <Toasts />
      </body>
    </html>
  );
}
