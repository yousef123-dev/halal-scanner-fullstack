export default function Home() {
  return (
    <main className="min-h-screen p-6 sm:p-10 flex items-start justify-center">
      <div className="w-full max-w-2xl">
        <header className="text-center mb-8">
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-800">
            Halal Scanner <span className="text-slate-400">&amp;</span> Halal Videos
          </h1>
          <p className="mt-2 text-slate-600">
            Scan food, check ingredients, and screen videos &amp; images — privately, on your device.
          </p>
        </header>

        <div className="card rounded-2xl p-8">
          <h2 className="text-2xl font-bold text-slate-800 mb-3">Quick Start</h2>
          <p className="text-slate-600 mb-6">
            The original scanner (camera, barcode, video and image check) is running at:
          </p>

          <a
            href="http://localhost:5173/"
            target="_blank"
            rel="noopener noreferrer"
            className="btn primary w-full"
          >
            ▶️ Open Original Scanner (localhost:5173)
          </a>

          <p className="mt-6 text-sm text-slate-500">
            The full scanner is being integrated into this silver front-end. Once finished, the
            live site will scan food barcodes, videos and images directly — on any phone or
            computer.
          </p>
        </div>

        <p className="text-center text-xs text-slate-500 mt-6">
          Everything stays on your device · nothing is uploaded
        </p>
      </div>
    </main>
  )
}
