"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import "./StoreEntrance.css";

type Pt = [number, number];

type Scene = {
  src: string;
  w: number;
  h: number;
  /** Corners of the left-hand glass door: TL, TR, BR, BL. */
  door: Pt[];
};

// Wide shopfront (desktop / landscape).
const LANDSCAPE: Scene = {
  src: "/entrance-storefront.webp",
  w: 2048,
  h: 682,
  door: [
    [625, 190],
    [819, 190],
    [819, 649],
    [625, 649],
  ],
};

// Tall shopfront (phones / portrait): fills the width, sits on a plain cream page.
const PORTRAIT: Scene = {
  src: "/entrance-storefront-mobile.jpg",
  w: 851,
  h: 966,
  door: [
    [97, 377],
    [248, 377],
    [248, 827],
    [97, 827],
  ],
};

// What you see through the open door.
const INTERIOR_SRC = "/entrance-interior.jpg";
const PORTRAIT_BG = "#fff9f4";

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

  // Arriving with a #hash, or from a collection page's back link, skips the
  // door animation and lands straight on the target section.
  useLayoutEffect(() => {
    const journey = journeyRef.current;
    if (!journey) return;
    let fromBackLink = false;
    try {
      fromBackLink = sessionStorage.getItem("chamberi54-skip-entrance") === "1";
      sessionStorage.removeItem("chamberi54-skip-entrance");
    } catch {
      /* storage unavailable */
    }
    const hash = window.location.hash.slice(1);
    if (!fromBackLink && !hash) return;
    journey.classList.add("is-skipped");
    document.getElementById(hash || "colecciones")?.scrollIntoView();
  }, []);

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
    let W = 0;
    let H = 0;
    let D = 1;
    let portrait = false;
    let queued = false;
    let raf = 0;
    let request: () => void = () => {};

    // Images load on first use and re-trigger a render when ready.
    const cache = new Map<string, HTMLImageElement>();
    const get = (src: string) => {
      let i = cache.get(src);
      if (!i) {
        i = new Image();
        i.onload = () => request();
        i.src = src;
        cache.set(src, i);
      }
      return i;
    };
    const loaded = (i: HTMLImageElement) => i.complete && i.naturalWidth > 0;

    const path = (q: Pt[]) => {
      ctx.beginPath();
      ctx.moveTo(q[0][0], q[0][1]);
      for (let i = 1; i < q.length; i++) ctx.lineTo(q[i][0], q[i][1]);
      ctx.closePath();
    };

    // Affine triangle mapping; subdividing the door simulates perspective.
    const triangle = (img: HTMLImageElement, s: Pt[], t: Pt[]) => {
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

    const texture = (img: HTMLImageElement, door: Pt[], dst: Pt[]) => {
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
          const s = uv.map(([u, v]) => quad(door, u, v));
          const t = uv.map(([u, v]) => quad(dst, u, v));
          triangle(img, [s[0], s[1], s[2]], [t[0], t[1], t[2]]);
          triangle(img, [s[0], s[2], s[3]], [t[0], t[2], t[3]]);
        }
      }
      ctx.restore();
    };

    // The interior photo, cover-fitted to the screen, slowly settling as we step in.
    const drawRoom = (p: number) => {
      const room = get(INTERIOR_SRC);
      if (!loaded(room)) {
        ctx.fillStyle = "#2a2118";
        ctx.fillRect(0, 0, W, H);
        return;
      }
      const rw = room.naturalWidth;
      const rh = room.naturalHeight;
      const scale =
        Math.max(W / rw, H / rh) * mix(1.13, 1, smooth(0.25, 0.9, p));
      const dw = rw * scale;
      const dh = rh * scale;
      ctx.drawImage(room, (W - dw) / 2, (H - dh) / 2, dw, dh);
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, "rgba(39,29,15,.10)");
      g.addColorStop(1, "rgba(25,20,12,.37)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    };

    const render = () => {
      queued = false;
      if (!W || !H) return;
      const sc = portrait ? PORTRAIT : LANDSCAPE;
      const img = get(sc.src);
      get(INTERIOR_SRC);
      const door = sc.door;
      const doorW = door[1][0] - door[0][0];
      const doorH = door[3][1] - door[0][1];
      const doorCx = (door[0][0] + door[1][0]) / 2;
      const doorCy = (door[0][1] + door[3][1]) / 2;

      const rect = journey.getBoundingClientRect();
      const stickyTop = parseFloat(getComputedStyle(stage).top) || 0;
      const distance = Math.max(1, journey.offsetHeight - H);
      const p = mq.matches ? 0 : clamp((stickyTop - rect.top) / distance);

      ctx.setTransform(D, 0, 0, D, 0, 0);
      ctx.clearRect(0, 0, W, H);

      if (portrait) {
        ctx.fillStyle = PORTRAIT_BG;
        ctx.fillRect(0, 0, W, H);
      } else {
        const bg = ctx.createRadialGradient(W / 2, H * 0.45, 0, W / 2, H * 0.45, Math.max(W, H) * 0.8);
        bg.addColorStop(0, "#28535a");
        bg.addColorStop(1, "#0c292e");
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, W, H);
        if (loaded(img)) {
          const backdropScale = Math.max(W / sc.w, H / sc.h);
          ctx.save();
          ctx.globalAlpha = 0.4;
          ctx.filter = "blur(32px)";
          ctx.drawImage(
            img,
            (W - sc.w * backdropScale) / 2, (H - sc.h * backdropScale) / 2,
            sc.w * backdropScale, sc.h * backdropScale,
          );
          ctx.restore();
        }
      }

      if (loaded(img)) {
        // Landscape keeps the whole shopfront in view (cropping only the stone
        // wall on narrow screens); portrait fits the width exactly.
        const fit = portrait ? W / sc.w : Math.min(H / sc.h, W / 1000);
        const move = smooth(0.15, 0.83, p);
        const angle = smooth(0.025, 0.43, p) * Math.PI * 0.465;
        const target =
          Math.max(W / (doorW * 0.856), H / (doorH * 0.915)) * 1.22;
        // Logarithmic camera scale = continuous forward movement, not a sudden zoom.
        const scale = fit * Math.pow(target / fit, move);
        const pan = smooth(0.12, 0.7, p);
        const endX = doorCx + doorW * (18 / 194);
        let cx: number;
        let cy: number;
        if (portrait) {
          // Image sits at the top of the stage until it is big enough to cover it.
          const halfW = W / (2 * scale);
          const halfH = H / (2 * scale);
          cx = clamp(mix(sc.w / 2, endX, pan), halfW, Math.max(halfW, sc.w - halfW));
          cy =
            sc.h * scale >= H
              ? clamp(mix(sc.h / 2, doorCy, pan), halfH, sc.h - halfH)
              : halfH;
        } else {
          cx = mix(sc.w / 2, endX, pan);
          cy = mix(sc.h / 2, doorCy - 0.5, pan);
        }
        const ox = W / 2 - cx * scale;
        const oy = H / 2 - cy * scale;

        ctx.save();
        ctx.translate(ox, oy);
        ctx.scale(scale, scale);
        if (!portrait) {
          ctx.shadowColor = "#0007";
          ctx.shadowBlur = 22 / scale;
        }
        ctx.drawImage(img, 0, 0);
        ctx.shadowBlur = 0;
        if (angle > 0.0001) {
          // Through the glass: the interior photo.
          ctx.save();
          path(door);
          ctx.clip();
          ctx.setTransform(D, 0, 0, D, 0, 0);
          drawRoom(p);
          ctx.fillStyle = `rgba(13,19,17,${0.42 * (1 - smooth(0.05, 0.7, p))})`;
          ctx.fillRect(0, 0, W, H);
          ctx.restore();

          // The door swinging open.
          const co = Math.cos(angle);
          const si = Math.sin(angle);
          const tl = door[0];
          const bl = door[3];
          const dst: Pt[] = [
            tl,
            [
              tl[0] + (door[1][0] - tl[0]) * co + doorW * (10 / 194) * si,
              door[1][1] + doorH * (42 / 459) * si,
            ],
            [
              bl[0] + (door[2][0] - bl[0]) * co + doorW * (10 / 194) * si,
              door[2][1] - doorH * (45 / 459) * si,
            ],
            bl,
          ];
          texture(img, door, dst);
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
      }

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

    request = () => {
      if (!queued) {
        queued = true;
        raf = requestAnimationFrame(render);
      }
    };

    const resize = () => {
      const r = stage.getBoundingClientRect();
      W = r.width;
      H = r.height;
      portrait = W / H < 1;
      journey.classList.toggle("is-portrait", portrait);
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
    resize();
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
        <h1 className="sr-only">
          Chamberí 54 — Objetos que cuentan historias
        </h1>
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
            <div className="entrance-tagline">Objetos que cuentan historias</div>
            <p>
              Esculturas y detalles hechos a mano en el barrio de Chamberí.
            </p>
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
