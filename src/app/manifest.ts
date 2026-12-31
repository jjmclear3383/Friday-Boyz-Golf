import type { MetadataRoute } from "next";
import branding from "@/lib/branding.json";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: branding.name,
    short_name: branding.shortName,
    description: branding.description,
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    theme_color: branding.themeColor,
    background_color: branding.backgroundColor,
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
