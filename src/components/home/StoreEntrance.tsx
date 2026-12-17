"use client";

import { useEffect, useRef } from "react";
import "./StoreEntrance.css";

type Pt = [number, number];

const IMG_W = 2048;
const IMG_H = 682;
// Four corners of the left-hand glass door in the 2048 x 682 storefront photo.
const DOOR: Pt[] = [
  [625, 190],
  [819, 190],
  [819, 649],
  [625, 649],
];
const ROOM = { x: 1015, y: 224, w: 377, h: 295 };

const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const quad = (q: Pt[], u: number, v: number): Pt => [
  mix(mix(q[0][0], q[1][0], u), mix(q[3][0], q[2][0], u), v),
  mix(mix(q[0][1], q[1][1], u), mix(q[3][1], q[2][1], u), v),
];

export default function StoreEntrance() {
  const journeyRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const introRef = useRef<HTMLDivElement>(null);
  const welcomeRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef<HTMLDivElement>(null);
  const enterRef = useRef<HTMLButtonElement>(null);
  const discoverRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const journey = journeyRef.current;
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    const intro = introRef.current;
    const welcome = welcomeRef.current;
    const progress = progressRef.current;
    const enter = enterRef.current;
    const discover = discoverRef.current;
    const ctx = canvas?.getContext("2d");
    if (
      !journey || !stage || !canvas || !ctx || !intro || !welcome ||
      !progress || !enter || !discover
    )
      return;

    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const img = new Image();
    let W = 0;
    let H = 0;
    let D = 1;
    let queued = false;
    let ready = false;
    let raf = 0;

    const path = (q: Pt[]) => {
      ctx.beginPath();
      ctx.moveTo(q[0][0], q[0][1]);
      for (let i = 1; i < q.length; i++) ctx.lineTo(q[i][0], q[i][1]);
      ctx.closePath();
    };

    // Affine triangle mapping; subdividing the door simulates perspective.
    const triangle = (s: Pt[], t: Pt[]) => {
      const [a, b, c] = s;
      const [d, e, f] = t;
      const den =
        (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
      if (Math.abs(den) < 1e-8) return;
      const A = ((e[0] - d[0]) * (c[1] - a[1]) - (f[0] - d[0]) * (b[1] - a[1])) / den;
      const C = ((b[0] - a[0]) * (f[0] - d[0]) - (c[0] - a[0]) * (e[0] - d[0])) / den;
      const B = ((e[1] - d[1]) * (c[1] - a[1]) - (f[1] - d[1]) * (b[1] - a[1])) / den;
      const E = ((b[0] - a[0]) * (f[1] - d[1]) - (c[0] - a[0]) * (e[1] - d[1])) / den;
      const X = d[0] - A * a[0] - C * a[1];
      const Y = d[1] - B * a[0] - E * a[1];
      ctx.save();
      const center = [(d[0] + e[0] + f[0]) / 3, (d[1] + e[1] + f[1]) / 3];
      const expanded = t.map((p): Pt => {
        const dx = p[0] - center[0];
        const dy = p[1] - center[1];
        const l = Math.hypot(dx, dy) || 1;
        return [p[0] + (dx / l) * 0.7, p[1] + (dy / l) * 0.7];
      });
      path(expanded);
      ctx.clip();
      ctx.transform(A, B, C, E, X, Y);
      ctx.drawImage(img, 0, 0);
      ctx.restore();
    };

    const texture = (dst: Pt[]) => {
      ctx.save();
      path(dst);
      ctx.clip();
      const cols = 2;
      const rows = 12;
      for (let j = 0; j < rows; j++) {
        for (let i = 0; i < cols; i++) {
          const uv: Pt[] = [
            [i / cols, j / rows],
            [(i + 1) / cols, j / rows],
            [(i + 1) / cols, (j + 1) / rows],
            [i / cols, (j + 1) / rows],
          ];
          const s = uv.map(([u, v]) => quad(DOOR, u, v));
          const t = uv.map(([u, v]) => quad(dst, u, v));
          triangle([s[0], s[1], s[2]], [t[0], t[1], t[2]]);
          triangle([s[0], s[2], s[3]], [t[0], t[2], t[3]]);
        }
      }
      ctx.restore();
    };

    const drawRoom = (p: number) => {
      const scale =
        Math.max(W / ROOM.w, H / ROOM.h) * mix(1.13, 1, smooth(0.25, 0.9, p));
      const dw = ROOM.w * scale;
      const dh = ROOM.h * scale;
      ctx.drawImage(
        img, ROOM.x, ROOM.y, ROOM.w, ROOM.h,
        (W - dw) / 2, (H - dh) / 2, dw, dh,
      );
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, "rgba(39,29,15,.10)");
      g.addColorStop(1, "rgba(25,20,12,.37)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    };

    const render = () => {
      queued = false;
      if (!ready || !W || !H) return;
      const rect = journey.getBoundingClientRect();
      const stickyTop = parseFloat(getComputedStyle(stage).top) || 0;
      const distance = Math.max(1, journey.offsetHeight - H);
      const p = mq.matches ? 0 : clamp((stickyTop - rect.top) / distance);

      ctx.setTransform(D, 0, 0, D, 0, 0);
      ctx.clearRect(0, 0, W, H);
      const bg = ctx.createRadialGradient(W / 2, H * 0.45, 0, W / 2, H * 0.45, Math.max(W, H) * 0.8);
      bg.addColorStop(0, "#28535a");
      bg.addColorStop(1, "#0c292e");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      const backdropScale = Math.max(W / IMG_W, H / IMG_H);
      ctx.save();
      ctx.globalAlpha = 0.4;
      ctx.filter = "blur(32px)";
      ctx.drawImage(
        img,
        (W - IMG_W * backdropScale) / 2, (H - IMG_H * backdropScale) / 2,
        IMG_W * backdropScale, IMG_H * backdropScale,
      );
      ctx.restore();

      // Keep the whole shopfront in view, cropping only the stone wall on narrow screens.
      const fit = Math.min(H / IMG_H, W / 1000);
      const move = smooth(0.15, 0.83, p);
      const angle = smooth(0.025, 0.43, p) * Math.PI * 0.465;
      const target = Math.max(W / 166, H / 420) * 1.22;
      // Logarithmic camera scale = continuous forward movement, not a sudden zoom.
      const scale = fit * Math.pow(target / fit, move);
      const cx = mix(1024, 740, smooth(0.12, 0.7, p));
      const cy = mix(341, 419, smooth(0.12, 0.7, p));
      const ox = W / 2 - cx * scale;
      const oy = H / 2 - cy * scale;

      ctx.save();
      ctx.translate(ox, oy);
      ctx.scale(scale, scale);
      ctx.shadowColor = "#0007";
      ctx.shadowBlur = 22 / scale;
      ctx.drawImage(img, 0, 0);
      ctx.shadowBlur = 0;
      if (angle > 0.0001) {
        ctx.save();
        path(DOOR);
        ctx.clip();
        ctx.setTransform(D, 0, 0, D, 0, 0);
        drawRoom(p);
        ctx.fillStyle = `rgba(13,19,17,${0.42 * (1 - smooth(0.05, 0.7, p))})`;
        ctx.fillRect(0, 0, W, H);
        ctx.restore();

        const co = Math.cos(angle);
        const si = Math.sin(angle);
        const tl = DOOR[0];
        const bl = DOOR[3];
        const dst: Pt[] = [
          tl,
          [tl[0] + (DOOR[1][0] - tl[0]) * co + 10 * si, DOOR[1][1] + 42 * si],
          [bl[0] + (DOOR[2][0] - bl[0]) * co + 10 * si, DOOR[2][1] - 45 * si],
          bl,
        ];
        texture(dst);
        ctx.save();
        path(dst);
        ctx.fillStyle = `rgba(7,30,31,${0.19 * si})`;
        ctx.fill();
        ctx.strokeStyle = "#1b4246";
        ctx.lineWidth = 1.3;
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();

      const fade = smooth(0.77, 0.94, p);
      if (fade > 0) {
        ctx.save();
        ctx.globalAlpha = fade;
        drawRoom(p);
        ctx.restore();
      }
      const shade = smooth(0.82, 1, p) * 0.55;
      if (shade) {
        ctx.fillStyle = `rgba(20,29,23,${shade})`;
        ctx.fillRect(0, 0, W, H);
      }

      const introOpacity = 1 - smooth(0.015, 0.19, p);
      const welcomeOpacity = smooth(0.84, 0.98, p);
      intro.style.opacity = String(introOpacity);
      intro.style.visibility = introOpacity > 0.01 ? "visible" : "hidden";
      enter.tabIndex = introOpacity > 0.1 ? 0 : -1;
      welcome.style.opacity = String(welcomeOpacity);
      welcome.style.visibility = welcomeOpacity > 0.01 ? "visible" : "hidden";
      welcome.setAttribute("aria-hidden", welcomeOpacity < 0.5 ? "true" : "false");
      discover.tabIndex = welcomeOpacity > 0.5 ? 0 : -1;
      progress.style.transform = `scaleX(${p})`;
    };

    const request = () => {
      if (!queued) {
        queued = true;
        raf = requestAnimationFrame(render);
      }
    };

    const resize = () => {
      const r = stage.getBoundingClientRect();
      W = r.width;
      H = r.height;
      D = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(W * D);
      canvas.height = Math.round(H * D);
      request();
    };

    const toStore = () =>
      document
        .getElementById("tienda")
        ?.scrollIntoView({ behavior: mq.matches ? "auto" : "smooth" });

    const onEnter = () => {
      if (mq.matches) {
        toStore();
        return;
      }
      const stickyTop = parseFloat(getComputedStyle(stage).top) || 0;
      const top =
        window.scrollY + journey.getBoundingClientRect().top - stickyTop +
        journey.offsetHeight - H;
      window.scrollTo({ top, behavior: "smooth" });
    };

    const onMotion = () => {
      journey.classList.toggle("is-reduced", mq.matches);
      request();
    };

    enter.addEventListener("click", onEnter);
    discover.addEventListener("click", toStore);
    mq.addEventListener("change", onMotion);
    window.addEventListener("scroll", request, { passive: true });
    window.addEventListener("resize", resize, { passive: true });
    img.onload = () => {
      ready = true;
      resize();
    };
    img.src = "/entrance-storefront.webp";
    if (img.complete && img.naturalWidth) {
      ready = true;
      resize();
    }
    onMotion();

    return () => {
      cancelAnimationFrame(raf);
      enter.removeEventListener("click", onEnter);
      discover.removeEventListener("click", toStore);
      mq.removeEventListener("change", onMotion);
      window.removeEventListener("scroll", request);
      window.removeEventListener("resize", resize);
    };
  }, []);

  return (
    <>
      <noscript>
        <style>{".entrance{height:auto}.entrance-overlay{display:none}"}</style>
      </noscript>
      <section
        ref={journeyRef}
        className="entrance"
        aria-label="Entrada animada a Chamberí 54"
      >
        <div ref={stageRef} className="entrance-stage">
          <canvas
            ref={canvasRef}
            className="entrance-canvas"
            role="img"
            aria-label="La fachada verde de Chamberí 54. Al hacer scroll se abre la puerta de cristal y entramos en la tienda."
          />
          <a className="entrance-skip" href="#tienda">
            Saltar intro
          </a>
          <div ref={introRef} className="entrance-overlay">
            <div className="entrance-hint">
              <button ref={enterRef} className="entrance-button" type="button">
                Entrar en la tienda
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  aria-hidden="true"
                >
                  <path d="M12 4v15m-6-6 6 6 6-6" />
                </svg>
              </button>
              <small className="entrance-small">
                Desliza para abrir la puerta
              </small>
            </div>
          </div>
          <div
            ref={welcomeRef}
            className="entrance-overlay entrance-welcome"
            aria-hidden="true"
          >
            <div className="entrance-eyebrow">Concept store en Madrid</div>
            <div className="entrance-title">
              Bienvenido a
              <br />
              Chamberí 54.
            </div>
            <p>Pasa y descubre algo especial.</p>
            <button
              ref={discoverRef}
              className="entrance-button"
              type="button"
              tabIndex={-1}
            >
              Descubrir la tienda <span aria-hidden="true">↓</span>
            </button>
          </div>
          <div ref={progressRef} className="entrance-progress" aria-hidden="true" />
        </div>
      </section>
      <div id="tienda" />
    </>
  );
}
