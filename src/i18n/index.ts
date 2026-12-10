import es from './es.json';

type Dict = { [k: string]: string | Dict };
const dictionaries: Record<string, Dict> = { es };
let lang = 'es';

export function setLang(l: string): void {
  if (dictionaries[l]) lang = l;
}

/** Traduce una clave con puntos ("menu.play") e interpola {variables}. */
export function t(key: string, params: Record<string, string | number> = {}): string {
  let node: string | Dict | undefined = dictionaries[lang];
  for (const part of key.split('.')) {
    node = typeof node === 'object' ? node[part] : undefined;
  }
  if (typeof node !== 'string') {
    if (import.meta.env.DEV) console.warn(`[i18n] Falta la clave: ${key}`);
    return key;
  }
  return node.replace(/\{(\w+)\}/g, (_, p: string) => String(params[p] ?? `{${p}}`));
}
