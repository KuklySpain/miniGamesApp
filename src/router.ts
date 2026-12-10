/** Router mínimo con History API. Cada pantalla devuelve su función de limpieza. */
export type Cleanup = () => void;
export type Screen = (root: HTMLElement, params: Record<string, string>) => Cleanup | void;

interface Route {
  pattern: RegExp;
  keys: string[];
  screen: Screen;
}

const routes: Route[] = [];
let fallback: Screen | null = null;
let cleanup: Cleanup | void;
let root: HTMLElement;
let depth = 0; // navegaciones internas, para saber si "volver" puede usar history.back()

export function route(path: string, screen: Screen): void {
  const keys: string[] = [];
  const source = path.replace(/:(\w+)/g, (_, k: string) => {
    keys.push(k);
    return '([^/]+)';
  });
  routes.push({ pattern: new RegExp(`^${source}/?$`), keys, screen });
}

export function notFound(screen: Screen): void {
  fallback = screen;
}

function render(): void {
  const path = decodeURI(location.pathname);
  cleanup?.();
  root.replaceChildren();
  for (const r of routes) {
    const m = path.match(r.pattern);
    if (m) {
      const params = Object.fromEntries(r.keys.map((k, i) => [k, m[i + 1]]));
      cleanup = r.screen(root, params);
      return;
    }
  }
  cleanup = fallback?.(root, {});
}

export function navigate(path: string, { replace = false } = {}): void {
  if (path === location.pathname) return;
  if (replace) history.replaceState({ depth }, '', path);
  else history.pushState({ depth: ++depth }, '', path);
  render();
}

/** Vuelve atrás si hay historial interno; si no, va a la ruta indicada. */
export function goBack(fallbackPath = '/juegos'): void {
  if (depth > 0) history.back();
  else navigate(fallbackPath, { replace: true });
}

export function startRouter(el: HTMLElement): void {
  root = el;
  history.replaceState({ depth: 0 }, '');
  window.addEventListener('popstate', (e) => {
    depth = (e.state as { depth?: number } | null)?.depth ?? 0;
    render();
  });
  render();
}
