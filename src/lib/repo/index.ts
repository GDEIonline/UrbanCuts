import "server-only";
import { demoRepo } from "./demo";
import { supabaseRepo } from "./supabase";
import type { Repo } from "./types";

let repo: Repo | null = null;

/** Usa Supabase si están las claves en el entorno; si no, el modo demo en memoria. */
export function getRepo(): Repo {
  if (repo) return repo;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) console.warn(`[urbancuts] Modo demo: falta ${!url ? "SUPABASE_URL" : ""} ${!key ? "SUPABASE_SECRET_KEY" : ""}`);
  repo = url && key ? supabaseRepo(url, key) : demoRepo;
  return repo;
}

export { SlotTakenError } from "./types";
