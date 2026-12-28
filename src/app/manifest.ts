import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "mpg",
    short_name: "mpg",
    description: "Track fuel, service and what each mile costs.",
    start_url: "/garage",
    display: "standalone",
    background_color: "#ffc21a",
    theme_color: "#ffc21a",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
