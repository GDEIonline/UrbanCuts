import type { MetadataRoute } from "next";

// Hace que la página se pueda instalar como app desde el navegador (celular y computadora).
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "UrbanCuts · Reservas",
    short_name: "UrbanCuts",
    description: "Reservá tu corte en UrbanCuts las 24 horas, mirá tu turno y tu cartón de sellos.",
    lang: "es-AR",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#ffffff",
    theme_color: "#121317",
    categories: ["lifestyle", "business"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Reservar", url: "/", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Mi turno", url: "/mi-turno", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Cartón de sellos", url: "/sellos", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Panel del negocio", url: "/panel", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
