import { useEffect, useRef, useState, type PointerEvent } from "react";

import Extras from "./Extras";
import { furniture, openings, tint } from "./plan";

interface Room { name: string; x: number; y: number; w: number; h: number }
const room = (name: string, x: number, y: number, w: number, h: number): Room => ({ name, x, y, w, h });
const TEMPLATES: Record<string, Room[]> = {
  Studio: [room("STUDIO", 2, 2, 6, 5), room("BATH", 8, 2, 2, 2.5), room("KITCHEN", 8, 4.5, 2, 2.5)],
  "1 bedroom": [room("LIVING", 2, 2, 5, 4), room("KITCHEN", 7, 2, 3, 4), room("BEDROOM", 2, 6, 4, 3.5), room("BATH", 6, 6, 2, 2.5)],
  "2 bedroom": [room("LIVING", 2, 2, 6, 4), room("KITCHEN", 8, 2, 3.5, 4), room("BEDROOM 1", 2, 6, 4, 4), room("BATH", 6, 6, 2, 4), room("BEDROOM 2", 8, 6, 3.5, 4)],
};
const snap = (v: number) => Math.round(v * 4) / 4;
const iso = (x: number, y: number, z = 0) => `${(x - y) * 0.866},${(x + y) * 0.5 - z}`;

function fromText(text: string): Room[] {
  let x = 1, y = 1, row = 0;
  return [...text.matchAll(/([a-z][a-z0-9 ]*?)\s+(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)/gi)].map((m) => {
    const w = Math.min(Number(m[2]), 18) || 1, h = Math.min(Number(m[3]), 12) || 1;
    if (x + w > 19) { x = 1; y += row; row = 0; }
    const made = room(m[1].trim().toUpperCase(), x, y, w, h);
    x += w; row = Math.max(row, h);
    return made;
  });
}

function saved(): Room[] {
  try { return JSON.parse(localStorage.getItem("nirmita-draft") ?? "[]"); } catch { return []; }
}

