import { useState } from "react";
import type { Drawing } from "./api";

interface Room { name: string; status: string; outline: [number, number][]; area_change: number; perimeter_change: number; cost: number }
interface Result { rooms: Room[]; total_cost: number; total_area_change: number; checks: string[] }
const FILL: Record<string, string> = { NEW: "#16a34a55", REMOVED: "#dc262655", CHANGED: "#e8501f66", SAME: "#0000000a" };

export default function Impact({ drawing, drawings }: { drawing: Drawing; drawings: Drawing[] }) {
  const [old, setOld] = useState("");
  const [floor, setFloor] = useState("");
  const [skirting, setSkirting] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");

  async function run() {
    setError(""); setResult(null);
    const res = await fetch(`/api/impact?old=${old}&new=${drawing.version_id}&floor_rate=${floor || 0}&skirting_rate=${skirting || 0}`);
    const body = await res.json();
    if (res.ok) setResult(body);
    else setError(typeof body.detail === "string" ? body.detail : "Check the rates and try again.");
  }
  const pts = result?.rooms.flatMap((r) => r.outline) ?? [];
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const box = pts.length ? `${Math.min(...xs)} ${-Math.max(...ys)} ${Math.max(...xs) - Math.min(...xs)} ${Math.max(...ys) - Math.min(...ys)}` : "";
  const field = "border border-neutral-900 bg-white px-2 py-1.5";

  return (
    <div className="h-full overflow-auto bg-white p-5">
      <h2 className="text-xl font-semibold">What does this revision cost?</h2>
      <div className="my-3 flex flex-wrap gap-2">
        <select className={field} value={old} aria-label="Older version" onChange={(e) => setOld(e.target.value)}>
          <option value="">Choose the older version</option>
          {drawings.filter((d) => d.version_id !== drawing.version_id).map((d) =>
            <option key={d.version_id} value={d.version_id}>{d.file_name}, version {d.version}</option>)}
        </select>
        <input className={field} type="number" min="0" value={floor} placeholder="Flooring rate per m²" aria-label="Flooring rate per square metre" onChange={(e) => setFloor(e.target.value)} />
        <input className={field} type="number" min="0" value={skirting} placeholder="Skirting rate per m" aria-label="Skirting rate per metre" onChange={(e) => setSkirting(e.target.value)} />
        <button className="bg-[#e8501f] px-4 font-semibold text-black disabled:opacity-40" disabled={!old} onClick={run}>Calculate impact</button>
      </div>
      {error && <p role="alert" className="text-red-700">{error}</p>}
      {result && <>
        <p className="border-y-2 border-neutral-900 py-3 text-2xl font-semibold">
          Cost change {result.total_cost.toLocaleString()} · Area change {result.total_area_change} m²
        </p>
        <svg viewBox={box} className="my-4 h-64 w-full" role="img" aria-label="Plan with changed rooms highlighted">
          <g transform="scale(1 -1)">{result.rooms.map((r, i) =>
            <polygon key={i} points={r.outline.join(" ")} fill={FILL[r.status]} stroke="#111" vectorEffect="non-scaling-stroke" />)}</g>
        </svg>
        <table className="w-full text-left">
          <thead><tr><th>Room</th><th>Status</th><th>Area m²</th><th>Perimeter m</th><th>Cost</th></tr></thead>
          <tbody>{result.rooms.map((r, i) =>
            <tr key={i} className="border-t border-neutral-300"><td>{r.name}</td><td>{r.status}</td><td>{r.area_change}</td><td>{r.perimeter_change}</td><td>{r.cost.toLocaleString()}</td></tr>)}</tbody>
        </table>
        {result.checks.map((c) => <p key={c} className="mt-2 text-amber-800">Check: {c}</p>)}
        <p className="mt-3 text-neutral-500">Estimate from room outlines and your rates. It ignores door openings, wastage and labour.</p>
      </>}
    </div>
  );
}
