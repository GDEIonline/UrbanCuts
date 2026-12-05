import { TZ } from "./time";

type CalInput = { date: string; time: string; endTime: string; service: string };
type ShopLike = { name: string; address: string };

const stamp = (date: string, time: string) => `${date.replace(/-/g, "")}T${time.replace(":", "")}00`;

export function calendarUrl(b: CalInput, shop: ShopLike) {
  const p = new URLSearchParams({
    action: "TEMPLATE",
    text: `${b.service} en ${shop.name}`,
    dates: `${stamp(b.date, b.time)}/${stamp(b.date, b.endTime)}`,
    ctz: TZ,
    location: shop.address,
  });
  return `https://calendar.google.com/calendar/render?${p}`;
}

export const mapsUrl = (shop: ShopLike) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${shop.name} ${shop.address}`.trim())}`;

export const mapsEmbed = (address: string) =>
  `https://www.google.com/maps?q=${encodeURIComponent(address)}&output=embed`;

/** Link de WhatsApp para un teléfono argentino guardado como "1155551234". */
export function waLink(phone: string, text = "") {
  const d = phone.replace(/\D/g, "");
  const full = d.startsWith("54") ? d : `549${d}`;
  return `https://wa.me/${full}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
}
