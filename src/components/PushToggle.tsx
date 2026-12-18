"use client";

import { useEffect, useState, useTransition } from "react";
import { pushKeyAction, subscribePushAction, testPushAction, unsubscribePushAction } from "@/app/panel/actions";

// Activa los avisos en ESTE celular o computadora para quien está logueado en el panel.
type State = "loading" | "ios-install" | "unsupported" | "denied" | "off" | "on";

const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const standalone = () => window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
const supported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

const keyBytes = (b64: string) => Uint8Array.from(atob(b64.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((b64.length + 3) % 4)), (c) => c.charCodeAt(0));
const sameKey = (a: ArrayBuffer | null | undefined, b: Uint8Array) => !!a && a.byteLength === b.byteLength && new Uint8Array(a).every((x, i) => x === b[i]);

function deviceName() {
  const ua = navigator.userAgent;
  const os = /android/i.test(ua) ? "Android" : isIOS() ? "iPhone/iPad" : /windows/i.test(ua) ? "Windows" : /mac/i.test(ua) ? "Mac" : "Otro";
  const br = /edg/i.test(ua) ? "Edge" : /chrome|crios/i.test(ua) ? "Chrome" : /firefox|fxios/i.test(ua) ? "Firefox" : /safari/i.test(ua) ? "Safari" : "Navegador";
  return `${os} · ${br}`;
}

async function registration() {
  await navigator.serviceWorker.register("/sw.js");
  return navigator.serviceWorker.ready;
}

export function PushToggle() {
  const [state, setState] = useState<State>("loading");
  const [msg, setMsg] = useState("");
  const [busy, start] = useTransition();

  useEffect(() => {
    let live = true;
    (async () => {
      if (isIOS() && !standalone()) return "ios-install" as State;
      if (!supported()) return "unsupported" as State;
      if (Notification.permission === "denied") return "denied" as State;
      const reg = await registration();
      const sub = await reg.pushManager.getSubscription();
      if (!sub || Notification.permission !== "granted") return "off" as State;
      // Ya estaba activado: se vuelve a registrar en el servidor con quien está logueado ahora.
      const key = keyBytes(await pushKeyAction());
      if (!sameKey(sub.options.applicationServerKey, key)) { await sub.unsubscribe(); return "off" as State; }
      await subscribePushAction(sub.toJSON(), deviceName());
      return "on" as State;
    })()
      .then((s) => live && setState(s))
      .catch(() => live && setState("off"));
    return () => { live = false; };
  }, []);

  const enable = () => start(async () => {
    setMsg("");
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") { setState(perm === "denied" ? "denied" : "off"); return; }
      const reg = await registration();
      const old = await reg.pushManager.getSubscription();
      if (old) await old.unsubscribe();
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(await pushKeyAction()) });
      const r = await subscribePushAction(sub.toJSON(), deviceName());
      if (!r.ok) throw new Error();
      setState("on");
      setMsg("Listo. Te vamos a avisar acá cuando haya reservas o cancelaciones.");
    } catch {
      setMsg("No se pudo activar. Probá de nuevo en un rato.");
    }
  });

  const disable = () => start(async () => {
    const reg = await registration();
    const sub = await reg.pushManager.getSubscription();
    await unsubscribePushAction(sub?.endpoint ?? "");
    await sub?.unsubscribe();
    setState("off");
    setMsg("Avisos apagados en este dispositivo.");
  });

  const test = () => start(async () => {
    const n = await testPushAction();
    setMsg(n ? "Aviso de prueba enviado. Debería llegarte en unos segundos." : "No se pudo enviar. Apagá y volvé a activar los avisos.");
  });

  if (state === "loading") return null;

  return (
    <div className={`pushbar ${state === "on" ? "on" : ""}`}>
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15L6 16zm4 4a2 2 0 0 0 4 0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /></svg>
      <div className="pushtxt">
        {state === "on" && <><b>Avisos activados en este dispositivo.</b> <span>Te avisamos de reservas, cancelaciones y cambios.</span></>}
        {state === "off" && <><b>Recibí avisos en este celular</b> <span>cuando te reservan, cancelan o reprograman un turno.</span></>}
        {state === "ios-install" && <><b>Para recibir avisos en el iPhone</b> <span>primero instalá la app (Compartir → “Agregar a pantalla de inicio”), abrila desde el ícono y entrá al panel.</span></>}
        {state === "denied" && <><b>Los avisos están bloqueados.</b> <span>Habilitalos en los ajustes del navegador para este sitio (Notificaciones → Permitir) y recargá.</span></>}
        {state === "unsupported" && <><b>Este navegador no admite avisos.</b> <span>Usá Chrome en Android o la app instalada en iPhone.</span></>}
        {msg && <span className="pushmsg">{msg}</span>}
      </div>
      <div className="btns">
        {state === "off" && <button className="btn sm" onClick={enable} disabled={busy}>{busy ? "Activando…" : "Activar avisos"}</button>}
        {state === "on" && <>
          <button className="btn alt sm" onClick={test} disabled={busy}>Probar</button>
          <button className="btn alt sm" onClick={disable} disabled={busy}>Apagar</button>
        </>}
      </div>
    </div>
  );
}
