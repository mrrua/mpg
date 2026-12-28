import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "mpg",
    short_name: "mpg",
    description: "Track fuel, service and what each mile costs.",
    start_url: "/garage",
    display: "standalone",
    background_color: "#14161a",
    theme_color: "#ffc21a",
    icons: [
      { src: "/icon-192.png?v=2", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png?v=2", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable.png?v=2", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
