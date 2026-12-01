import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "MassageGo",
    short_name: "MassageGo",
    description: "A calm place for masseurs and clients to meet.",
    start_url: "/",
    display: "standalone",
    background_color: "#f5f2f8",
    theme_color: "#7e22ce",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
