import { useState } from "react";
import { getEntities, type Drawing, type Entity } from "./api";
import Viewer from "./Viewer";

interface Item { status: string; old: Entity | null; new: Entity | null; changes: string[] }
interface Result { counts: Record<string, number>; items: Item[]; total_area: number[]; note: string }
const COLORS: Record<string, string> = {
  ADDED: "text-green-600", REMOVED: "text-red-600",
  MODIFIED: "text-orange-500", "POSSIBLY MODIFIED": "text-purple-600",
};

export default function Compare({ drawing, drawings }: { drawing: Drawing; drawings: Drawing[] }) {
  const [data, setData] = useState<{ old: Drawing; a: Entity[]; b: Entity[]; result: Result } | null>(null);
  const [error, setError] = useState("");

  async function run(old: Drawing) {
    setError(""); setData(null);
    try {
      const res = await fetch(`/api/compare?old=${old.version_id}&new=${drawing.version_id}`);
      const body = await res.json();
      if (!res.ok) throw new Error(body.detail);
      const [a, b] = await Promise.all([getEntities(old.version_id), getEntities(drawing.version_id)]);
      setData({ old, a, b, result: body });
    } catch (e) { setError(e instanceof Error ? e.message : "Comparison failed."); }
  }
  const colors = (side: "old" | "new") => new Map(data?.result.items.flatMap((i) => {
    const e = i[side];
    return e?.handle ? [[e.handle, COLORS[i.status]] as [string, string]] : [];
  }));

  return (
    <div className="h-full overflow-auto bg-white p-4">
      <label>Compare this version with{" "}
        <select className="border border-neutral-400 px-2 py-1" defaultValue=""
          onChange={(e) => run(drawings[Number(e.target.value)])}>
          <option value="" disabled>Choose the older version</option>
          {drawings.map((d, i) => d.version_id !== drawing.version_id &&
            <option key={d.version_id} value={i}>{d.file_name}, version {d.version}</option>)}
        </select>
      </label>
      {error && <p role="alert" className="text-red-700">{error}</p>}
      {data && <>
        <p className="my-2">{Object.entries(data.result.counts).map(([k, v]) => (
          <span key={k} className={`mr-4 ${COLORS[k] ?? ""}`}>{k} <b>{v}</b></span>))}</p>
        <p>Room area: {data.result.total_area[0]} then {data.result.total_area[1]}. {data.result.note}</p>
        <div className="my-2 grid gap-2 md:grid-cols-2">
          {([["Older", data.old, data.a, "old"], ["Newer", drawing, data.b, "new"]] as const).map(([title, d, list, side]) => (
            <div key={side} className="border border-neutral-300">
              <h2 className="px-2 font-semibold">{title}: version {d.version}</h2>
              <div className="h-80"><Viewer drawing={d} entities={list} hidden={new Set()}
                selected={null} onSelect={() => {}} colors={colors(side)} /></div>
            </div>
          ))}
        </div>
        {data.result.items.slice(0, 200).map((i, n) => (
          <p key={n} className={COLORS[i.status]}>
            {i.status}: {(i.new ?? i.old)!.type} on {(i.new ?? i.old)!.layer} {i.changes.join(", ")}
          </p>
        ))}
      </>}
    </div>
  );
}
