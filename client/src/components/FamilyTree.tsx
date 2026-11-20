import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Maximize, ZoomIn, ZoomOut } from "lucide-react";
import type { TreeData } from "../api/types";
import { initials } from "../lib/dates";
import { layoutTree, NODE_H, NODE_W, type LayoutNode } from "../lib/treeLayout";

interface View {
  x: number;
  y: number;
  k: number;
}

const MIN_K = 0.12;
const MAX_K = 2.5;
/** Default zoom: readable nodes, centered on the family root. */
const DEFAULT_K = 0.8;
/** Velocity (px/ms) above which a released pan keeps gliding. */
const FLICK_MIN = 0.05;
/** Velocity below which the glide stops. */
const FLICK_STOP = 0.01;
/** Momentum decay per millisecond (~half speed every 180 ms). */
const FLICK_DECAY = 0.0037;

export function FamilyTree({
  data,
  selectedId,
  highlightId,
  onSelect,
}: {
  data: TreeData;
  selectedId: number | null;
  highlightId: number | null;
  onSelect: (id: number) => void;
}) {
  const layout = useMemo(() => layoutTree(data), [data]);
  const containerRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<View>({ x: 0, y: 0, k: 1 });
  const [size, setSize] = useState({ w: 800, h: 600 });
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ startDist: number; startK: number; mid: { x: number; y: number } } | null>(null);
  const panned = useRef(false);
  /** Smoothed pan velocity (px/ms) used for flick momentum. */
  const vel = useRef({ x: 0, y: 0 });
  const lastMove = useRef<{ x: number; y: number; t: number } | null>(null);
  const momentumRaf = useRef<number | null>(null);

  const stopMomentum = useCallback(() => {
    if (momentumRaf.current !== null) {
      cancelAnimationFrame(momentumRaf.current);
      momentumRaf.current = null;
    }
  }, []);

  // Google Maps-style glide: after a fast pan is released, keep moving in the
  // same direction with exponential friction until the velocity fades out.
  // The view is clamped so the tree never glides entirely out of sight.
  const startMomentum = useCallback(() => {
    if (Math.hypot(vel.current.x, vel.current.y) < FLICK_MIN) return;
    stopMomentum();
    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(50, now - last);
      last = now;
      const decay = Math.exp(-dt * FLICK_DECAY);
      vel.current.x *= decay;
      vel.current.y *= decay;
      setView((v) => {
        const el = containerRef.current;
        let x = v.x + vel.current.x * dt;
        let y = v.y + vel.current.y * dt;
        if (el) {
          x = Math.min(Math.max(x, 16 - layout.width * v.k), el.clientWidth - 16);
          y = Math.min(Math.max(y, 16 - layout.height * v.k), el.clientHeight - 16);
        }
        return { ...v, x, y };
      });
      if (Math.hypot(vel.current.x, vel.current.y) < FLICK_STOP) {
        momentumRaf.current = null;
        return;
      }
      momentumRaf.current = requestAnimationFrame(step);
    };
    momentumRaf.current = requestAnimationFrame(step);
  }, [layout, stopMomentum]);

  useEffect(() => stopMomentum, [stopMomentum]);

  const fit = useCallback(() => {
    stopMomentum();
    const el = containerRef.current;
    if (!el || layout.width === 0) return;
    const cw = el.clientWidth;
    const ch = el.clientHeight;
    const k = Math.min(cw / layout.width, ch / layout.height, 1.1);
    setView({
      k,
      x: (cw - layout.width * k) / 2,
      y: Math.max(12, (ch - layout.height * k) / 2),
    });
  }, [layout, stopMomentum]);

  // Default view: readable zoom centered on the family root (the whole tree is
  // far too wide to fit usefully); "Fit to screen" still fits everything.
  const defaultView = useCallback(() => {
    stopMomentum();
    const el = containerRef.current;
    if (!el || layout.width === 0) return;
    const cw = el.clientWidth;
    const ch = el.clientHeight;
    const k = DEFAULT_K;
    const root = layout.nodes.find((n) => n.isRoot);
    setView({
      k,
      x: root ? cw / 2 - (root.x + NODE_W / 2) * k : (cw - layout.width * k) / 2,
      y: Math.max(12, (ch - layout.height * k) / 2),
    });
  }, [layout, stopMomentum]);

  const centerOn = useCallback(
    (node: LayoutNode, k: number) => {
      stopMomentum();
      const el = containerRef.current;
      if (!el) return;
      setView({
        k,
        x: el.clientWidth / 2 - (node.x + NODE_W / 2) * k,
        y: el.clientHeight / 2 - (node.y + NODE_H / 2) * k,
      });
    },
    [stopMomentum],
  );

  // Track container size; fit on first layout.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      setSize({ w: el.clientWidth, h: el.clientHeight });
    });
    ro.observe(el);
    setSize({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);

  const fittedFor = useRef<string>("");
  useEffect(() => {
    const key = `${data.people.length}:${layout.width}x${layout.height}`;
    if (fittedFor.current !== key) {
      fittedFor.current = key;
      defaultView();
    }
  }, [layout, defaultView, data.people.length]);

  // Center on highlighted node (search).
  useEffect(() => {
    if (highlightId === null) return;
    const node = layout.nodes.find((n) => n.id === highlightId);
    if (!node) return;
    centerOn(node, Math.max(view.k, DEFAULT_K));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [highlightId]);

  const zoomAt = useCallback((cx: number, cy: number, factor: number) => {
    setView((v) => {
      const k = Math.min(MAX_K, Math.max(MIN_K, v.k * factor));
      const scale = k / v.k;
      return { k, x: cx - (cx - v.x) * scale, y: cy - (cy - v.y) * scale };
    });
  }, []);

  // Capture wheel (scroll + trackpad pinch) over the tree so the page never
  // scrolls or the browser never pinch-zooms while the pointer is here. React's
  // onWheel is passive and cannot preventDefault, so attach a non-passive
  // native listener instead.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheelNative = (e: WheelEvent) => {
      e.preventDefault();
      stopMomentum();
      const rect = el.getBoundingClientRect();
      zoomAt(e.clientX - rect.left, e.clientY - rect.top, Math.exp(-e.deltaY * 0.0015));
    };
    el.addEventListener("wheel", onWheelNative, { passive: false });
    return () => el.removeEventListener("wheel", onWheelNative);
  }, [zoomAt, stopMomentum]);

  const onPointerDown = useCallback(
    (e: React.PointerEvent) => {
      stopMomentum();
      vel.current = { x: 0, y: 0 };
      lastMove.current = null;
      (e.target as Element).setPointerCapture?.(e.pointerId);
      pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      panned.current = false;
      if (pointers.current.size === 2) {
        const [a, b] = [...pointers.current.values()];
        gesture.current = {
          startDist: Math.hypot(a.x - b.x, a.y - b.y),
          startK: view.k,
          mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
        };
      }
    },
    [view.k, stopMomentum],
  );

  const onPointerMove = useCallback(
    (e: React.PointerEvent) => {
      const prev = pointers.current.get(e.pointerId);
      if (!prev) return;
      const cur = { x: e.clientX, y: e.clientY };
      pointers.current.set(e.pointerId, cur);

      if (pointers.current.size === 2 && gesture.current) {
        const [a, b] = [...pointers.current.values()];
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        const g = gesture.current;
        const k = Math.min(MAX_K, Math.max(MIN_K, (g.startK * dist) / g.startDist));
        const rect = containerRef.current!.getBoundingClientRect();
        const cx = g.mid.x - rect.left;
        const cy = g.mid.y - rect.top;
        setView((v) => {
          const scale = k / v.k;
          return { k, x: cx - (cx - v.x) * scale, y: cy - (cy - v.y) * scale };
        });
        panned.current = true;
      } else if (pointers.current.size === 1) {
        const dx = cur.x - prev.x;
        const dy = cur.y - prev.y;
        if (Math.abs(dx) + Math.abs(dy) > 3) panned.current = true;
        setView((v) => ({ ...v, x: v.x + dx, y: v.y + dy }));
        // Track a smoothed velocity so a fast release can glide.
        const lm = lastMove.current;
        if (lm) {
          const dt = e.timeStamp - lm.t;
          if (dt > 0 && dt <= 100) {
            vel.current.x = (0.8 * dx + 0.2 * vel.current.x * dt) / dt;
            vel.current.y = (0.8 * dy + 0.2 * vel.current.y * dt) / dt;
          } else {
            vel.current = { x: 0, y: 0 };
          }
        }
        lastMove.current = { x: cur.x, y: cur.y, t: e.timeStamp };
      }
    },
    [],
  );

  const onPointerUp = useCallback(
    (e: React.PointerEvent) => {
      pointers.current.delete(e.pointerId);
      if (pointers.current.size < 2) gesture.current = null;
      if (pointers.current.size === 0) startMomentum();
    },
    [startMomentum],
  );

  const handleNodeClick = useCallback(
    (id: number) => {
      if (panned.current) return;
      onSelect(id);
    },
    [onSelect],
  );

  const btn =
    "flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-surface text-ink-soft shadow-sm transition hover:text-ink";

  return (
    <div
      ref={containerRef}
      className="relative h-full w-full touch-none select-none overflow-hidden rounded-2xl border border-line bg-cream-deep/40"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      <svg width={size.w} height={size.h} className="block">
        <g transform={`translate(${view.x},${view.y}) scale(${view.k})`}>
          {/* sibling buses: drop from the family, across, drop to each child */}
          {layout.buses.map((b, i) => (
            <path
              key={`b-${i}`}
              d={
                `M ${b.x0} ${b.y0} V ${b.busY} H ${b.xs[0]} H ${b.xs[b.xs.length - 1]}` +
                b.xs.map((x) => ` M ${x} ${b.busY} V ${b.y1}`).join("")
              }
              fill="none"
              stroke="var(--color-line)"
              strokeWidth={1.5}
            />
          ))}
          {/* secondary parents (dashed) */}
          {layout.secondary.map((e, i) => (
            <line
              key={`s-${i}`}
              x1={e.x1}
              y1={e.y1}
              x2={e.x2}
              y2={e.y2}
              stroke="var(--color-line)"
              strokeWidth={1.5}
              strokeDasharray="5 4"
            />
          ))}
          {/* marriage lines */}
          {layout.marriages.map((m, i) => (
            <line
              key={`m-${i}`}
              x1={m.x1}
              y1={m.y1}
              x2={m.x2}
              y2={m.y2}
              stroke="var(--color-primary)"
              strokeWidth={2.5}
              strokeLinecap="round"
            />
          ))}
          {/* nodes */}
          {layout.nodes.map((n) => (
            <TreeNode
              key={n.id}
              node={n}
              selected={n.id === selectedId}
              highlighted={n.id === highlightId}
              onClick={() => handleNodeClick(n.id)}
            />
          ))}
        </g>
      </svg>

      {/* controls */}
      <div className="absolute right-3 top-3 flex flex-col gap-1.5">
        <button className={btn} aria-label="Zoom in" onClick={() => zoomAt(size.w / 2, size.h / 2, 1.3)}>
          <ZoomIn size={17} />
        </button>
        <button className={btn} aria-label="Zoom out" onClick={() => zoomAt(size.w / 2, size.h / 2, 1 / 1.3)}>
          <ZoomOut size={17} />
        </button>
        <button className={btn} aria-label="Fit to screen" onClick={fit}>
          <Maximize size={17} />
        </button>
      </div>

      <div className="pointer-events-none absolute bottom-3 left-3 rounded-lg bg-surface/85 px-2.5 py-1 text-xs font-bold text-ink-faint shadow-sm">
        {data.people.length} people · drag to pan · scroll or pinch to zoom
      </div>
    </div>
  );
}

