import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Check, Pause, Play } from "lucide-react";
import {
  STILL_YAW,
  TALL,
  WIDE,
  PITCH,
  project,
  type CardId,
} from "@/components/site/vault3d/layout";
import type { VaultScene } from "@/components/site/vault3d/scene";
import stillWide from "@/assets/vault3d/still-wide.webp";
import stillTall from "@/assets/vault3d/still-tall.webp";

const pct = (n: number) => `${(n * 100).toFixed(2)}%`;

function restingPlace(id: CardId) {
  const w = project(WIDE, WIDE.cards[id], STILL_YAW);
  const t = project(TALL, TALL.cards[id], STILL_YAW);
  return {
    "--wx": pct(w.x),
    "--wy": pct(w.y),
    "--tx": pct(t.x),
    "--ty": pct(t.y),
  } as CSSProperties;
}

function prefersStill() {
  const nav = navigator as Navigator & {
    connection?: { saveData?: boolean };
    deviceMemory?: number;
  };
  return (
    window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
    nav.connection?.saveData === true ||
    (nav.deviceMemory ?? 8) <= 2
  );
}

const LABEL = "How a deal moves from chat, into the vault, to the seller";

/* Chat → vault → payout, as a live 3D scene that turns as you scroll.
   A matching still picture shows first, and stays for slow devices, data
   saving, and anyone who has turned animations off. */
