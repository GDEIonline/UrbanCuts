"use client";

import { useEffect, useRef, useState } from "react";

// Botón "Instalar app": en Chrome, Edge y Android abre el instalador del navegador;
// en iPhone/iPad, Safari de Mac y otros navegadores muestra los pasos para agregarla.

type PromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };
type Platform = "ios" | "mac-safari" | "android" | "desktop" | "firefox-desktop";

function detect(): Platform {
  const ua = navigator.userAgent;
  const ios = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  if (ios) return "ios";
  if (/android/i.test(ua)) return "android";
  if (/firefox/i.test(ua)) return "firefox-desktop";
  if (/macintosh/i.test(ua) && /safari/i.test(ua) && !/chrome|chromium|edg|opr/i.test(ua)) return "mac-safari";
  return "desktop";
}

const STEPS: Record<Exclude<Platform, "firefox-desktop">, { title: string; steps: string[] }> = {
  ios: { title: "Instalar en iPhone o iPad", steps: ["Tocá el botón Compartir (el cuadrado con la flecha hacia arriba).", "Elegí “Agregar a pantalla de inicio”.", "Tocá “Agregar”. El ícono de UrbanCuts queda junto a tus apps."] },
  "mac-safari": { title: "Instalar en la Mac", steps: ["En la barra de menú de Safari, abrí “Archivo”.", "Elegí “Agregar al Dock”.", "UrbanCuts queda como app en el Dock y en Aplicaciones."] },
  android: { title: "Instalar en Android", steps: ["Abrí el menú del navegador (los tres puntos ⋮).", "Elegí “Instalar app” o “Agregar a pantalla principal”.", "Confirmá. El ícono de UrbanCuts queda junto a tus apps."] },
  desktop: { title: "Instalar en la computadora", steps: ["En la barra de direcciones, tocá el ícono de instalar (una pantalla con una flecha), a la derecha.", "Si no aparece, abrí el menú del navegador (⋮) → “Transmitir, guardar y compartir” → “Instalar página como app”.", "Confirmá. UrbanCuts se abre en su propia ventana y queda en el escritorio."] },
};

export function InstallApp() {
  const [ready, setReady] = useState(false);
  const [platform, setPlatform] = useState<Platform>("desktop");
  const [installed, setInstalled] = useState(false);
  const [prompt, setPrompt] = useState<PromptEvent | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    const onPrompt = (e: Event) => { e.preventDefault(); setPrompt(e as PromptEvent); };
    const onInstalled = () => { setInstalled(true); setPrompt(null); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    // Se lee el navegador una sola vez al cargar (no existe del lado del servidor).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPlatform(detect()); setInstalled(standalone); setReady(true);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (!ready || installed || (platform === "firefox-desktop" && !prompt)) return null;

  async function install() {
    if (prompt) {
      await prompt.prompt();
      const { outcome } = await prompt.userChoice;
      if (outcome === "accepted") setInstalled(true);
      setPrompt(null);
    } else {
      dialog.current?.showModal();
    }
  }

  const help = platform === "firefox-desktop" ? STEPS.desktop : STEPS[platform];
  return (
    <>
      <button className="install" onClick={install} aria-haspopup={prompt ? undefined : "dialog"}>
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 3v12m0 0-5-5m5 5 5-5M5 21h14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
        Instalar app
      </button>
      <dialog ref={dialog} className="install-dlg" onClick={(e) => { if (e.target === dialog.current) dialog.current?.close(); }}>
        <h3>{help.title}</h3>
        <ol>{help.steps.map((s) => <li key={s}>{s}</li>)}</ol>
        <form method="dialog"><button className="btn dark">Entendido</button></form>
      </dialog>
    </>
  );
}
