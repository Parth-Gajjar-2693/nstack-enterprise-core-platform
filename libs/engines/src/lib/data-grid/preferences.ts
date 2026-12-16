import type { GridQueryState, SavedView } from './types';

export function loadJson<T>(key: string, fallback: T): T {
  try {
    const value = localStorage.getItem(key);
    return value ? JSON.parse(value) as T : fallback;
  } catch {
    return fallback;
  }
}

export function saveJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage may be unavailable in privacy modes; query state remains usable in memory.
  }
}

export function loadSavedViews(storageKey: string): SavedView[] {
  return loadJson<SavedView[]>(storageKey, []);
}

export function saveSavedViews(storageKey: string, views: readonly SavedView[]): void {
  saveJson(storageKey, views);
}

export function cloneQuery(query: GridQueryState): GridQueryState {
  return JSON.parse(JSON.stringify(query)) as GridQueryState;
}
