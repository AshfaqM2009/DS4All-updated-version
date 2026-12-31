export const STORAGE_KEYS = {
  solvedCases: 'ds4all_solved_cases',
  solvedDrills: 'ds4all_solved_drills',
  openedHints: 'ds4all_opened_hints',
  theme: 'ds4all_theme',
} as const;

export function safeGetItem(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function safeSetItem(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore quota or privacy-mode storage errors
  }
}

export function safeRemoveItem(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore privacy-mode storage errors
  }
}

export function readStringArray(key: string): string[] {
  const raw = safeGetItem(key);
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is string => typeof item === 'string');
  } catch {
    return [];
  }
}

export function readHintMap(key: string): Record<string, 1 | 2 | 3> {
  const raw = safeGetItem(key);
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }
    const clean: Record<string, 1 | 2 | 3> = {};
    for (const [id, value] of Object.entries(parsed)) {
      if (value === 1 || value === 2 || value === 3) {
        clean[id] = value;
      }
    }
    return clean;
  } catch {
    return {};
  }
}
