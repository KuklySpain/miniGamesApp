import { getSettings } from './settings';

let ctx: AudioContext | null = null;

/** Pequeño "pop" sintetizado: no necesita archivos de audio. */
function pop(freq = 520): void {
  try {
    ctx ??= new AudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const t = ctx.currentTime;
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.6, t + 0.08);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.18, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.15);
  } catch {
    /* sin audio disponible */
  }
}

/** Respuesta háptica y sonora según los ajustes. */
export function feedback(kind: 'tap' | 'card' = 'tap'): void {
  const s = getSettings();
  if (s.sound) pop(kind === 'card' ? 440 : 600);
  if (s.vibration && 'vibrate' in navigator) navigator.vibrate(kind === 'card' ? 18 : 10);
}
