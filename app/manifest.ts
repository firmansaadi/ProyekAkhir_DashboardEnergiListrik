import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "MiTS Energy Monitoring System",
    short_name: "MiTS Energy",
    description:
      "Sistem Informasi Monitoring & Manajemen Energi Listrik Workshop PT Mekatrika Integra Solusindo",
    start_url: "/overview",
    display: "standalone",
    background_color: "#f8fafc",
    theme_color: "#436ca9",
    orientation: "portrait-primary",
    icons: [
      {
        src: "/icons/icon-192x192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512x512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-maskable-512x512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
