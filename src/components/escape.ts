/** Escapa texto de usuarios (nombres, salas) antes de insertarlo en HTML. */
export function esc(text: string): string {
  return text.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
}
