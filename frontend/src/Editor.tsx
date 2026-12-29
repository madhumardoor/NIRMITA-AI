import { useEffect, useRef, useState, type PointerEvent } from "react";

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

export default function Editor({ onSave }: { onSave: (file: File) => void }) {
  const [rooms, setRooms] = useState<Room[]>(saved);
  const [past, setPast] = useState<Room[][]>([]);
  const [picked, setPicked] = useState(-1);
  const [three, setThree] = useState(false);
  const [text, setText] = useState("");
  const [name, setName] = useState("my-plan");
  const [error, setError] = useState("");
  const drag = useRef<{ x: number; y: number; start: Room; i: number; draw: boolean } | null>(null);
  useEffect(() => { try { localStorage.setItem("nirmita-draft", JSON.stringify(rooms)); } catch { /* optional */ } }, [rooms]);

  const remember = () => setPast((p) => [...p.slice(-50), rooms]);
  const replace = (next: Room[]) => { remember(); setRooms(next); setPicked(-1); };
  const change = (patch: Partial<Room>) => { remember(); setRooms(rooms.map((r, i) => (i === picked ? { ...r, ...patch } : r))); };

  function point(e: PointerEvent<SVGSVGElement>) {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(e.currentTarget.getScreenCTM()!.inverse());
    return { x: snap(p.x), y: snap(p.y) };
  }
  function down(e: PointerEvent<SVGSVGElement>) {
    const p = point(e), hit = (e.target as SVGElement).dataset.i;
    const i = hit === undefined ? rooms.length : Number(hit);
    const start = hit === undefined ? room("ROOM", p.x, p.y, 0.25, 0.25) : rooms[i];
    remember();
    if (hit === undefined) setRooms([...rooms, start]);
    drag.current = { ...p, start, i, draw: hit === undefined };
    setPicked(i);
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function move(e: PointerEvent<SVGSVGElement>) {
    const d = drag.current;
    if (!d) return;
    const p = point(e);
    const next = d.draw
      ? { ...d.start, x: Math.min(d.x, p.x), y: Math.min(d.y, p.y), w: Math.abs(p.x - d.x) || 0.25, h: Math.abs(p.y - d.y) || 0.25 }
      : { ...d.start, x: d.start.x + p.x - d.x, y: d.start.y + p.y - d.y };
    setRooms((all) => all.map((r, i) => (i === d.i ? next : r)));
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

  const sel = rooms[picked];
  const button = "border border-neutral-900 bg-white px-3 py-1 disabled:opacity-40";
  const walls = rooms.flatMap((r) => {
    const c = [[r.x, r.y], [r.x + r.w, r.y], [r.x + r.w, r.y + r.h], [r.x, r.y + r.h]];
    return c.map((a, i) => [a, c[(i + 1) % 4]]);
  }).sort((a, b) => a[0][0] + a[0][1] + a[1][0] + a[1][1] - (b[0][0] + b[0][1] + b[1][0] + b[1][1]));

  return (
    <div className="h-full overflow-auto bg-white p-4">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        {Object.entries(TEMPLATES).map(([label, t]) => <button key={label} className={button} onClick={() => replace(t)}>{label}</button>)}
        <button className={button} onClick={() => setThree(!three)}>{three ? "2D plan" : "3D view"}</button>
        <button className={button} disabled={!past.length} onClick={() => { setRooms(past[past.length - 1]); setPast(past.slice(0, -1)); setPicked(-1); }}>Undo</button>
        <button className={button} disabled={!rooms.length} onClick={() => replace([])}>Clear</button>
        <b className="ml-auto">{rooms.length} rooms, {rooms.reduce((n, r) => n + r.w * r.h, 0).toFixed(2)} m²</b>
      </div>
      <form className="mb-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); const made = fromText(text); if (made.length) replace(made); else setError("Write sizes like: living 5x4, kitchen 3x4"); }}>
        <input className="flex-1 border border-neutral-400 px-2 py-1" value={text} aria-label="Rooms to create" placeholder="Quick layout: living 5x4, kitchen 3x4, bedroom 4x3.5" onChange={(e) => setText(e.target.value)} />
        <button className={button}>Create layout</button>
      </form>
      {three ? (
        <svg viewBox="-13 -2 32 20" className="w-full border border-neutral-300 bg-[#f6f6f3]" role="img" aria-label="3D view of the plan">
          {rooms.map((r, i) => <polygon key={i} fill="#d9b98c" points={[iso(r.x, r.y), iso(r.x + r.w, r.y), iso(r.x + r.w, r.y + r.h), iso(r.x, r.y + r.h)].join(" ")} />)}
          {walls.map(([a, b], i) => <polygon key={i} fill={a[1] === b[1] ? "#ffffffcc" : "#c9c9c4cc"} stroke="#111" strokeWidth="0.04" points={[iso(a[0], a[1]), iso(b[0], b[1]), iso(b[0], b[1], 1.2), iso(a[0], a[1], 1.2)].join(" ")} />)}
          {rooms.map((r, i) => <text key={i} fontSize="0.4" textAnchor="middle" transform={`translate(${iso(r.x + r.w / 2, r.y + r.h / 2)})`}>{r.name}</text>)}
        </svg>
      ) : (
        <svg viewBox="0 0 20 14" className="w-full cursor-crosshair touch-none border border-neutral-300" onPointerDown={down} onPointerMove={move} onPointerUp={() => { drag.current = null; }}>
          <defs><pattern id="grid" width="1" height="1" patternUnits="userSpaceOnUse"><path d="M1 0H0V1" fill="none" stroke="#ddd" strokeWidth="0.02" /></pattern></defs>
          <rect width="20" height="14" fill="url(#grid)" pointerEvents="none" />
          {rooms.map((r, i) => (
            <g key={i}>
              <rect data-i={i} x={r.x} y={r.y} width={r.w} height={r.h} className="cursor-move" fill={i === picked ? "#e8501f33" : "#d9b98c55"} stroke="#111" strokeWidth="0.1" />
              <text x={r.x + r.w / 2} y={r.y + r.h / 2} fontSize="0.32" textAnchor="middle" pointerEvents="none">{r.name}
                <tspan x={r.x + r.w / 2} dy="0.45">{r.w} × {r.h} m</tspan></text>
            </g>
          ))}
        </svg>
      )}
      <p className="my-2 text-neutral-600">Drag on empty space to draw a room. Drag a room to move it. Each square is 1 m.</p>
      {sel && (
        <div className="mb-3 flex flex-wrap gap-2">
          <input className="border border-neutral-400 px-2" value={sel.name} maxLength={60} aria-label="Room name" onChange={(e) => change({ name: e.target.value })} />
          {(["w", "h"] as const).map((k) => <label key={k}>{k === "w" ? "Width" : "Depth"} <input type="number" min="0.25" max="100" step="0.25" className="w-20 border border-neutral-400 px-1" value={sel[k]} onChange={(e) => Number(e.target.value) > 0 && change({ [k]: Number(e.target.value) })} /></label>)}
          <button className={button} onClick={() => replace(rooms.filter((_, i) => i !== picked))}>Delete room</button>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <input className="border border-neutral-400 px-2" value={name} maxLength={80} aria-label="Plan name" onChange={(e) => setName(e.target.value)} />
        <button className="bg-neutral-900 px-4 py-1 text-white disabled:opacity-40" disabled={!rooms.length} onClick={() => exportDxf(false)}>Save to project</button>
        <button className={button} disabled={!rooms.length} onClick={() => exportDxf(true)}>Download DXF</button>
      </div>
      {error && <p role="alert" className="text-red-700">{error}</p>}
    </div>
  );
}
