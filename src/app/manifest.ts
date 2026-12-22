import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "LIBRARY — Private reading room",
    short_name: "LIBRARY",
    description: "A private digital library for PDF books, highlights, notes and reading progress.",
    start_url: "/dashboard",
    display: "standalone",
    background_color: "#0d0c0b",
    theme_color: "#0d0c0b",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
    ],
  };
}
