export type Theme = 'day' | 'night';

export interface Settings {
  theme: Theme;
  sound: boolean;
  vibration: boolean;
  lang: 'es';
}

const KEY = 'brindis:ajustes';
const THEME_COLOR: Record<Theme, string> = { day: '#FFF3D6', night: '#150F31' };

function defaults(): Settings {
  const dark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  return { theme: dark ? 'night' : 'day', sound: true, vibration: true, lang: 'es' };
}

function load(): Settings {
  try {
    return { ...defaults(), ...JSON.parse(localStorage.getItem(KEY) || '{}') };
  } catch {
    return defaults();
  }
}

let current = load();
const listeners = new Set<(s: Settings) => void>();

export function getSettings(): Settings {
  return current;
}

export function updateSettings(patch: Partial<Settings>): void {
  current = { ...current, ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    /* modo privado sin almacenamiento: seguimos en memoria */
  }
  applyTheme();
  listeners.forEach((fn) => fn(current));
}

export function onSettingsChange(fn: (s: Settings) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function toggleTheme(): void {
  updateSettings({ theme: current.theme === 'day' ? 'night' : 'day' });
}

export function applyTheme(): void {
  document.documentElement.dataset.theme = current.theme;
  document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!.content = THEME_COLOR[current.theme];
}
