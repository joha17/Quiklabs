/**
 * Modo de las etiquetas de nombre sobre los objetos (común a todos los laboratorios).
 * Por defecto solo se ve el nombre del objeto seleccionado o bajo el cursor; «Nombres» en la barra de cámara
 * las muestra todas. La preferencia se recuerda en este navegador.
 */
const KEY = 'quiklabs.allNameTags';
let all = read();
const listeners = new Set<() => void>();

function read(): boolean {
  try {
    return globalThis.localStorage?.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

/** true si deben verse todas las etiquetas (no solo la del objeto seleccionado o apuntado). */
export function allNameTags(): boolean {
  return all;
}

export function setAllNameTags(on: boolean): void {
  all = on;
  try {
    globalThis.localStorage?.setItem(KEY, on ? '1' : '0');
  } catch {
    /* sin almacenamiento: la preferencia dura la sesión */
  }
  for (const f of listeners) f();
}

export function subscribeNameTags(f: () => void): () => void {
  listeners.add(f);
  return () => listeners.delete(f);
}
