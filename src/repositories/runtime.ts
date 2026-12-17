import { createIndexedDbRepository } from "./indexeddb";
import type { QuorumRepository } from "./types";

export type RuntimeTarget = "tauri" | "web";

export function detectRuntime(): RuntimeTarget {
  if (typeof window !== "undefined" && "__TAURI_INTERNALS__" in window) {
    return "tauri";
  }
  return "web";
}

let cachedRepo: QuorumRepository | null = null;
let tauriFactory: (() => QuorumRepository) | null = null;

export function registerTauriRepositoryFactory(
  factory: () => QuorumRepository,
): void {
  tauriFactory = factory;
  cachedRepo = null;
}

export function getRepository(): QuorumRepository {
  if (cachedRepo) return cachedRepo;

  if (detectRuntime() === "tauri" && tauriFactory) {
    cachedRepo = tauriFactory();
    return cachedRepo;
  }

  cachedRepo = createIndexedDbRepository();
  return cachedRepo;
}
