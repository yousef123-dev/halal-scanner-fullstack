import "./css/global.css"

export default function Home() {
  return (
    <main className="min-h-screen bg-silver text-silver-dark p-8">
      <h1 className="text-3xl font-bold mb-6">Halal Scanner &amp; Halal Videos</h1>

      <p className="text-lg mb-8">
        Welcome to the Halal Scanner family app. This is the new silver‑themed front‑end.
      </p>

      <div className="card rounded-xl p-8 max-w-md mx-auto">
        <h2 className="text-2xl font-semibold mb-4">Quick Start</h2>
        <p className="text-muted-foreground mb-6">
          The original scanner (camera, barcode, video check) is running at:
        </p>
        <a
          href="http://localhost:5173/"
          target="_blank"
          rel="noopener noreferrer"
          className="btn primary w-full">
          ▶️ Open Original Scanner (localhost:5173)
        </a>

        <p className="mt-6 text-sm text-muted-foreground">
          The new app here provides a modern UI, accounts &amp; chat (coming soon). For now,
          use the original link above to scan food barcodes, check videos, and scan images.
        </p>
      </div>
    </main>
  )
}
