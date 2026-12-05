// Argentina usa UTC-3 todo el año (sin horario de verano). Todas las fechas "locales"
// se interpretan en ese huso, sin importar dónde corra el servidor.
export const TZ = "America/Argentina/Buenos_Aires";
const OFFSET = "-03:00";
const OFFSET_MS = 3 * 3600_000;

export const toInstant = (date: string, time: string) => new Date(`${date}T${time}:00${OFFSET}`);

export function local(d: Date | string) {
  const iso = new Date(new Date(d).getTime() - OFFSET_MS).toISOString();
  return { date: iso.slice(0, 10), time: iso.slice(11, 16) };
}

export const todayLocal = () => local(new Date()).date;

export function addDays(date: string, n: number) {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export const weekday = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay();
export const toMin = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
};
export const toHHMM = (n: number) =>
  `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;

export const DOW = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
export const DOW_LONG = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
export const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

export function fmtDate(date: string) {
  const d = new Date(`${date}T12:00:00Z`);
  return `${DOW[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

export const money = (n: number) => "$ " + Math.round(n).toLocaleString("es-AR");

export const isDate = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
export const isTime = (s: unknown): s is string => typeof s === "string" && /^\d{2}:\d{2}$/.test(s);