export default function Editor({ onSave, onClose }: { onSave: (file: File) => void; onClose: () => void }) {
  const [rooms, setRooms] = useState<Room[]>(saved);
  const [past, setPast] = useState<Room[][]>([]);
  const [picked, setPicked] = useState(-1);
  const [angle, setAngle] = useState(0);
  const [tool, setTool] = useState<"select" | "room">("select");
  const [three, setThree] = useState(false);
  const [view, setView] = useState({ x: -1.5, y: -1.5, w: 22 });
  const [ratio, setRatio] = useState(0.6);
  const [text, setText] = useState("");
  const [name, setName] = useState("my-plan");
  const [error, setError] = useState("");
  const area = useRef<HTMLDivElement>(null);
  const [idea, setIdea] = useState("");
  const [busy, setBusy] = useState(false);
  const [plans, setPlans] = useState<{ understood: string; source: string; notes: string[]; options: { label: string; area: number; fits: boolean | null; rooms: Room[] }[] } | null>(null);

  function fit(next: Room[]) {
    if (!next.length) return setView({ x: -1.5, y: -1.5, w: 22 });
    const right = Math.max(...next.map((r) => r.x + r.w)), bottom = Math.max(...next.map((r) => r.y + r.h));
    setView({ x: -1.5, y: -1.5, w: Math.max(right + 3, (bottom + 3) / ratio) });
  }
  function apply(next: Room[]) { replace(next); fit(next); }
  async function generate() {
    setBusy(true); setError("");
    const res = await fetch("/api/designs/generate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ idea }) }).catch(() => null);
    setBusy(false);
    if (!res?.ok) return setError("Could not generate plans. Check the backend and write at least 3 characters.");
    const body = await res.json();
    setPlans(body);
    apply(body.options[1].rooms);
  }
  const drag = useRef<{ x: number; y: number; cx: number; cy: number; start?: Room; i: number; draw: boolean; moved: boolean } | null>(null);

  useEffect(() => { try { localStorage.setItem("nirmita-draft", JSON.stringify(rooms)); } catch { /* optional */ } }, [rooms]);
  useEffect(() => {
    const watch = new ResizeObserver(([e]) => setRatio(e.contentRect.height / e.contentRect.width || 0.6));
    watch.observe(area.current!);
    return () => watch.disconnect();
  }, []);

  const remember = () => setPast((p) => [...p.slice(-50), rooms]);
  const replace = (next: Room[]) => { remember(); setRooms(next); setPicked(-1); };
  const change = (patch: Partial<Room>) => { remember(); setRooms(rooms.map((r, i) => (i === picked ? { ...r, ...patch } : r))); };
  const undo = () => { if (past.length) { setRooms(past[past.length - 1]); setPast(past.slice(0, -1)); setPicked(-1); } };
  const remove = () => { if (rooms[picked]) replace(rooms.filter((_, i) => i !== picked)); };
  const zoom = (k: number) => setView((v) => {
    const w = Math.min(120, Math.max(5, v.w * k));
    return { x: v.x + (v.w - w) / 2, y: v.y + ((v.w - w) * ratio) / 2, w };
  });

  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).tagName === "INPUT") return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") { e.preventDefault(); undo(); }
      else if (e.key === "Delete" || e.key === "Backspace") remove();
      else if (e.key === "v") setTool("select");
      else if (e.key === "r") setTool("room");
    };
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  });

  function point(e: PointerEvent<SVGSVGElement>) {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(e.currentTarget.getScreenCTM()!.inverse());
    return { x: snap(p.x), y: snap(p.y) };
  }
  function down(e: PointerEvent<SVGSVGElement>) {
    const p = point(e), hit = (e.target as SVGElement).dataset.i;
    const draw = tool === "room";
    const i = draw ? rooms.length : hit === undefined ? -1 : Number(hit);
    drag.current = { ...p, cx: e.clientX, cy: e.clientY, i, draw, moved: false, start: draw ? room("ROOM", p.x, p.y, 0, 0) : rooms[i] };
    setPicked(draw ? -1 : i);
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function move(e: PointerEvent<SVGSVGElement>) {
    const d = drag.current;
    if (!d) return;
    if (!d.start) { // dragging empty space pans the sheet
      const k = view.w / e.currentTarget.clientWidth;
      const dx = (e.clientX - d.cx) * k, dy = (e.clientY - d.cy) * k;
      d.cx = e.clientX; d.cy = e.clientY;
      return setView((v) => ({ ...v, x: v.x - dx, y: v.y - dy }));
    }
    const p = point(e), s = d.start;
    const next = d.draw
      ? { ...s, x: Math.min(d.x, p.x), y: Math.min(d.y, p.y), w: Math.abs(p.x - d.x), h: Math.abs(p.y - d.y) }
      : { ...s, x: s.x + p.x - d.x, y: s.y + p.y - d.y };
    if (!d.moved) {
      if (p.x === d.x && p.y === d.y) return;
      d.moved = true; remember();
    }
    setRooms((all) => (d.i < all.length ? all.map((r, i) => (i === d.i ? next : r)) : [...all, next]));
    setPicked(d.i);
  }
  function up() {
    if (drag.current?.draw) setRooms((all) => all.filter((r) => r.w > 0 && r.h > 0));
    drag.current = null;
  }

  async function exportDxf(download: boolean) {
    setError("");
    const res = await fetch("/api/designs/dxf", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ rooms }) }).catch(() => null);
    if (!res?.ok) return setError("Could not create the DXF. Check the backend and room sizes.");
    const file = new File([await res.blob()], `${name.trim() || "my-plan"}.dxf`);
    if (!download) return onSave(file);
    const a = document.createElement("a");
    a.href = URL.createObjectURL(file); a.download = file.name; a.click();
  }

  function exportPng() { // saves whatever is on screen, 2D or 3D
    const svg = area.current!.querySelector("svg")!;
    const width = svg.clientWidth * 2, height = svg.clientHeight * 2;
    const copy = svg.cloneNode(true) as SVGSVGElement;
    copy.setAttribute("width", String(width));
    copy.setAttribute("height", String(height));
    copy.setAttribute("font-family", "sans-serif");
    const image = new Image();
    image.onload = () => {
      const canvas = Object.assign(document.createElement("canvas"), { width, height });
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(image, 0, 0);
      Object.assign(document.createElement("a"), { href: canvas.toDataURL("image/png"), download: `${name.trim() || "my-plan"}.png` }).click();
    };
    image.onerror = () => setError("Could not create the PNG.");
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(copy))}`;
  }

  const sel = rooms[picked];
  const button = "border border-neutral-300 bg-white px-3 py-1.5 hover:border-neutral-900 disabled:opacity-40";
  const side = (on: boolean) => `w-full px-1 py-3 text-xs disabled:opacity-30 ${on ? "bg-[#e8501f] font-semibold text-black" : "hover:bg-neutral-700"}`;
  const walls = rooms.flatMap((r) => {
    const c = [[r.x, r.y], [r.x + r.w, r.y], [r.x + r.w, r.y + r.h], [r.x, r.y + r.h]];
    return c.map((a, i) => [a, c[(i + 1) % 4]]);
  }).sort((a, b) => a[0][0] + a[0][1] + a[1][0] + a[1][1] - (b[0][0] + b[0][1] + b[1][0] + b[1][1]));
  const cos = Math.cos((angle * Math.PI) / 180), sin = Math.sin((angle * Math.PI) / 180);
  const turn = (x: number, y: number): [number, number] => [x * cos - y * sin, x * sin + y * cos];
  const iso3 = (x: number, y: number, z = 0) => iso(...turn(x, y), z);
  const depth = (x: number, y: number) => { const [u, v] = turn(x, y); return u + v; };
  const [hidden, setHidden] = useState<string[]>([]);
  const gaps = openings(rooms).filter((g) => !hidden.includes(`${g.a}|${g.b}`));
  const items = rooms.flatMap(furniture);
  const flat = (a: number[], b: number[], low: number, high: number) => [iso3(a[0], a[1], low), iso3(b[0], b[1], low), iso3(b[0], b[1], high), iso3(a[0], a[1], high)].join(" ");
  const faces = [
    ...walls.map(([a, b]) => ({ d: (depth(a[0], a[1]) + depth(b[0], b[1])) / 2, points: flat(a, b, 0, 1.2), fill: a[1] === b[1] ? "#ffffffaa" : "#c9c9c4aa" })),
    ...gaps.map(({ a, b, door }) => ({ d: (depth(a[0], a[1]) + depth(b[0], b[1])) / 2 + 0.01, points: flat(a, b, door ? 0 : 0.4, door ? 1 : 0.95), fill: door ? "#7a5230" : "#8cc8ee" })),
    ...items.flatMap((f) => {
      const x2 = f.x + f.w, y2 = f.y + f.h, d = depth(f.x + f.w / 2, f.y + f.h / 2);
      const c: [number, number][] = [[f.x, f.y], [x2, f.y], [x2, y2], [f.x, y2]];
      return [
        ...c.map((from, i) => {
          const to = c[(i + 1) % 4];
          return { d: d + (depth(...from) + depth(...to)) * 1e-5 - 2e-5 * depth(f.x, f.y), points: flat(from, to, 0, f.z), fill: f.color };
        }),
        { d: d + 0.01, points: c.map(([x, y]) => iso3(x, y, f.z)).join(" "), fill: f.color }];
    }),
  ].sort((a, b) => a.d - b.d);
  const spots = rooms.flatMap((r) => [[r.x, r.y], [r.x + r.w, r.y], [r.x, r.y + r.h], [r.x + r.w, r.y + r.h]]);
  const turned = spots.map((p) => turn(p[0], p[1]));
  const us = turned.map((p) => (p[0] - p[1]) * 0.866), vs = turned.map((p) => (p[0] + p[1]) * 0.5);
  const fit3d = spots.length ? `${Math.min(...us) - 1} ${Math.min(...vs) - 2} ${Math.max(...us) - Math.min(...us) + 2} ${Math.max(...vs) - Math.min(...vs) + 3}` : "0 0 20 14";
  const vh = view.w * ratio, step = view.w > 40 ? 5 : 1, font = view.w * 0.011;
  const ticks = (from: number, size: number) => Array.from({ length: Math.ceil(size / step) + 1 }, (_, i) => (Math.ceil(from / step) + i) * step);

  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-[#f6f6f3]">
      <header className="flex flex-wrap items-center gap-2 border-b-4 border-[#e8501f] bg-white px-3 py-2 shadow-md">
        <button className={button} onClick={onClose}>← Back</button>
        <b className="mr-4">Floor plan designer</b>
        <input className="border border-neutral-300 px-2 py-1.5" value={name} maxLength={80} aria-label="Plan name" onChange={(e) => setName(e.target.value)} />
        <span className="ml-auto">{rooms.length} rooms, {rooms.reduce((n, r) => n + r.w * r.h, 0).toFixed(2)} m²</span>
        <button className={button} disabled={!rooms.length} onClick={exportPng}>Download PNG</button>
        <button className={button} disabled={!rooms.length} onClick={() => exportDxf(true)}>Download DXF</button>
        <button className="bg-neutral-900 px-4 py-1.5 text-white disabled:opacity-40" disabled={!rooms.length} onClick={() => exportDxf(false)}>Save to project</button>
      </header>
      {error && <p role="alert" className="bg-red-700 px-3 py-1 text-white">{error}</p>}
      <div className="flex min-h-0 flex-1">
        <nav className="w-16 shrink-0 bg-neutral-900 text-white">
          <button className={side(tool === "select")} onClick={() => { setTool("select"); setThree(false); }}>↖<br />Select</button>
          <button className={side(tool === "room")} onClick={() => { setTool("room"); setThree(false); }}>▭<br />Room</button>
          <button className={side(false)} disabled={!past.length} onClick={undo}>↶<br />Undo</button>
          <button className={side(false)} disabled={!sel} onClick={remove}>✕<br />Delete</button>
          <button className={side(three)} onClick={() => setThree(!three)}>◇<br />3D</button>
        </nav>
        <div ref={area} className="relative min-w-0 flex-1 bg-white">
          {three ? (
            <svg viewBox={fit3d} className="absolute inset-0 h-full w-full" role="img" aria-label="3D view of the plan">
              {rooms.map((r, i) => <polygon key={i} fill={tint(r.name)} points={[iso3(r.x, r.y), iso3(r.x + r.w, r.y), iso3(r.x + r.w, r.y + r.h), iso3(r.x, r.y + r.h)].join(" ")} />)}
              {faces.map((f, i) => <polygon key={i} points={f.points} fill={f.fill} stroke="#222" strokeWidth="0.025" />)}
              {rooms.map((r, i) => <text key={i} fontSize="0.4" textAnchor="middle" transform={`translate(${iso3(r.x + r.w / 2, r.y + r.h / 2)})`}>{r.name}</text>)}
            </svg>
          ) : (
            <svg viewBox={`${view.x} ${view.y} ${view.w} ${vh}`} className={`absolute inset-0 h-full w-full touch-none select-none ${tool === "room" ? "cursor-crosshair" : "cursor-grab"}`}
              onPointerDown={down} onPointerMove={move} onPointerUp={up} onWheel={(e) => zoom(e.deltaY > 0 ? 1.1 : 1 / 1.1)}>
              <defs><pattern id="grid" width="1" height="1" patternUnits="userSpaceOnUse"><path d="M1 0H0V1" fill="none" stroke="#e4e4e0" strokeWidth="0.02" /></pattern></defs>
              <rect x={view.x} y={view.y} width={view.w} height={vh} fill="url(#grid)" />
              {rooms.map((r, i) => (
                <g key={i}>
                  <rect data-i={i} x={r.x} y={r.y} width={r.w} height={r.h} fill={i === picked ? "#ffc4ad" : tint(r.name)} stroke="#111" strokeWidth="0.12" />
                </g>
              ))}
              <g pointerEvents="none">
                {items.map((f, i) => <rect key={i} x={f.x} y={f.y} width={f.w} height={f.h} fill={f.color} fillOpacity="0.45" stroke="#333" strokeWidth="0.025" />)}
                {gaps.map(({ a, b, door }, i) => door ? (
                  <g key={i} fill="none" stroke="#333" strokeWidth="0.03">
                    <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="#fff" strokeWidth="0.18" />
                    <path d={a[1] === b[1] ? `M${a} v0.9 A0.9 0.9 0 0 0 ${b}` : `M${a} h0.9 A0.9 0.9 0 0 1 ${b}`} />
                  </g>
                ) : <line key={i} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="#4aa3df" strokeWidth="0.14" />)}
              </g>
              {tool === "select" && gaps.map(({ a, b }) => (
                <line key={`${a}|${b}`} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="transparent" strokeWidth="0.35" className="cursor-pointer"
                  onPointerDown={(e) => { e.stopPropagation(); setHidden((h) => [...h, `${a}|${b}`]); }}><title>Click to remove</title></line>
              ))}
              <g textAnchor="middle" pointerEvents="none" stroke="#fff" strokeWidth="0.1" paintOrder="stroke" strokeLinejoin="round">
                {rooms.map((r, i) => (
                  <text key={i} x={r.x + r.w / 2} y={r.y + r.h / 2} fontSize="0.32" fontWeight="600">{r.name}
                    <tspan x={r.x + r.w / 2} dy="0.42" fontSize="0.26" fontWeight="400">{r.w} × {r.h} m</tspan></text>
                ))}
              </g>
              <g fontSize={font} fill="#555" pointerEvents="none">
                <rect x={view.x} y={view.y} width={view.w} height={font * 2} fill="#f0f0ec" />
                <rect x={view.x} y={view.y} width={font * 3} height={vh} fill="#f0f0ec" />
                {ticks(view.x, view.w).map((t) => <text key={t} x={t} y={view.y + font * 1.4} textAnchor="middle">{t}</text>)}
                {ticks(view.y, vh).map((t) => <text key={t} x={view.x + font * 1.5} y={t + font / 3} textAnchor="middle">{t}</text>)}
              </g>
            </svg>
          )}
          {three && <label className="absolute bottom-3 right-3 flex items-center gap-2 border border-neutral-900 bg-white px-3 py-2">Rotate
            <input type="range" min="0" max="360" step="5" value={angle} onChange={(e) => setAngle(Number(e.target.value))} />{angle}°</label>}
          {!three && <div className="absolute bottom-3 right-3 flex gap-1">
            <button className={button} aria-label="Zoom in" onClick={() => zoom(1 / 1.25)}>+</button>
            <button className={button} aria-label="Zoom out" onClick={() => zoom(1.25)}>−</button>
            <button className={button} onClick={() => fit(rooms)}>Fit plan</button>
          </div>}
        </div>
        <aside className="w-60 shrink-0 overflow-auto border-l border-neutral-300 bg-white p-3">
          <h2 className="mb-1 font-semibold">Describe your idea</h2>
          <textarea className="w-full border border-neutral-300 px-2 py-1" rows={3} maxLength={500} value={idea} aria-label="Your idea" placeholder="3BHK with garden, or office for 20 employees" onChange={(e) => setIdea(e.target.value)} />
          <button className="mb-2 w-full bg-[#e8501f] py-1.5 font-semibold disabled:opacity-40" disabled={busy || idea.trim().length < 3} onClick={generate}>{busy ? "Planning…" : "Generate plans"}</button>
          {plans && <div className="mb-4">
            <p className="mb-1 text-xs">Understood ({plans.source}): {plans.understood}</p>
            {plans.options.map((o) => <button key={o.label} className={`${button} mb-1 w-full`} onClick={() => apply(o.rooms)}>{o.label}, {o.area} m²{o.fits === false && " (exceeds plot)"}</button>)}
            {plans.notes.map((n) => <p key={n} className="text-xs text-amber-800">{n}</p>)}
          </div>}
          {hidden.length > 0 && <button className={`${button} mb-2 w-full`} onClick={() => setHidden([])}>Restore doors and windows</button>}
          <Extras rooms={rooms} onOpen={apply} />
          <h2 className="mb-1 font-semibold">Templates</h2>
          {Object.entries(TEMPLATES).map(([label, t]) => <button key={label} className={`${button} mb-1 w-full`} onClick={() => replace(t)}>{label}</button>)}
          <button className={`${button} w-full`} disabled={!rooms.length} onClick={() => replace([])}>Clear plan</button>
          <form className="my-4" onSubmit={(e) => { e.preventDefault(); const made = fromText(text); setError(made.length ? "" : "Write sizes like: living 5x4, kitchen 3x4"); if (made.length) replace(made); }}>
            <h2 className="mb-1 font-semibold">Quick layout</h2>
            <input className="mb-1 w-full border border-neutral-300 px-2 py-1" value={text} aria-label="Rooms to create" placeholder="living 5x4, kitchen 3x4" onChange={(e) => setText(e.target.value)} />
            <button className={`${button} w-full`}>Create</button>
          </form>
          <h2 className="mb-1 font-semibold">Selected room</h2>
          {sel ? <>
            <input className="mb-2 w-full border border-neutral-300 px-2 py-1" value={sel.name} maxLength={60} aria-label="Room name" onChange={(e) => change({ name: e.target.value })} />
            {(["w", "h"] as const).map((k) => <label key={k} className="mb-1 flex justify-between">{k === "w" ? "Width (m)" : "Depth (m)"}<input type="number" min="0.25" max="100" step="0.25" className="w-20 border border-neutral-300 px-1" value={sel[k]} onChange={(e) => Number(e.target.value) > 0 && change({ [k]: Number(e.target.value) })} /></label>)}
          </> : <p className="text-neutral-500">Click a room to edit it.</p>}
          <p className="mt-4 text-xs text-neutral-500">V select, R draw room, Delete remove, Ctrl+Z undo. Scroll to zoom, drag empty space to pan.</p>
        </aside>
      </div>
    </div>
  );
}
