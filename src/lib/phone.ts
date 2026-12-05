/**
 * Normaliza un teléfono argentino a "área + número" (10 dígitos en general),
 * para que "011 15 5555-1234", "+54 9 11 5555 1234" y "1155551234" sean el mismo cliente.
 */
export function normPhone(input: unknown) {
  let d = String(input ?? "").replace(/\D/g, "");
  if (d.startsWith("549") && d.length >= 12) d = d.slice(3);
  else if (d.startsWith("54") && d.length >= 12) d = d.slice(2);
  if (d.startsWith("0")) d = d.slice(1);
  if (d.length === 12) {
    for (const area of [2, 3, 4]) if (d.slice(area, area + 2) === "15") return d.slice(0, area) + d.slice(area + 2);
  }
  return d;
}

/** Variantes a probar al buscar clientes guardados antes de normalizar. */
export const phoneCandidates = (input: unknown) => [...new Set([normPhone(input), String(input ?? "").replace(/\D/g, "")])].filter((x) => x.length >= 8);