export function VaultFlow() {
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const playing = useRef(true);
  const [paused, setPaused] = useState(false);
  const [live, setLive] = useState(false);

  useEffect(() => {
    const el = stage.current;
    const cv = canvas.current;
    if (!el || !cv || prefersStill()) return;

    let scene: VaultScene | null = null;
    let story: typeof import("@/components/site/vault3d/scene").story;
    let loop = 11;
    let frame = 0;
    let near = false;
    let loading = false;
    let ended = false;
    let clock = 0.4;
    let last = 0;
    let yaw = STILL_YAW;
    let pitch = PITCH;
    let aimX = 0;
    let aimY = 0;
    let sharpness = 1;
    let times: number[] = [];
    const cards = [...el.querySelectorAll<HTMLElement>("[data-card]")];

    /* Back to the still picture, for good. */
    const retire = () => {
      ended = true;
      cancelAnimationFrame(frame);
      setLive(false);
      for (const c of cards) {
        c.style.removeProperty("transform");
        c.style.removeProperty("--lit");
      }
      scene?.dispose();
      scene = null;
    };

    const fit = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 1.75) * sharpness;
      const w = Math.round(el.clientWidth * ratio);
      const h = Math.round(el.clientHeight * ratio);
      if (cv.width !== w || cv.height !== h) {
        cv.width = w;
        cv.height = h;
      }
    };

    /* Watches real frame times: first draw fewer pixels, then give up. */
    const tooSlow = (dt: number) => {
      times.push(dt);
      if (times.length < 45) return false;
      const middle = [...times].sort((a, b) => a - b)[22];
      times = [];
      if (middle < 28) return false;
      if (sharpness === 1) {
        sharpness = 0.65;
        fit();
        return false;
      }
      return middle > 42;
    };

    const draw = (now: number) => {
      frame = 0;
      if (ended || !scene || !near || document.hidden) return;
      const dt = last ? now - last : 16;
      if (last && tooSlow(dt)) return retire();
      last = now;
      if (playing.current) clock += Math.min(dt, 60) / 1000;

      const box = el.getBoundingClientRect();
      const through = (box.top + box.height / 2) / window.innerHeight; // 1 at the bottom, 0 at the top
      const wantYaw = Math.max(-0.55, Math.min(0.55, (0.5 - through) * 1.1)) + aimX * 0.16;
      const wantPitch = PITCH + aimY * 0.07;
      const ease = 1 - Math.exp(-Math.min(dt, 60) / 160);
      yaw += (wantYaw - yaw) * ease;
      pitch += (wantPitch - pitch) * ease;

      const t = (clock / loop) % 1;
      const shot = scene.render(t, yaw, pitch);
      const s = story(t);
      const rest = el.clientWidth / el.clientHeight > 1 ? WIDE : TALL;
      for (const c of cards) {
        const id = c.dataset.card as CardId;
        const home = project(rest, rest.cards[id], STILL_YAW);
        const dx = (shot.cards[id].x - home.x) * box.width;
        const dy = (shot.cards[id].y - home.y) * box.height;
        c.style.transform = `translate(-50%, -50%) translate3d(${dx.toFixed(2)}px, ${dy.toFixed(2)}px, 0)`;
        if (id === "confirm" || id === "paid") c.style.setProperty("--lit", s[id].toFixed(3));
      }
      frame = requestAnimationFrame(draw);
    };
    const wake = () => {
      last = 0;
      times = [];
      if (!frame && !ended && scene) frame = requestAnimationFrame(draw);
    };

    const load = async () => {
      if (loading || ended) return;
      loading = true;
      try {
        const mod = await import("@/components/site/vault3d/scene");
        if (ended) return;
        story = mod.story;
        loop = mod.LOOP_SECONDS;
        scene = new mod.VaultScene(cv);
        fit();
        setLive(true);
        wake();
      } catch {
        // No WebGL2, or it failed to start: the still picture is already there.
        retire();
      }
    };

    const seen = new IntersectionObserver(
      ([e]) => {
        near = e.isIntersecting;
        if (!near) return;
        if (scene) wake();
        else void load();
      },
      { rootMargin: "200px" },
    );
    seen.observe(el);
    const sized = new ResizeObserver(() => scene && fit());
    sized.observe(el);

    const onAim = (e: PointerEvent) => {
      const box = el.getBoundingClientRect();
      aimX = ((e.clientX - box.left) / box.width - 0.5) * 2;
      aimY = ((e.clientY - box.top) / box.height - 0.5) * 2;
    };
    const offAim = () => {
      aimX = aimY = 0;
    };
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onCalm = () => calm.matches && retire();
    el.addEventListener("pointermove", onAim);
    el.addEventListener("pointerleave", offAim);
    el.addEventListener("pointercancel", offAim);
    cv.addEventListener("webglcontextlost", retire);
    document.addEventListener("visibilitychange", wake);
    calm.addEventListener("change", onCalm);

    return () => {
      ended = true;
      cancelAnimationFrame(frame);
      seen.disconnect();
      sized.disconnect();
      el.removeEventListener("pointermove", onAim);
      el.removeEventListener("pointerleave", offAim);
      el.removeEventListener("pointercancel", offAim);
      cv.removeEventListener("webglcontextlost", retire);
      document.removeEventListener("visibilitychange", wake);
      calm.removeEventListener("change", onCalm);
      scene?.dispose();
    };
  }, []);

  return (
    <figure className="vault3d" aria-label={LABEL}>
      <div ref={stage} className="vault3d-stage" data-live={live}>
        <Picture wide={stillWide} tall={stillTall} />
        <canvas ref={canvas} aria-hidden className="vault3d-canvas" />

        <Messages />

        {live && (
          <button
            type="button"
            className="vault3d-pause"
            aria-label={paused ? "Play the vault animation" : "Pause the vault animation"}
            onClick={() => {
              playing.current = paused;
              setPaused(!paused);
            }}
          >
            {paused ? <Play /> : <Pause />}
          </button>
        )}
      </div>
    </figure>
  );
}

function Picture({ wide, tall }: { wide: string; tall: string }) {
  return (
    <div
      aria-hidden
      className="vault3d-still"
      style={{ "--wide": `url(${wide})`, "--tall": `url(${tall})` } as CSSProperties}
    />
  );
}

function Messages() {
  return (
    <>
      <Glass id="ask">Is it still available?</Glass>
      <Glass id="reply">
        Yes. Pay through ZUNO
        <small>and I&apos;ll ship today</small>
      </Glass>
      <Glass id="confirm">
        <span className="vault3d-tick" aria-hidden>
          <Check strokeWidth={3} />
        </span>
        <span>
          Buyer confirms
          <small>Item arrived</small>
        </span>
      </Glass>
      <Glass id="paid">
        <small>Paid to seller</small>
        <strong>KES 12,000</strong>
      </Glass>
    </>
  );
}

function Glass({ id, children }: { id: CardId; children: ReactNode }) {
  return (
    <p data-card={id} className="vault3d-card" style={restingPlace(id)}>
      {children}
    </p>
  );
}
