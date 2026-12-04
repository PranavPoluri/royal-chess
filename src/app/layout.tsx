import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { AppProviders } from "@/components/providers";
import SiteChrome from "@/components/layout/SiteChrome";

export const metadata: Metadata = {
  title: "Royal Chess · Think Like a King. Play Like a Legend.",
  description:
    "Royal Chess is a premium global chess arena: ranked online multiplayer, private rooms, five engine strengths, coin chambers, academy lessons, verified openings and traps.",
  keywords: ["chess", "online chess", "chess arena", "chess academy", "play chess online"],
  openGraph: {
    title: "Royal Chess — The Ultimate Global Chess Arena",
    description: "Think Like a King. Play Like a Legend. Ranked multiplayer, coin chambers, academy and arcade gauntlet.",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#150d08",
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Cinzel:wght@500;600;700;800&family=Cormorant+Garamond:ital,wght@0,400;0,600;0,700;1,400&family=Inter:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="antialiased">
        <AppProviders>
          <SiteChrome>{children}</SiteChrome>
        </AppProviders>
      </body>
    </html>
  );
}
