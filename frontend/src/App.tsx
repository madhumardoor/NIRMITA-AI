import { useEffect, useState } from "react";
import { getEntities, listDrawings, uploadDrawing, type Drawing, type Entity } from "./api";
import Analytics from "./Analytics";
import Chat from "./Chat";
import Impact from "./Impact";
import Landing from "./Landing";
import Compare from "./Compare";
import Editor from "./Editor";
import Documents from "./Documents";
import Viewer from "./Viewer";

export default function App() {
  const [drawings, setDrawings] = useState<Drawing[]>([]);
  const [open, setOpen] = useState<{ drawing: Drawing; entities: Entity[] } | null>(null);
  const [hidden, setHidden] = useState(new Set<string>());
  const [selected, setSelected] = useState<Entity | null>(null);
  const [project, setProject] = useState("Demo");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [started, setStarted] = useState(false);
  const [view, setView] = useState("Drawing");

  async function run(task: () => Promise<void>) {
    setBusy(true); setMessage("");
    try { await task(); }
    catch (e) { setMessage(e instanceof Error ? e.message : "Something went wrong."); }
    finally { setBusy(false); }
  }
  const refresh = async () => setDrawings(await listDrawings());
  const show = async (drawing: Drawing) => {
    const entities = await getEntities(drawing.version_id);
    setOpen({ drawing, entities }); setHidden(new Set()); setSelected(null);
  };
  useEffect(() => { run(refresh); }, []);

  const count = (key: (d: Drawing) => number) => new Set(drawings.map(key)).size;
  const stats = [
    ["Projects", count((d) => d.project_id)], ["Drawings", count((d) => d.drawing_id)],
    ["Versions", drawings.length],
    ["Entities", drawings.reduce((n, d) => n + d.summary.entity_count, 0)],
  ];
  const toggle = (layer: string) => setHidden((old) => {
    const next = new Set(old);
    if (!next.delete(layer)) next.add(layer);
    return next;
  });

  if (!started) return <Landing onOpen={() => setStarted(true)} onDesign={() => { setView("Design"); setStarted(true); }} />;

  return (
    <div className="flex min-h-screen flex-col lg:h-screen">
      <header className="flex flex-wrap items-center gap-x-8 gap-y-2 border-b-4 border-[#e8501f] bg-neutral-950 px-4 py-3 text-white">
        <h1 className="text-xl font-bold">NIRMITA <span className="text-[#ff6a35]">AI</span></h1>
        {stats.map(([label, value]) => <span key={label} className="border-l-2 border-[#ff6a35] pl-2 text-xs text-neutral-400">{label}<b className="display block text-lg leading-tight text-white">{value}</b></span>)}
        <div className="flex gap-px border border-neutral-900 bg-neutral-900">
          {["Design", "Drawing", "Analytics", "Assistant", "Compare", "Impact", "Documents"].map((v) => (
            <button key={v} aria-pressed={view === v} onClick={() => setView(v)}
              className={`px-3 py-1.5 ${view === v ? "bg-[#ff6a35] font-semibold text-black" : "bg-white text-neutral-900"}`}>{v}</button>
          ))}
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <input className="w-36 border border-neutral-400 bg-white px-2 py-1 text-neutral-900" value={project}
            maxLength={100} onChange={(e) => setProject(e.target.value)} aria-label="Project name" />
          <label className="cursor-pointer bg-[#ff6a35] px-3 py-1.5 font-semibold text-black focus-within:outline-2">
            {busy ? "Working…" : "Upload DXF"}
            <input type="file" accept=".dxf" className="sr-only" disabled={busy || !project.trim()}
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) run(async () => {
                  const d = await uploadDrawing(file, project.trim());
                  await refresh(); await show(d);
                });
              }} />
          </label>
        </div>
      </header>
      {message && <p role="alert" className="relative z-50 bg-red-700 px-4 py-2 text-white">{message}</p>}
      <main className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[14rem_1fr_16rem]">
        <nav className="overflow-auto border-r border-neutral-300">
          {drawings.map((d) => (
            <button key={d.version_id} disabled={busy} onClick={() => run(() => show(d))}
              className={`block w-full border-b border-neutral-300 px-3 py-2 text-left ${open?.drawing.version_id === d.version_id ? "border-l-4 border-l-[#e8501f] bg-white font-semibold" : ""}`}>
              {d.file_name}<br /><small>Version {d.version}, project {d.project_id}</small>
            </button>
          ))}
          {!drawings.length && <p className="p-3">No drawings yet. Upload a DXF to start.</p>}
        </nav>
        <section className="min-h-0">
          {view === "Design" ? <Editor onClose={() => setView("Drawing")} onSave={(file) => run(async () => {
              const d = await uploadDrawing(file, project.trim() || "Demo");
              await refresh(); await show(d); setView("Drawing");
            })} />
            : open && view === "Impact" ? <Impact key={open.drawing.version_id} drawing={open.drawing} drawings={drawings} />
            : open && view === "Compare" ? <Compare key={open.drawing.version_id} drawing={open.drawing} drawings={drawings} />
            : open && view === "Documents" ? <Documents key={open.drawing.project_id} projectId={open.drawing.project_id} />
            : open && view === "Assistant" ? <Chat key={open.drawing.version_id} versionId={open.drawing.version_id} />
            : open && view === "Analytics" ? <Analytics key={open.drawing.version_id} drawing={open.drawing} />
            : open ? <Viewer key={open.drawing.version_id} {...open} hidden={hidden}
            selected={selected} onSelect={setSelected} />
            : <p className="p-6">Choose a drawing to view it.</p>}
        </section>
        <aside className="overflow-auto border-l border-neutral-300 p-3">
          {open && <>
            <p>Units: <b>{open.drawing.summary.units ?? "not defined"}</b></p>
            {open.drawing.summary.warnings.map((w) => <p key={w} className="mt-2 text-amber-800">{w}</p>)}
            <h2 className="mt-4 font-semibold">Layers</h2>
            {Object.entries(open.drawing.summary.layers).map(([name, n]) => (
              <label key={name} className="flex gap-2 py-1">
                <input type="checkbox" checked={!hidden.has(name)} onChange={() => toggle(name)} />
                <span className="flex-1 break-all">{name}</span>{n}
              </label>
            ))}
            <h2 className="mt-4 font-semibold">Selection</h2>
            {selected ? (
              <pre className="whitespace-pre-wrap break-all text-xs">
                {JSON.stringify(selected, null, 2)}
              </pre>
            ) : <p>Click a line or label in the drawing.</p>}
          </>}
        </aside>
      </main>
    </div>
  );
}
