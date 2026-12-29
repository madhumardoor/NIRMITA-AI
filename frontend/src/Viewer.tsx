import { useRef, useState, type ReactNode } from "react";
import type { Drawing, Entity, Point } from "./api";

function shape(e: Entity, size: number): ReactNode {
  const d = e.data;
  if (d.start && d.end) return <line x1={d.start[0]} y1={d.start[1]} x2={d.end[0]} y2={d.end[1]} />;
  if (d.points) {
    const pts = d.points.map((p) => p.join(",")).join(" ");
    return d.closed ? <polygon points={pts} /> : <polyline points={pts} />;
  }
  if (d.center && d.radius !== undefined) {
    const [cx, cy] = d.center, r = d.radius;
    if (e.type === "CIRCLE") return <circle cx={cx} cy={cy} r={r} />;
    const a = d.start_angle ?? 0, sweep = ((d.end_angle ?? 0) - a + 360) % 360;
    const at = (deg: number): Point =>
      [cx + r * Math.cos((deg * Math.PI) / 180), cy + r * Math.sin((deg * Math.PI) / 180)];
    return <path d={`M ${at(a)} A ${r} ${r} 0 ${sweep > 180 ? 1 : 0} 1 ${at(a + sweep)}`} />;
  }
  if (d.insert) {
    const [x, y] = d.insert;
    return (
      <text transform={`translate(${x} ${y}) scale(1 -1)`} fontSize={size} stroke="none" fill="currentColor">
        {d.text ?? `▢ ${d.block}`}
      </text>
    );
  }
  return null;
}

interface Props {
  drawing: Drawing; entities: Entity[]; hidden: Set<string>;
  colors?: Map<string, string>; selected: Entity | null; onSelect: (e: Entity | null) => void;
}

export default function Viewer({ drawing, entities, hidden, selected, onSelect, colors }: Props) {
  const box = drawing.summary.bounding_box;
  const w = box ? box.max[0] - box.min[0] : 100, h = box ? box.max[1] - box.min[1] : 100;
  const size = Math.max(w, h) || 100;
  const fit = {
    x: (box?.min[0] ?? 0) - size * 0.05, y: -(box?.max[1] ?? 100) - size * 0.05,
    w: w + size * 0.1, h: h + size * 0.1,
  };
  const [view, setView] = useState(fit);
  const svg = useRef<SVGSVGElement>(null);

  // Converts screen pixels to drawing units
  const scale = () => 1 / (svg.current?.getScreenCTM()?.a ?? 1);

  function zoom(factor: number) {
    setView((v) => ({
      x: v.x + (v.w * (1 - factor)) / 2, y: v.y + (v.h * (1 - factor)) / 2,
      w: v.w * factor, h: v.h * factor,
    }));
  }

  return (
    <div className="relative h-full min-h-80 bg-white">
      <svg ref={svg} className="h-full w-full cursor-crosshair touch-none"
        viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
        onWheel={(e) => zoom(e.deltaY > 0 ? 1.15 : 1 / 1.15)}
        onClick={() => onSelect(null)}
        onPointerMove={(e) => {
          if (e.buttons !== 1) return;
          const k = scale(), dx = e.movementX * k, dy = e.movementY * k;
          setView((v) => ({ ...v, x: v.x - dx, y: v.y - dy }));
        }}>
        <g transform="scale(1 -1)" fill="none" stroke="currentColor">
          {entities.map((e, i) => hidden.has(e.layer) ? null : (
            <g key={i} vectorEffect="non-scaling-stroke"
              className={`[&_*]:[vector-effect:non-scaling-stroke] ${e === selected ? "text-blue-600 stroke-[3]" : colors?.get(e.handle ?? "") ?? ""}`}
              pointerEvents="visibleStroke"
              onClick={(ev) => { ev.stopPropagation(); onSelect(e); }}>
              {shape(e, size * 0.03)}
            </g>
          ))}
        </g>
      </svg>
      <div className="absolute right-2 top-2 flex gap-px bg-neutral-900 border border-neutral-900">
        <button className="bg-white px-3 py-1" onClick={() => zoom(1 / 1.3)} aria-label="Zoom in">+</button>
        <button className="bg-white px-3 py-1" onClick={() => zoom(1.3)} aria-label="Zoom out">−</button>
        <button className="bg-white px-3 py-1" onClick={() => setView(fit)}>Fit</button>
      </div>
    </div>
  );
}
