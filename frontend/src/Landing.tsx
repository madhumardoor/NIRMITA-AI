export default function Landing({ onOpen, onDesign }: { onOpen: () => void; onDesign: () => void }) {
  const features = [
    ["Revision impact", "Turns moved walls into area, perimeter and cost changes."],
    ["Evidence, not guesses", "Python calculates every number from the drawing’s own geometry."],
    ["Runs on your laptop", "Core analysis needs no AI service, and works without an API key."],
  ];
  return (
    <div className="min-h-screen bg-[#f6f6f3] bg-[linear-gradient(#0000000a_1px,transparent_1px),linear-gradient(90deg,#0000000a_1px,transparent_1px)] bg-[size:32px_32px]">
      <div className="mx-auto max-w-6xl px-6 py-10">
        <p className="font-semibold tracking-wide">NIRMITA AI</p>
        <div className="grid items-center gap-10 py-16 md:grid-cols-2">
          <div>
            <h1 className="text-5xl font-semibold leading-tight">See what a drawing revision really changes.</h1>
            <p className="my-6 text-lg">Upload two DXF versions. Find the edits, measure the rooms and price the difference.</p>
            <button className="bg-neutral-900 px-6 py-3 text-white" onClick={onOpen}>Open workspace</button>
            <button className="ml-3 bg-[#e8501f] px-6 py-3 font-semibold" onClick={onDesign}>Design a floor plan</button>
          </div>
          <svg viewBox="0 0 400 260" className="w-full" fill="none" stroke="#111" strokeWidth="2" role="img" aria-label="Floor plan with a revision cloud">
            <path d="M20 30H360V230H20Z M230 30V230 M20 140H120 M160 140H230" />
            <path stroke="#e8501f" strokeWidth="3" d="M250 60q20-25 40 0q25-20 40 5q35 5 20 35q25 25-5 45q5 35-30 30q-20 25-40 0q-35 15-35-20q-30-15-5-40q-20-30 15-55" />
            <text x="265" y="130" fill="#e8501f" stroke="none" fontSize="14">REV B</text>
          </svg>
        </div>
        <div className="grid border-t-2 border-neutral-900 md:grid-cols-3">
          {features.map(([title, text]) => (
            <div key={title} className="py-5 pr-6"><h2 className="text-lg font-semibold">{title}</h2><p>{text}</p></div>
          ))}
        </div>
      </div>
    </div>
  );
}
