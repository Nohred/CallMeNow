import type { MetadataRoute } from "next";

/* Web app manifest: installable from the browser on iPhone and Android. Colors mirror the design tokens. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "CallMeNow",
    short_name: "CallMeNow",
    description: "Find the hours you're both free, across Mexico and the Netherlands.",
    start_url: "/home",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f4f7fa",
    theme_color: "#e4f2f8",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
