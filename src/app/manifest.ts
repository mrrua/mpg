import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "mpg",
    short_name: "mpg",
    description: "Track fuel, service and what each mile costs.",
    start_url: "/garage",
    display: "standalone",
    background_color: "#f3f5f2",
    theme_color: "#00603c",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
