// Sonidos de la moneda, sintetizados con Web Audio (sin archivos): un «fiu» al lanzarla y un
// tintineo metálico al tocar el suelo. Solo suenan si `activo()` lo permite (ajuste global sound).
// El AudioContext se crea en el primer sonido, que siempre llega tras un toque del usuario.

export interface Sonidos {
  /** Crea el audio dentro de un gesto del usuario aunque el sonido esté apagado (no suena nada). */
  preparar(): void;
  /** Al soltar la moneda. */
  lanzar(): void;
  /** Al tocar el suelo. fuerza 1 = caída; menos para los rebotes. */
  caer(fuerza?: number): void;
  /** Cierra el audio. Después no se usa más. */
  cerrar(): void;
}

export function crearSonidos(activo: () => boolean): Sonidos {
  let ac: AudioContext | null = null;
  let ruido: AudioBuffer | null = null;
  let cerrado = false;

  const abrir = (): AudioContext | null => {
    if (cerrado) return null;
    try {
      ac ??= new AudioContext();
      if (ac.state === 'suspended') void ac.resume();
      return ac;
    } catch {
      return null; // sin audio disponible
    }
  };
  const contexto = (): AudioContext | null => (activo() ? abrir() : null);

  const bufferRuido = (c: AudioContext): AudioBuffer => {
    if (ruido) return ruido;
    const n = Math.floor(c.sampleRate * 0.5);
    ruido = c.createBuffer(1, n, c.sampleRate);
    const datos = ruido.getChannelData(0);
    // Ruido pseudoaleatorio fijo: suena igual siempre y no usa Math.random
    let s = 12345;
    for (let i = 0; i < n; i++) {
      s = (Math.imul(s, 1103515245) + 12345) >>> 0;
      datos[i] = (s / 2147483648 - 1) * 0.9;
    }
    return ruido;
  };

  /** Envolvente de ataque rápido y caída exponencial. */
  const envolvente = (c: AudioContext, t: number, pico: number, ataque: number, caida: number): GainNode => {
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, pico), t + ataque);
    g.gain.exponentialRampToValueAtTime(0.0001, t + ataque + caida);
    g.connect(c.destination);
    return g;
  };

  const tono = (c: AudioContext, t: number, f: number, pico: number, caida: number, tipo: OscillatorType = 'sine') => {
    const o = c.createOscillator();
    o.type = tipo;
    o.frequency.setValueAtTime(f, t);
    o.connect(envolvente(c, t, pico, 0.004, caida));
    o.start(t);
    o.stop(t + caida + 0.05);
  };

  return {
    preparar() {
      abrir();
    },
    lanzar() {
      const c = contexto();
      if (!c) return;
      try {
        const t = c.currentTime;
        // Golpe del pulgar: un «tic» metálico corto
        tono(c, t, 2_600, 0.07, 0.06, 'triangle');
        // Zumbido de la moneda girando: ruido filtrado que sube de tono y se apaga
        const src = c.createBufferSource();
        src.buffer = bufferRuido(c);
        const filtro = c.createBiquadFilter();
        filtro.type = 'bandpass';
        filtro.Q.value = 6;
        filtro.frequency.setValueAtTime(700, t);
        filtro.frequency.exponentialRampToValueAtTime(2_800, t + 0.32);
        src.connect(filtro).connect(envolvente(c, t, 0.22, 0.05, 0.3));
        src.start(t);
        src.stop(t + 0.4);
      } catch {
        /* sin audio */
      }
    },
    caer(fuerza = 1) {
      const c = contexto();
      if (!c) return;
      try {
        const t = c.currentTime;
        const k = Math.max(0.05, Math.min(1, fuerza));
        // Contacto con la mesa
        tono(c, t, 190, 0.12 * k, 0.07);
        // Parciales inarmónicos de un disco metálico pequeño
        const base = 2_150;
        const parciales: Array<[number, number, number]> = [
          [1, 0.12, 0.55],
          [1.59, 0.07, 0.4],
          [2.47, 0.05, 0.26],
          [3.31, 0.03, 0.16],
        ];
        for (const [mult, pico, caida] of parciales) tono(c, t, base * mult, pico * k, caida * (0.6 + 0.4 * k));
        // Chasquido inicial
        const src = c.createBufferSource();
        src.buffer = bufferRuido(c);
        const filtro = c.createBiquadFilter();
        filtro.type = 'highpass';
        filtro.frequency.value = 3_500;
        src.connect(filtro).connect(envolvente(c, t, 0.1 * k, 0.002, 0.03));
        src.start(t);
        src.stop(t + 0.06);
      } catch {
        /* sin audio */
      }
    },
    cerrar() {
      cerrado = true;
      void ac?.close().catch(() => undefined);
      ac = null;
      ruido = null;
    },
  };
}
