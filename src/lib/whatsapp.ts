import "server-only";
import { getRepo } from "./repo";

// Envío de mensajes por la API oficial de WhatsApp (WhatsApp Cloud API de Meta).
// Para mensajes que inicia el negocio, WhatsApp exige plantillas aprobadas por Meta.
// Variables (en Cloudflare):
//   WHATSAPP_TOKEN     → token permanente (Secret)
//   WHATSAPP_PHONE_ID  → "Phone number ID" del número del negocio
//   WHATSAPP_LANG      → idioma de las plantillas (por defecto es_AR)
// Sin token configurado no se envía nada: se registra como "skipped".

const API = "https://graph.facebook.com/v26.0";

export const whatsappReady = () => Boolean(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_ID);

/** Teléfono argentino → formato internacional que usa WhatsApp (549 + área + número). */
export function toWhatsAppNumber(phone: string) {
  const d = phone.replace(/\D/g, "").replace(/^0/, "");
  if (d.startsWith("549")) return d;
  if (d.startsWith("54")) return "549" + d.slice(2);
  // Número local de 10 dígitos (área + número). Si lo cargaron con el 15 (12 dígitos), se lo saca.
  if (d.length === 12) {
    for (const area of [2, 3, 4]) if (d.slice(area, area + 2) === "15") return "549" + d.slice(0, area) + d.slice(area + 2);
  }
  return "549" + d;
}

export async function sendTemplate(phone: string, template: string, params: string[]) {
  const repo = getRepo();
  const to = toWhatsAppNumber(phone);
  if (!whatsappReady()) {
    await repo.logWhatsApp({ to_phone: to, template, status: "skipped", error: "WhatsApp no configurado" });
    return false;
  }
  try {
    const r = await fetch(`${API}/${process.env.WHATSAPP_PHONE_ID}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to,
        type: "template",
        template: {
          name: template,
          language: { code: process.env.WHATSAPP_LANG || "es_AR" },
          components: [{ type: "body", parameters: params.map((text) => ({ type: "text", text: text.slice(0, 200) })) }],
        },
      }),
    });
    if (!r.ok) {
      const err = await r.text();
      await repo.logWhatsApp({ to_phone: to, template, status: "error", error: err.slice(0, 500) });
      return false;
    }
    await repo.logWhatsApp({ to_phone: to, template, status: "sent" });
    return true;
  } catch (e) {
    await repo.logWhatsApp({ to_phone: to, template, status: "error", error: String(e).slice(0, 500) });
    return false;
  }
}
