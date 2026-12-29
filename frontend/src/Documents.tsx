import { useState } from "react";

interface Found { answer: string | null; sources: { file: string; page: number; text: string }[] }

export default function Documents({ projectId }: { projectId: number }) {
  const [message, setMessage] = useState("");
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<Found | null>(null);

  async function call(url: string, init?: RequestInit) {
    const res = await fetch(url, init);
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(typeof body.detail === "string" ? body.detail : "Request failed.");
    return body;
  }
  const fail = (e: Error) => setMessage(e.message);

  return (
    <div className="h-full overflow-auto bg-white p-4">
      <label>Add a PDF to this project{" "}
        <input type="file" accept=".pdf" onChange={(e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          const form = new FormData();
          form.append("file", file);
          setMessage("Reading…");
          call(`/api/projects/${projectId}/documents`, { method: "POST", body: form })
            .then((d) => setMessage(`Added ${d.file_name}, ${d.pages} pages.`)).catch(fail);
        }} />
      </label>
      <p role="status">{message}</p>
      <form className="my-3 flex gap-2" onSubmit={(e) => {
        e.preventDefault();
        call(`/api/projects/${projectId}/search?q=${encodeURIComponent(query)}`).then(setFound).catch(fail);
      }}>
        <input className="flex-1 border border-neutral-400 px-2 py-1" value={query} minLength={2}
          maxLength={300} required aria-label="Search documents" placeholder="For example: flooring material"
          onChange={(e) => setQuery(e.target.value)} />
        <button className="bg-neutral-900 px-4 text-white">Search documents</button>
      </form>
      {found?.answer && <p className="mb-3 whitespace-pre-wrap">{found.answer}</p>}
      {found && !found.sources.length && <p>No matching passages. Try other words.</p>}
      {found?.sources.map((s, i) => (
        <blockquote key={i} className="mb-3 border border-neutral-300 p-2">
          <b>[{i + 1}] {s.file}, page {s.page}</b>
          <p className="whitespace-pre-wrap">{s.text}</p>
        </blockquote>
      ))}
    </div>
  );
}
