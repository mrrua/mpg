import type { Metadata, Viewport } from "next";
import "@fontsource-variable/archivo/wdth.css";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "mpg", template: "%s | mpg" },
  description: "Track fuel, service and what each mile costs.",
  appleWebApp: { capable: true, title: "mpg" },
  // Yellow on near-black: phones set to dark icons swap a light background for black, which hid dark letters.
  // Raise v when the artwork changes, so nobody saves an old cached copy.
  icons: { icon: "/icon-192.png?v=2", apple: "/apple-touch-icon.png?v=2" },
};
export const viewport: Viewport = {
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#eceef2" },
    { media: "(prefers-color-scheme: dark)", color: "#0c0e11" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
