import type { Metadata, Viewport } from "next";
import { Cormorant_Garamond, Inter } from "next/font/google";
import { Providers } from "@/components/providers";
import { getSiteUrl } from "@/server/config";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

const cormorant = Cormorant_Garamond({
  variable: "--font-cormorant",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  style: ["normal", "italic"],
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(getSiteUrl()),
  title: {
    default: "LIBRARY — Your private reading room",
    template: "%s · LIBRARY",
  },
  description:
    "A private digital library for your PDF books. Read without distraction, keep highlights and notes, and understand your reading habits.",
  applicationName: "LIBRARY",
  keywords: ["digital library", "PDF reader", "reading notes", "book highlights", "personal library"],
  authors: [{ name: "LIBRARY" }],
  icons: {
    icon: [{ url: "/icon.svg", type: "image/svg+xml" }],
    shortcut: ["/icon.svg"],
  },
  manifest: "/manifest.webmanifest",
  openGraph: {
    type: "website",
    siteName: "LIBRARY",
    title: "LIBRARY — Your private reading room",
    description:
      "Upload your PDF books, read them in a calm reader, and keep highlights, notes and reading stats in one private place.",
  },
  twitter: {
    card: "summary_large_image",
    title: "LIBRARY — Your private reading room",
    description: "A private, distraction-free home for your PDF books and reading notes.",
  },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#0d0c0b" },
    { media: "(prefers-color-scheme: light)", color: "#f6f1e7" },
  ],
  colorScheme: "dark light",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${inter.variable} ${cormorant.variable} h-full antialiased`}
    >
      <body className="flex min-h-svh flex-col overflow-x-hidden bg-background font-sans text-foreground">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
