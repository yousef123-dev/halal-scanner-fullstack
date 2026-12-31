import { useEffect } from "react"

export default function Home() {
  useEffect(() => {
    window.location.replace("/scanner/simple.html")
  }, [])

  return (
    <main className="min-h-screen flex items-center justify-center p-6">
      <div className="text-center">
        <p className="text-slate-600 mb-3">Opening Halal Scanner…</p>
        <a href="/scanner/simple.html" className="btn primary">
          Tap here if it doesn&apos;t open
        </a>
      </div>
    </main>
  )
}
