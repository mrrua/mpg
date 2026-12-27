import type { Metadata, Viewport } from "next";
import "@fontsource-variable/overpass/wght.css";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "mpg", template: "%s | mpg" },
  description: "Track fuel, service and what each mile costs.",
  appleWebApp: { capable: true, title: "mpg" },
  icons: { icon: "/icon-192.png", apple: "/apple-touch-icon.png" },
};
export const viewport: Viewport = {
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f3f5f2" },
    { media: "(prefers-color-scheme: dark)", color: "#101512" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
