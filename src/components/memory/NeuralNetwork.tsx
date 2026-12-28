import { useEffect, useRef, useState } from "react";
import { Minus, Pause, Play, Plus, RotateCcw } from "lucide-react";
import type { GraphEdge, GraphNode } from "@/lib/memory/graph";
import { KINDS, KIND_ORDER } from "./kinds";

type Props = {
  nodes: GraphNode[];
  edges: GraphEdge[];
  /** Ids de registros que batem com a busca/filtro; null = sem filtro. */
  highlight: Set<string> | null;
  onSelectRecord: (id: string) => void;
  onSelectCategory: (name: string) => void;
};

type Projected = { node: GraphNode; x: number; y: number; depth: number; r: number };

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const START = { yaw: 0.5, pitch: -0.28, zoom: 1 };

/** Brilho pré-renderizado na cor do token (funciona com qualquer formato de cor). */
function glowSprite(color: string) {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d");
  if (!g) return c;
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, "rgba(0,0,0,1)");
  grad.addColorStop(0.25, "rgba(0,0,0,0.45)");
  grad.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  g.globalCompositeOperation = "source-in";
  g.fillStyle = color;
  g.fillRect(0, 0, 128, 128);
  return c;
}

export function NeuralNetwork({ nodes, edges, highlight, onSelectRecord, onSelectCategory }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const view = useRef({ ...START });
  const hover = useRef<string | null>(null);
  const [animate, setAnimate] = useState(true);
  const dataRef = useRef({ nodes, edges, highlight, animate });
  dataRef.current = { nodes, edges, highlight, animate };
  const handlers = useRef({ onSelectRecord, onSelectCategory });
  handlers.current = { onSelectRecord, onSelectCategory };

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) setAnimate(false);
  }, []);

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!wrap || !canvas || !ctx) return;

    const css = getComputedStyle(wrap);
    const token = (name: string) => css.getPropertyValue(name).trim();
    const colors = {
      line: token("--memory-line"),
      hub: token("--memory-hub"),
      text: token("--memory-space-foreground"),
      space: token("--memory-space"),
      kind: Object.fromEntries(KIND_ORDER.map((k) => [k, token(KINDS[k].token)])),
    };
    const sprites = new Map<string, HTMLCanvasElement>();
    const sprite = (color: string) => {
      let s = sprites.get(color);
      if (!s) sprites.set(color, (s = glowSprite(color)));
      return s;
    };
    const colorOf = (n: GraphNode) => (n.kind ? (colors.kind[n.kind] ?? colors.hub) : colors.hub);

    // Poeira de fundo, fixa e determinística.
    const dust = Array.from({ length: 110 }, (_, i) => ({
      x: (i * 0.618034) % 1,
      y: (i * 0.754877) % 1,
      a: 0.1 + ((i * 0.37) % 0.35),
    }));

    let width = 0;
    let height = 0;
    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      width = wrap.clientWidth;
      height = wrap.clientHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(wrap);

    let projected: Projected[] = [];
    const project = () => {
      const { yaw, pitch, zoom } = view.current;
      const cy = Math.cos(yaw);
      const sy = Math.sin(yaw);
      const cp = Math.cos(pitch);
      const sp = Math.sin(pitch);
      const scale = Math.min(width * 0.32, height * 0.28) * zoom;
      const size = clamp(Math.min(width, height) / 560, 0.7, 1.15) * Math.sqrt(zoom);
      projected = dataRef.current.nodes.map((node) => {
        const x1 = node.x * cy + node.z * sy;
        const z1 = -node.x * sy + node.z * cy;
        const y1 = node.y * cp - z1 * sp;
        const z2 = node.y * sp + z1 * cp;
        const f = 4 / (4 - z2);
        const base = node.type === "core" ? 15 : node.type === "category" ? 10 : 7;
        return {
          node,
          x: width / 2 + x1 * scale * f,
          y: height / 2 + y1 * scale * f,
          depth: clamp((z2 + 1.6) / 3.2, 0, 1),
          r: base * f * size,
        };
      });
    };

    let frame = 0;
    let last = performance.now();
    let time = 0;
    let dragging = false;

    const draw = (now: number) => {
      const dt = Math.min(64, now - last);
      last = now;
      const { edges, highlight, animate } = dataRef.current;
      if (animate) {
        time += dt;
        if (!dragging && !hover.current) view.current.yaw += dt * 0.00009;
      }
      project();
      const byId = new Map(projected.map((p) => [p.node.id, p]));
      const focus = hover.current;
      const near = new Set<string>();
      if (focus) {
        near.add(focus);
        edges.forEach((e) => {
          if (e.a === focus) near.add(e.b);
          if (e.b === focus) near.add(e.a);
        });
      }
      const dimmed = (n: GraphNode) =>
        (highlight && n.type === "record" && !highlight.has(n.id)) || (focus && !near.has(n.id));

      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = colors.text;
      dust.forEach((d) => {
        ctx.globalAlpha = d.a * 0.5;
        ctx.fillRect(d.x * width, d.y * height, 1.3, 1.3);
      });

      edges.forEach((edge, i) => {
        const a = byId.get(edge.a);
        const b = byId.get(edge.b);
        if (!a || !b) return;
        const depth = (a.depth + b.depth) / 2;
        const active = focus && (edge.a === focus || edge.b === focus);
        const faded = dimmed(a.node) || dimmed(b.node);
        const cross = edge.type === "link" || edge.type === "tag";
        // Leve curvatura dá o aspecto de sinapse.
        const bend = (i % 2 ? 1 : -1) * 0.09;
        const mx = (a.x + b.x) / 2 - (b.y - a.y) * bend;
        const my = (a.y + b.y) / 2 + (b.x - a.x) * bend;
        ctx.strokeStyle = cross ? colorOf(b.node) : colors.line;
        ctx.globalAlpha = active ? 0.95 : faded ? 0.05 : (cross ? 0.28 : 0.4) * (0.35 + depth);
        ctx.lineWidth = active ? 1.8 : edge.type === "trunk" ? 1.4 : 0.9;
        ctx.setLineDash(edge.type === "tag" ? [3, 5] : []);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.quadraticCurveTo(mx, my, b.x, b.y);
        ctx.stroke();

        // Impulso elétrico percorrendo a conexão.
        if (animate && !faded && (i % 2 === 0 || active || edge.type === "trunk")) {
          const t = (time * 0.00028 + i * 0.173) % 1;
          const u = 1 - t;
          const px = u * u * a.x + 2 * u * t * mx + t * t * b.x;
          const py = u * u * a.y + 2 * u * t * my + t * t * b.y;
          ctx.globalAlpha = (0.35 + depth * 0.65) * Math.sin(Math.PI * t);
          ctx.drawImage(sprite(colorOf(b.node)), px - 7, py - 7, 14, 14);
        }
      });
      ctx.setLineDash([]);

      const ordered = [...projected].sort((a, b) => a.depth - b.depth);
      const records = projected.length;
      ordered.forEach((p, i) => {
        const { node } = p;
        const faded = dimmed(node);
        const found = highlight?.has(node.id);
        const color = colorOf(node);
        const pulse = animate ? 1 + Math.sin(time * 0.002 + i) * 0.12 : 1;
        const glow = p.r * (node.type === "record" ? 4.2 : 4.8) * pulse * (found ? 1.5 : 1);
        ctx.globalAlpha = faded ? 0.08 : 0.35 + p.depth * 0.6;
        ctx.drawImage(sprite(color), p.x - glow, p.y - glow, glow * 2, glow * 2);
        ctx.globalAlpha = faded ? 0.18 : 0.55 + p.depth * 0.45;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r * (hover.current === node.id ? 1.35 : 1), 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = colors.text;
        ctx.globalAlpha *= 0.85;
        ctx.beginPath();
        ctx.arc(p.x - p.r * 0.22, p.y - p.r * 0.22, p.r * 0.34, 0, Math.PI * 2);
        ctx.fill();
        if (found || hover.current === node.id) {
          ctx.globalAlpha = 0.9;
          ctx.strokeStyle = colors.text;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r + 5, 0, Math.PI * 2);
          ctx.stroke();
        }
      });

      // Rótulos: os da frente primeiro, sem sobrepor uns aos outros.
      const placed: { x: number; y: number; w: number; h: number }[] = [];
      const priority = (p: Projected) =>
        (p.node.id === focus ? 100 : 0) +
        (highlight?.has(p.node.id) ? 50 : 0) +
        (p.node.type === "core" ? 30 : p.node.type === "category" ? 20 : 0) +
        p.depth;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      [...projected]
        .sort((a, b) => priority(b) - priority(a))
        .forEach((p) => {
          const { node } = p;
          const forced = node.id === focus;
          if (!forced) {
            if (dimmed(node)) return;
            if (node.type === "record" && !highlight?.has(node.id)) {
              if (p.depth < (records > 30 && view.current.zoom < 1.3 ? 0.66 : 0.22)) return;
            }
          }
          const hub = node.type !== "record";
          ctx.font = `${hub ? 700 : 500} ${hub ? 12.5 : 11.5}px Inter, sans-serif`;
          const label =
            !forced && node.label.length > 30 ? `${node.label.slice(0, 28)}…` : node.label;
          const w = ctx.measureText(label).width + 14;
          const h = 19;
          const x = clamp(p.x - w / 2, 4, Math.max(4, width - w - 4));
          const free = (top: number) =>
            !placed.some((o) => x < o.x + o.w && x + w > o.x && top < o.y + o.h && top + h > o.y);
          // Abaixo do neurônio; se já houver rótulo ali, acima.
          const below = p.y + p.r + 5;
          const y = forced || free(below) ? below : p.y - p.r - 5 - h;
          if (!forced && !free(y)) return;
          placed.push({ x, y, w, h });
          ctx.globalAlpha = hub ? 0.85 : 0.72;
          ctx.fillStyle = colors.space;
          ctx.beginPath();
          ctx.roundRect(x, y, w, h, 9);
          ctx.fill();
          ctx.globalAlpha = hub ? 1 : 0.6 + p.depth * 0.4;
          ctx.fillStyle = colors.text;
          ctx.fillText(label, x + w / 2, y + h / 2 + 0.5);
        });
      ctx.globalAlpha = 1;
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);

    /* ----------------------------- interação ----------------------------- */
    const pointers = new Map<number, { x: number; y: number }>();
    let moved = 0;
    const local = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    };
    const hit = (x: number, y: number) =>
      [...projected]
        .sort((a, b) => b.depth - a.depth)
        .find((p) => p.node.type !== "core" && Math.hypot(p.x - x, p.y - y) <= p.r + 9)?.node ?? null;

    const down = (e: PointerEvent) => {
      canvas.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, local(e));
      dragging = true;
      if (pointers.size === 1) moved = 0;
    };
    const move = (e: PointerEvent) => {
      const pos = local(e);
      const prev = pointers.get(e.pointerId);
      if (!prev) {
        const node = hit(pos.x, pos.y);
        hover.current = node?.id ?? null;
        canvas.style.cursor = node ? "pointer" : "grab";
        return;
      }
      if (pointers.size === 2) {
        const other = [...pointers.entries()].find(([id]) => id !== e.pointerId)?.[1];
        if (other) {
          const before = Math.hypot(prev.x - other.x, prev.y - other.y);
          const after = Math.hypot(pos.x - other.x, pos.y - other.y);
          if (before > 0) view.current.zoom = clamp((view.current.zoom * after) / before, 0.5, 3);
          moved += 10;
        }
      } else {
        moved += Math.hypot(pos.x - prev.x, pos.y - prev.y);
        view.current.yaw += (pos.x - prev.x) * 0.006;
        view.current.pitch = clamp(view.current.pitch - (pos.y - prev.y) * 0.006, -1.3, 1.3);
        canvas.style.cursor = "grabbing";
      }
      pointers.set(e.pointerId, pos);
    };
    const up = (e: PointerEvent) => {
      const pos = local(e);
      pointers.delete(e.pointerId);
      dragging = pointers.size > 0;
      canvas.style.cursor = "grab";
      if (e.type !== "pointerup" || moved > 6 || dragging) return;
      const node = hit(pos.x, pos.y);
      hover.current = null;
      if (node?.type === "record") handlers.current.onSelectRecord(node.id);
      if (node?.type === "category") handlers.current.onSelectCategory(node.label);
    };
    const leave = () => {
      if (!pointers.size) hover.current = null;
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      view.current.zoom = clamp(view.current.zoom * (e.deltaY < 0 ? 1.1 : 0.9), 0.5, 3);
    };
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointercancel", up);
    canvas.addEventListener("pointerleave", leave);
    canvas.addEventListener("wheel", wheel, { passive: false });
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", up);
      canvas.removeEventListener("pointerleave", leave);
      canvas.removeEventListener("wheel", wheel);
    };
  }, []);

  const control =
    "flex h-9 w-9 items-center justify-center rounded-full bg-memory-space-foreground/10 text-memory-space-foreground backdrop-blur transition hover:bg-memory-space-foreground/20";

  return (
    <div
      ref={wrapRef}
      className="relative h-[68vh] max-h-[760px] min-h-[440px] w-full overflow-hidden rounded-3xl bg-memory-space"
    >
      <div
        aria-hidden
        className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,var(--memory-space-glow),transparent_68%)]"
      />
      <canvas
        ref={canvasRef}
        role="img"
        aria-label="Rede neural dos registros. Arraste para girar, use a roda para aproximar e clique num ponto para abrir."
        className="absolute inset-0 h-full w-full cursor-grab touch-none"
      />
      <div className="pointer-events-none absolute bottom-3 left-4 right-28 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-memory-space-foreground/75">
        {KIND_ORDER.map((k) => (
          <span key={k} className="flex items-center gap-1.5">
            <span className={`h-2 w-2 rounded-full ${KINDS[k].dot}`} />
            {KINDS[k].label}
          </span>
        ))}
        <span className="hidden w-full opacity-70 sm:block">
          Arraste para girar · role para aproximar · clique para abrir
        </span>
      </div>
      <div className="absolute bottom-3 right-3 flex flex-col gap-1.5">
        <button
          type="button"
          className={control}
          aria-label="Aproximar"
          onClick={() => (view.current.zoom = clamp(view.current.zoom * 1.2, 0.5, 3))}
        >
          <Plus className="h-4 w-4" />
        </button>
        <button
          type="button"
          className={control}
          aria-label="Afastar"
          onClick={() => (view.current.zoom = clamp(view.current.zoom / 1.2, 0.5, 3))}
        >
          <Minus className="h-4 w-4" />
        </button>
        <button
          type="button"
          className={control}
          aria-label="Centralizar"
          onClick={() => Object.assign(view.current, START)}
        >
          <RotateCcw className="h-4 w-4" />
        </button>
        <button
          type="button"
          className={control}
          aria-label={animate ? "Pausar movimento" : "Retomar movimento"}
          onClick={() => setAnimate((a) => !a)}
        >
          {animate ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
        </button>
      </div>
    </div>
  );
}
