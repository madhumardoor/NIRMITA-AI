import { useEffect, useState } from "react";
import { getRooms, type Drawing, type Rooms } from "./api";

function Bars({ title, data }: { title: string; data: [string, number][] }) {
  const max = Math.max(...data.map(([, v]) => v), 1);
  return (
    <section className="mb-6">
      <h2 className="mb-2 font-semibold">{title}</h2>
      {data.map(([label, value], i) => (
        <div key={i} className="flex items-center gap-2 py-0.5">
          <span className="w-32 truncate">{label}</span>
          <span className="flex-1"><span className="block h-4 bg-neutral-900" style={{ width: `${(value / max) * 100}%` }} /></span>
          <span className="w-20 text-right">{value}</span>
        </div>
      ))}
    </section>
  );
}

export default function Analytics({ drawing }: { drawing: Drawing }) {
  const [result, setResult] = useState<Rooms | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    getRooms(drawing.version_id).then(setResult).catch((e: Error) => setError(e.message));
  }, [drawing.version_id]);
  const names = result?.rooms.map((r, i) => r.name ?? `Unnamed ${i + 1}`) ?? [];

  return (
    <div className="h-full overflow-auto bg-white p-4">
      <p className="mb-3">Download report:{" "}
        {["pdf", "csv", "json"].map((k) => (
          <a key={k} className="mr-3 underline" href={`/api/versions/${drawing.version_id}/report.${k}`}>{k.toUpperCase()}</a>
        ))}
      </p>
      {error && <p role="alert" className="text-red-700">{error}</p>}
      {!result && !error && <p>Calculating rooms…</p>}
      {result && (
        <>
          <h2 className="font-semibold">Rooms: {result.rooms.length}, total area {result.total_area} {result.area_unit}</h2>
          {result.warnings.map((w) => <p key={w} className="text-amber-800">{w}</p>)}
          <div className="my-3 overflow-x-auto">
            <table className="w-full text-left">
              <thead><tr><th>Room</th><th>Area ({result.area_unit})</th><th>Perimeter ({result.length_unit})</th><th>Confidence</th></tr></thead>
              <tbody>
                {result.rooms.map((r, i) => (
                  <tr key={i} className="border-t border-neutral-300">
                    <td>{names[i]}{r.contains_others && " (outer outline)"}</td>
                    <td>{r.area}</td><td>{r.perimeter}</td><td>{r.confidence}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Bars title={`Room areas (${result.area_unit})`} data={result.rooms.map((r, i) => [names[i], r.area])} />
        </>
      )}
      <Bars title="Entities by type" data={Object.entries(drawing.summary.entity_types)} />
      <Bars title="Entities by layer" data={Object.entries(drawing.summary.layers)} />
    </div>
  );
}
