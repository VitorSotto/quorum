import { createIndexedDbRepository } from "./indexeddb";
import { createTauriSqliteRepository } from "./tauri";
import type { QuorumRepository } from "./types";

export type RuntimeTarget = "tauri" | "web";

export function detectRuntime(): RuntimeTarget {
  if (typeof window !== "undefined" && "__TAURI_INTERNALS__" in window) {
    return "tauri";
  }
  return "web";
}

let cachedRepo: QuorumRepository | null = null;

export function getRepository(): QuorumRepository {
  if (cachedRepo) return cachedRepo;

  if (detectRuntime() === "tauri") {
    cachedRepo = createTauriSqliteRepository();
    return cachedRepo;
  }

  cachedRepo = createIndexedDbRepository();
  return cachedRepo;
}
