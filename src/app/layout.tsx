import type { Metadata, Viewport } from "next";
import "@fontsource/big-shoulders-display/800";
import "@fontsource/work-sans/400";
import "@fontsource/work-sans/500";
import "@fontsource/work-sans/600";
import "@fontsource/yellowtail/400";
import "./globals.css";
import Link from "next/link";
import { Nav } from "@/components/Nav";
import { InstallApp } from "@/components/InstallApp";
import { getRepo } from "@/lib/repo";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.SITE_URL ?? "https://urbancuts.com.ar"),
  title: { default: "UrbanCuts · Reservá tu corte", template: "%s · UrbanCuts" },
  description: "Reservá tu corte en UrbanCuts las 24 horas. Elegí barbero y horario, y juntá sellos para tu corte gratis.",
  applicationName: "UrbanCuts",
  appleWebApp: { capable: true, title: "UrbanCuts", statusBarStyle: "black-translucent" },
  openGraph: { title: "UrbanCuts · Reservá tu corte", description: "Turnos online las 24 horas.", locale: "es_AR", type: "website" },
};

export const dynamic = "force-dynamic";

export const viewport: Viewport = { themeColor: "#121317", viewportFit: "cover" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const shop = await getRepo().getShop();
  return (
    <html lang="es-AR">
      <body>
        <header className="top">
          <div className="wrap">
            <Link className="logo" href="/" aria-label="UrbanCuts, inicio">Urban Cuts</Link>
            <Nav />
            <InstallApp />
          </div>
          <div className="pole" />
        </header>
        <main>{children}</main>
        <footer className="foot band">
          <div className="wrap">
            <b style={{ color: "#fff" }}>{shop.name}</b>
            {shop.address && <> · {shop.address}</>}
            {shop.instagram && <> · <a href={`https://instagram.com/${shop.instagram}`} target="_blank" rel="noopener">@{shop.instagram}</a></>}
            {shop.whatsapp && <> · WhatsApp {shop.whatsapp}</>}
            <Link href="/panel" style={{ float: "right", color: "#8a8d94" }}>Panel</Link>
          </div>
        </footer>
      </body>
    </html>
  );
}
