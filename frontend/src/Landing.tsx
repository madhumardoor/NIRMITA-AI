export default function Landing({ onOpen, onDesign }: { onOpen: () => void; onDesign: () => void }) {
  const steps = [
    ["Describe", "Type “3BHK with garden” or “office for 20” and get three layouts."],
    ["Design", "Move and resize rooms in 2D, then look around in 3D."],
    ["Revise", "Every save keeps a version, so no change gets lost."],
    ["Price it", "See the area, perimeter and cost difference between versions."],
  ];
  return (
    <div className="min-h-screen">
      <div className="bg-neutral-950 bg-[linear-gradient(#ffffff0d_1px,transparent_1px),linear-gradient(90deg,#ffffff0d_1px,transparent_1px)] bg-[size:32px_32px] text-white">
        <div className="mx-auto max-w-6xl px-6 py-8">
          <p className="display text-lg font-bold">NIRMITA <span className="text-[#ff6a35]">AI</span></p>
          <div className="grid items-center gap-12 py-16 md:grid-cols-2">
            <div>
              <h1 className="display text-5xl font-bold leading-[1.05] md:text-6xl">From an idea to a priced floor plan.</h1>
              <p className="my-6 max-w-md text-lg text-neutral-300">Generate layouts for homes, offices, shops and clinics, then see what each revision changes.</p>
              <div className="flex flex-wrap gap-3">
                <button className="bg-[#ff6a35] px-6 py-3 font-semibold text-black" onClick={onDesign}>Design a floor plan</button>
                <button className="border border-white/50 px-6 py-3" onClick={onOpen}>Open workspace</button>
              </div>
            </div>
            <svg viewBox="0 0 400 280" className="w-full bg-[#f6f6f3] p-4 shadow-[14px_14px_0_#ff6a35]" role="img" aria-label="Sample floor plan">
              <g stroke="#111" strokeWidth="5">
                <path fill="#f3dfc4" d="M20 20H220V150H20Z" /><path fill="#d8e8ee" d="M220 20H380V110H220Z" />
                <path fill="#dbe2f1" d="M220 110H380V260H220Z" /><path fill="#dcebd5" d="M20 150H220V260H20Z" />
              </g>
              <path stroke="#4aa3df" strokeWidth="6" d="M80 20H150M270 20H330M380 160V215M20 60V115" />
              <g fill="none" stroke="#111"><path d="M100 150v-35a35 35 0 0 1 35 35M220 180h-35a35 35 0 0 1 35-35" /></g>
              <g fontSize="13" fontWeight="600" textAnchor="middle" fill="#111">
                <text x="120" y="80">LIVING</text><text x="300" y="68">KITCHEN</text><text x="300" y="190">BEDROOM</text><text x="115" y="210">GARDEN</text>
              </g>
            </svg>
          </div>
        </div>
      </div>
      <div className="mx-auto grid max-w-6xl gap-4 px-6 py-12 md:grid-cols-4">
        {steps.map(([title, body], i) => (
          <div key={title} className="border border-neutral-900 bg-white p-4 shadow-[6px_6px_0_#111]">
            <p className="display text-3xl font-bold text-[#e8501f]">{i + 1}</p>
            <h2 className="display text-xl font-bold">{title}</h2><p>{body}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
