import { useEffect, useState } from "react";
import { getRooms, listDrawings, type Drawing } from "./api";

interface Room { name: string; x: number; y: number; w: number; h: number }
interface Result { lines: { item: string; quantity: number; unit: string; cost: number }[]; total: number; note: string }
const METRES: Record<string, number> = { mm: 0.001, cm: 0.01, m: 1, in: 0.0254, ft: 0.3048 };
const RATES = { floor_rate: "Flooring /m²", paint_rate: "Paint /m²", wall_tile_rate: "Wall tiles /m²", skirting_rate: "Skirting /m" };

export default function Extras({ rooms, onOpen }: { rooms: Room[]; onOpen: (rooms: Room[]) => void }) {
  const [drawings, setDrawings] = useState<Drawing[]>([]);
  const [rates, setRates] = useState<Record<string, string>>({});
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { listDrawings().then(setDrawings).catch(() => setError("Could not list drawings.")); }, []);
  useEffect(() => setResult(null), [rooms]);

  async function open(d: Drawing) {
    setError("");
    try {
      const k = METRES[d.summary.units ?? ""];
      if (!k) throw new Error("That drawing has no usable units.");
      const found = (await getRooms(d.version_id)).rooms as unknown as { name: string | null; contains_others: boolean; outline: [number, number][] }[];
      const boxes = found.filter((r) => !r.contains_others).map((r) => {
        const xs = r.outline.map((p) => p[0] * k), ys = r.outline.map((p) => -p[1] * k);
        return { name: r.name ?? "ROOM", x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
      });
      if (!boxes.length) throw new Error("No closed room outlines in that drawing.");
      const left = Math.min(...boxes.map((b) => b.x)), top = Math.min(...boxes.map((b) => b.y));
      const round = (v: number) => Math.round(v * 100) / 100;
      onOpen(boxes.map((b) => ({ name: b.name, x: round(b.x - left + 1), y: round(b.y - top + 1), w: round(b.w), h: round(b.h) })));
    } catch (e) { setError(e instanceof Error ? e.message : "Could not open the drawing."); }
  }

  async function quote(pdf: boolean) {
    setError("");
    const body = { rooms, ...Object.fromEntries(Object.keys(RATES).map((k) => [k, Number(rates[k]) || 0])) };
    const res = await fetch(pdf ? "/api/quote/pdf" : "/api/quote", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    if (!res?.ok) return setError("Could not calculate. Check the rates and the backend.");
    if (!pdf) return setResult(await res.json());
    Object.assign(document.createElement("a"), { href: URL.createObjectURL(await res.blob()), download: "estimate.pdf" }).click();
  }

  const field = "w-full border border-neutral-300 px-2 py-1";
  const button = "mb-1 w-full border border-neutral-900 bg-white py-1.5 disabled:opacity-40";
  return (
    <div className="my-4">
      <h2 className="mb-1 font-semibold">Open a drawing</h2>
      <select className={field} value="" aria-label="Drawing to open" onChange={(e) => open(drawings[Number(e.target.value)])}>
        <option value="" disabled>Choose a DXF version</option>
        {drawings.map((d, i) => <option key={d.version_id} value={i}>{d.file_name}, v{d.version}</option>)}
      </select>
      <h2 className="mb-1 mt-4 font-semibold">Material estimate</h2>
      {Object.entries(RATES).map(([k, label]) => <input key={k} type="number" min="0" className={`${field} mb-1`} placeholder={`${label} rate`} aria-label={label} value={rates[k] ?? ""} onChange={(e) => { setRates({ ...rates, [k]: e.target.value }); setResult(null); }} />)}
      <button className={button} disabled={!rooms.length} onClick={() => quote(false)}>Calculate</button>
      <button className={button} disabled={!rooms.length} onClick={() => quote(true)}>PDF quotation</button>
      {error && <p role="alert" className="text-red-700">{error}</p>}
      {result && <div className="text-xs">
        {result.lines.map((l) => <p key={l.item} className="flex justify-between"><span>{l.item}, {l.quantity} {l.unit}</span><b>{l.cost.toLocaleString()}</b></p>)}
        <p className="flex justify-between border-t border-neutral-900 text-sm"><b>Total</b><b>{result.total.toLocaleString()}</b></p>
        <p className="text-amber-800">{result.note}</p>
      </div>}
    </div>
  );
}
