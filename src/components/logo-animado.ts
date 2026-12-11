/**
 * Logo animado: el sol brindando con la copa. Portado de docs/Sol brindando – animación de logo.html.
 * Capa base en WebGL (malla que ondula las llamas e inclina la copa) con respaldo a <img>,
 * más sprites DOM para rayitos, gotas y destellos.
 */
import cfg from '../assets/logo-anim/config.json';
import baseUrl from '../assets/logo-anim/base.webp';

type Sprite = { x: number; y: number; w: number; h: number; cx: number; cy: number };

const urls = import.meta.glob<string>('../assets/logo-anim/*-*.webp', {
  eager: true,
  query: '?url',
  import: 'default',
});
const url = (name: string) => urls[`../assets/logo-anim/${name}.webp`];

const W = 1100;
const H = 990;
const M = 120;
const THETA = -0.17;
const LX = 14;
const LY = -42;
const P0 = 1.2;
const PER = 3.8;
const STAR4 =
  '<path d="M12 0C12.8 7 17 11.2 24 12 17 12.8 12.8 17 12 24 11.2 17 7 12.8 0 12 7 11.2 11.2 7 12 0Z"/>';

export function createLogoAnimado(alt: string): { el: HTMLElement; destroy: () => void } {
  const stage = document.createElement('div');
  stage.className = 'logo-anim go';
  stage.setAttribute('role', 'img');
  stage.setAttribute('aria-label', alt);
  stage.innerHTML = `
    <div class="logo-anim__halo"></div>
    <div class="logo-anim__rays"></div>
    <div class="logo-anim__shadow"></div>
    <div class="logo-anim__enter"><div class="logo-anim__float"><div class="logo-anim__tilt">
      <div class="logo-anim__layer" data-ray></div>
      <img class="logo-anim__sun" src="${baseUrl}" alt="" width="1400" height="1260" decoding="async" draggable="false" />
      <canvas class="logo-anim__gl"></canvas>
      <div class="logo-anim__layer" data-glass style="transform-origin:69.15% 56.96%"></div>
      <div class="logo-anim__layer" data-fx>
        <div class="logo-anim__glint" style="left:38.5%;top:46.5%;--t:2s"><svg viewBox="0 0 24 24">${STAR4}</svg></div>
        <div class="logo-anim__glint" style="left:60.5%;top:42%;--t:2.15s;--s:3%"><svg viewBox="0 0 24 24">${STAR4}</svg></div>
      </div>
    </div></div></div>`;

  const q = <T extends Element>(s: string) => stage.querySelector(s) as T;
  const tilt = q<HTMLElement>('.logo-anim__tilt');
  const base = q<HTMLImageElement>('.logo-anim__sun');
  const cv = q<HTMLCanvasElement>('.logo-anim__gl');
  const raylayer = q<HTMLElement>('[data-ray]');
  const glassfx = q<HTMLElement>('[data-glass]');
  const fx = q<HTMLElement>('[data-fx]');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const C = cfg.center;
  const F = cfg.foam;

  /* ---------- sprites ---------- */
  const mk = (s: Sprite, src: string, parent: HTMLElement) => {
    const im = new Image();
    im.className = 'logo-anim__spr';
    im.alt = '';
    im.decoding = 'async';
    im.draggable = false;
    im.src = src;
    im.style.left = `${(s.x / W) * 100}%`;
    im.style.top = `${(s.y / H) * 100}%`;
    im.style.width = `${(s.w / W) * 100}%`;
    parent.appendChild(im);
    return im;
  };
  const rays = (cfg.rays as Sprite[]).map((s, i) => {
    const e = mk(s, url(`rays-${i}`), raylayer);
    const dx = s.cx - C[0];
    const dy = s.cy - C[1];
    const l = Math.hypot(dx, dy) || 1;
    return { e, nx: dx / l, ny: dy / l, a: Math.atan2(dy, dx) };
  });
  const drops = (cfg.drops as Sprite[]).map((s, i) => ({ e: mk(s, url(`drops-${i}`), glassfx), dx: s.cx - F[0] }));
  const lines = (cfg.lines as Sprite[]).map((s, i) => mk(s, url(`lines-${i}`), glassfx));
  const star = mk(cfg.star[0] as Sprite, url('star-0'), glassfx);
  star.style.transformOrigin = '50% 50%';

  const VX = [-150, -95, -45, 15, 70, 125, 175, -120, 40];
  const VY = [270, 330, 390, 430, 370, 340, 290, 310, 450];
  const shower = VX.map((vx, j) => {
    const e = new Image();
    e.className = 'logo-anim__spr';
    e.alt = '';
    e.src = url(`drops-${j % 6}`);
    const wd = 26 + ((j * 7) % 5) * 5;
    e.style.left = `${(F[0] / W) * 100}%`;
    e.style.top = `${(F[1] / H) * 100}%`;
    e.style.width = `${(wd / W) * 100}%`;
    e.style.opacity = '0';
    glassfx.appendChild(e);
    return { e, j, vx, vy: VY[j], rot: (j % 2 ? 1 : -1) * (1.2 + j * 0.15) };
  });

  /* burbujas dentro de la cerveza */
  for (const b of [
    [82.6, 1.0, 1.9, 1.3], [84.4, 1.4, 2.3, 1.6], [86, 1.1, 1.8, 1.4],
    [83.4, 1.8, 2.1, 1.1], [85.2, 1.6, 2.5, 1.5], [81.9, 1.3, 2.2, 1.2],
  ]) {
    const i = document.createElement('i');
    i.className = 'logo-anim__bub';
    i.style.cssText = `--x:${b[0]}%;--t:${b[1]}s;--d:${b[2]}s;--w:${b[3]}%`;
    glassfx.appendChild(i);
  }
  /* destellos dorados */
  fx.insertAdjacentHTML(
    'beforeend',
    [[95, 26, 3.6, 1.5, 2.8], [77, 10, 4, 1.9, 2.2], [10, 30, 4.5, 1.3, 3], [19, 84, 3.8, 2.2, 2.6],
     [72, 90, 4.6, 1.7, 2.9], [4, 62, 3, 2.6, 2.5], [52, 3, 3.4, 2.0, 2.7]]
      .map(([x, y, s, t, d]) =>
        `<svg class="logo-anim__sp" viewBox="0 0 24 24" style="left:${x}%;top:${y}%;--s:${s}%;--t:${t}s;--d:${d}s">${STAR4}</svg>`)
      .join(''),
  );

  /* ---------- WebGL: malla deformable ---------- */
  let draw: (t: number, th: number, lx: number, ly: number) => void = () => {};
  let resize = () => {};
  let gl: WebGLRenderingContext | null = null;
  try {
    gl = cv.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false });
    if (!gl) throw 0;
    const g = gl;
    const vs =
      'attribute vec2 aUV;uniform vec2 uSize,uPivot,uCenter,uLift;uniform float uBody,uTheta,uTime,uMargin;varying vec2 vUV;' +
      'float ss(float a,float b,float x){float t=clamp((x-a)/(b-a),0.,1.);return t*t*(3.-2.*t);}' +
      'void main(){vec2 p=aUV*uSize;vec2 rel=p-uPivot;float along=dot(rel,vec2(.846,-.527));' +
      'float w=ss(730.,840.,p.x)*ss(40.,150.,along);' +
      'vec2 c=p-uCenter;float r=length(c)+.001;float ang=atan(c.y,c.x);' +
      'float ring=ss(uBody,uBody+80.,r)*(1.-ss(uBody+230.,uBody+320.,r))*(1.-w);' +
      'vec2 tg=vec2(-c.y,c.x)/r;vec2 rd=c/r;' +
      'p+=tg*ring*7.*sin(ang*6.+uTime*2.6+r*.012);p+=rd*ring*5.*sin(ang*4.-uTime*2.);' +
      'float a=uTheta*w;float ca=cos(a),sa=sin(a);vec2 q=p-uPivot;' +
      'p=uPivot+vec2(ca*q.x-sa*q.y,sa*q.x+ca*q.y)+uLift*w;' +
      'vec2 n=(p+vec2(uMargin))/(uSize+vec2(2.*uMargin))*2.-1.;gl_Position=vec4(n.x,-n.y,0.,1.);vUV=aUV;}';
    const fs = 'precision mediump float;uniform sampler2D uTex;varying vec2 vUV;void main(){gl_FragColor=texture2D(uTex,vUV);}';
    const sh = (type: number, src: string) => {
      const s = g.createShader(type)!;
      g.shaderSource(s, src);
      g.compileShader(s);
      if (!g.getShaderParameter(s, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(s) ?? 'shader');
      return s;
    };
    const pr = g.createProgram()!;
    g.attachShader(pr, sh(g.VERTEX_SHADER, vs));
    g.attachShader(pr, sh(g.FRAGMENT_SHADER, fs));
    g.linkProgram(pr);
    if (!g.getProgramParameter(pr, g.LINK_STATUS)) throw new Error('link');
    g.useProgram(pr);

    const NX = 72;
    const NY = 66;
    const uv: number[] = [];
    const idx: number[] = [];
    for (let y = 0; y <= NY; y++) for (let x = 0; x <= NX; x++) uv.push(x / NX, y / NY);
    for (let y = 0; y < NY; y++)
      for (let x = 0; x < NX; x++) {
        const a = y * (NX + 1) + x;
        const b = a + 1;
        const c2 = a + NX + 1;
        const d = c2 + 1;
        idx.push(a, b, c2, b, d, c2);
      }
    g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer());
    g.bufferData(g.ARRAY_BUFFER, new Float32Array(uv), g.STATIC_DRAW);
    g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, g.createBuffer());
    g.bufferData(g.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), g.STATIC_DRAW);
    const al = g.getAttribLocation(pr, 'aUV');
    g.enableVertexAttribArray(al);
    g.vertexAttribPointer(al, 2, g.FLOAT, false, 0, 0);
    const U = Object.fromEntries(
      ['uSize', 'uPivot', 'uCenter', 'uLift', 'uBody', 'uTheta', 'uTime', 'uMargin'].map((n) => [n, g.getUniformLocation(pr, n)]),
    );
    g.uniform2f(U.uSize, W, H);
    g.uniform2f(U.uPivot, cfg.pivot[0], cfg.pivot[1]);
    g.uniform2f(U.uCenter, C[0], C[1]);
    g.uniform1f(U.uBody, cfg.body);
    g.uniform1f(U.uMargin, M);
    const tex = g.createTexture();
    g.bindTexture(g.TEXTURE_2D, tex);
    g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
    g.enable(g.BLEND);
    g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA);
    g.clearColor(0, 0, 0, 0);

    let ready = false;
    resize = () => {
      if (!ready) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      const k = stage.clientWidth / W;
      cv.width = Math.round((W + 2 * M) * k * dpr);
      cv.height = Math.round((H + 2 * M) * k * dpr);
      g.viewport(0, 0, cv.width, cv.height);
    };
    base
      .decode()
      .then(() => {
        if (destroyed) return;
        g.bindTexture(g.TEXTURE_2D, tex);
        g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, base);
        ready = true;
        stage.classList.add('gl');
        resize();
      })
      .catch(() => {});
    draw = (t, th, lx, ly) => {
      if (!ready) return;
      g.uniform1f(U.uTime, t);
      g.uniform1f(U.uTheta, th);
      g.uniform2f(U.uLift, lx, ly);
      g.clear(g.COLOR_BUFFER_BIT);
      g.drawElements(g.TRIANGLES, idx.length, g.UNSIGNED_SHORT, 0);
    };
  } catch {
    gl = null;
  }

  /* ---------- línea de tiempo ---------- */
  const eob = (x: number) => 1 + 2.35 * Math.pow(x - 1, 3) + 1.35 * Math.pow(x - 1, 2);
  const eio = (x: number) => (x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2);
  const cyc = (t: number) => {
    if (t < P0) return { g: 0, c: -1 };
    const c = (t - P0) % PER;
    let g = 0;
    if (c < 0.55) g = eob(c / 0.55);
    else if (c < 1.55) g = 1 + 0.02 * Math.sin((c - 0.55) * 9) * Math.exp(-(c - 0.55) * 2);
    else if (c < 2.3) g = 1 - eio((c - 1.55) / 0.75);
    return { g, c };
  };

  let destroyed = false;
  let raf = 0;
  const t0 = performance.now();
  const frame = (now: number) => {
    if (destroyed) return;
    const t = (now - t0) / 1000;
    /* con «reducir movimiento» solo queda lo suave: sin brindis ni salto de gotas */
    const { g, c } = reduce ? { g: 0, c: -1 } : cyc(t);
    const k = stage.clientWidth / W;
    const jig = c > 0.45 && c < 1.2 ? 0.03 * Math.sin(c * 26) * (1 - (c - 0.45) / 0.75) : 0;
    const th = THETA * g + jig;
    const lx = LX * g;
    const ly = LY * g;
    draw(t, th, lx, ly);
    glassfx.style.transform = `translate(${(lx * k).toFixed(2)}px,${(ly * k).toFixed(2)}px) rotate(${th.toFixed(4)}rad)`;
    tilt.style.transform = `rotate(${(-0.7 * g).toFixed(3)}deg)`;
    /* rayitos del sol: pulso que recorre el círculo */
    for (const r of rays) {
      const p = 0.5 + 0.5 * Math.sin(t * 3.1 - r.a * 1.6);
      const o = p * 15 * k;
      r.e.style.transform = `translate(${(r.nx * o).toFixed(2)}px,${(r.ny * o).toFixed(2)}px) scale(${(0.9 + 0.28 * p).toFixed(3)})`;
      r.e.style.opacity = (0.5 + 0.5 * p).toFixed(3);
    }
    /* gotas que saltan */
    drops.forEach((d, i) => {
      const u = (c - (0.36 + 0.045 * i)) / 0.9;
      const sn = c >= 0 && u >= 0 && u <= 1 ? Math.sin(Math.PI * u) : 0;
      const hop = (26 + ((i * 11) % 24)) * sn;
      const bob = 2.2 * Math.sin(t * 2.4 + i * 1.3);
      const ox = d.dx * 0.14 * sn;
      const rot = (i % 2 ? 1 : -1) * 0.5 * sn;
      d.e.style.transform = `translate(${(ox * k).toFixed(2)}px,${((bob - hop) * k).toFixed(2)}px) rotate(${rot.toFixed(3)}rad) scale(${(1 + 0.28 * sn).toFixed(3)})`;
    });
    /* lluvia de gotitas desde la espuma */
    for (const h of shower) {
      const T = 1.15;
      const u2 = (c - (0.4 + 0.05 * h.j)) / T;
      if (c < 0 || u2 < 0 || u2 > 1) {
        h.e.style.opacity = '0';
        continue;
      }
      const tau = u2 * T;
      const x = h.vx * tau;
      const y = -h.vy * tau + 0.5 * 520 * tau * tau;
      const op = u2 < 0.1 ? u2 / 0.1 : u2 > 0.65 ? (1 - u2) / 0.35 : 1;
      h.e.style.opacity = op.toFixed(3);
      h.e.style.transform = `translate(-50%,-50%) translate(${(x * k).toFixed(2)}px,${(y * k).toFixed(2)}px) rotate(${(h.rot * u2 * 3).toFixed(3)}rad) scale(${(0.5 + 0.5 * Math.min(1, u2 * 4)).toFixed(3)})`;
    }
    /* líneas de movimiento y estrella */
    for (const l of lines) {
      l.style.opacity = (0.25 + 0.75 * g).toFixed(3);
      l.style.transform = `translateX(${(7 * g * k).toFixed(2)}px)`;
    }
    star.style.transform = `scale(${(0.85 + 0.3 * Math.sin(t * 4)).toFixed(3)}) rotate(${(t * 0.8).toFixed(3)}rad)`;
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);

  const ro = new ResizeObserver(() => resize());
  ro.observe(stage);

  return {
    el: stage,
    destroy: () => {
      destroyed = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