const NAME_X = 46;
const NAME_FONT = 13;
const NAME_MAX_W = NODE_W - NAME_X - 8;

/**
 * Longest prefix of `name` (plus an ellipsis) that fits in `maxW` px.
 * Measured with a temporary hidden text node inside the same SVG context so
 * the font metrics match the rendered name exactly.
 */
function fitName(name: string, host: Element, maxW: number): string {
  const meas = document.createElementNS("http://www.w3.org/2000/svg", "text");
  meas.setAttribute("font-size", String(NAME_FONT));
  meas.setAttribute("font-weight", "700");
  meas.style.visibility = "hidden";
  host.appendChild(meas);
  try {
    meas.textContent = name;
    if (meas.getComputedTextLength() <= maxW) return name;
    meas.textContent = "…";
    const dotW = meas.getComputedTextLength();
    meas.textContent = name;
    let lo = 0;
    let hi = name.length;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (meas.getSubStringLength(0, mid) + dotW <= maxW) lo = mid;
      else hi = mid - 1;
    }
    return name.slice(0, lo) + "…";
  } finally {
    meas.remove();
  }
}

function TreeNode({
  node,
  selected,
  highlighted,
  onClick,
}: {
  node: LayoutNode;
  selected: boolean;
  highlighted: boolean;
  onClick: () => void;
}) {
  const clipId = `av-${node.id}`;
  const isRoot = node.isRoot;
  const groupRef = useRef<SVGGElement>(null);
  const [name, setName] = useState(node.name);
  const [fontTick, setFontTick] = useState(0);

  // Web fonts can load after the first paint and change text widths;
  // re-measure once they have settled.
  useEffect(() => {
    let cancelled = false;
    document.fonts?.ready.then(() => {
      if (!cancelled) setFontTick((t) => t + 1);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useLayoutEffect(() => {
    const host = groupRef.current;
    if (!host) return;
    setName(fitName(node.name, host, NAME_MAX_W));
  }, [node.name, fontTick]);

  return (
    <g
      ref={groupRef}
      transform={`translate(${node.x},${node.y})`}
      onClick={onClick}
      className="cursor-pointer"
      role="button"
      aria-label={node.name}
    >
      {node.photo && (
        <clipPath id={clipId}>
          <circle cx={26} cy={NODE_H / 2} r={16} />
        </clipPath>
      )}
      <rect
        width={NODE_W}
        height={NODE_H}
        rx={14}
        fill={selected ? "var(--color-primary-softer)" : isRoot ? "var(--color-warn-soft)" : "var(--color-surface)"}
        stroke={
          highlighted
            ? "var(--color-primary)"
            : selected
              ? "var(--color-primary)"
              : isRoot
                ? "var(--color-warn)"
                : "var(--color-line)"
        }
        strokeWidth={highlighted || selected ? 2.5 : 1.25}
        strokeDasharray={highlighted && !selected ? "5 3" : undefined}
      />
      {/* avatar */}
      <circle cx={26} cy={NODE_H / 2} r={16} fill="var(--color-primary-soft)" />
      {node.photo ? (
        <image
          href={node.photo}
          x={10}
          y={NODE_H / 2 - 16}
          width={32}
          height={32}
          preserveAspectRatio="xMidYMid slice"
          clipPath={`url(#${clipId})`}
        />
      ) : (
        <text
          x={26}
          y={NODE_H / 2 + 4}
          textAnchor="middle"
          fontSize={11}
          fontWeight={700}
          fill="var(--color-primary-deep)"
        >
          {initials(node.name)}
        </text>
      )}
      <text x={NAME_X} y={NODE_H / 2 - 2} fontSize={NAME_FONT} fontWeight={700} fill="var(--color-ink)">
        {name}
      </text>
      <text x={NAME_X} y={NODE_H / 2 + 14} fontSize={10.5} fontWeight={700} fill="var(--color-ink-faint)">
        {node.number != null ? `#${node.number}` : isRoot ? "Family root" : ""}
      </text>
    </g>
  );
}
