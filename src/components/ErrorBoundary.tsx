import { Component, type ErrorInfo, type ReactNode } from 'react'
import { AlertTriangle, RefreshCw } from 'lucide-react'

const RELOAD_KEY = 'netplant.chunk-reload'

/** Error karena file halaman (chunk) versi lama sudah tidak ada setelah deploy baru. */
export function isChunkLoadError(err: unknown) {
  const msg = err instanceof Error ? `${err.name} ${err.message}` : String(err)
  return /dynamically imported module|Importing a module script failed|error loading dynamically imported module|Failed to fetch dynamically|ChunkLoadError|Unable to preload CSS|is not a valid JavaScript MIME type/i.test(msg)
}

/**
 * Muat ulang halaman sekali untuk mengambil versi terbaru.
 * Dijaga lewat sessionStorage agar tidak terjadi loop bila memang ada masalah lain.
 * Mengembalikan false bila sudah pernah dicoba dalam 30 detik terakhir.
 */
export function reloadForNewVersion(): boolean {
  try {
    const last = Number(sessionStorage.getItem(RELOAD_KEY) ?? 0)
    if (Date.now() - last < 30_000) return false
    sessionStorage.setItem(RELOAD_KEY, String(Date.now()))
  } catch {
    /* sessionStorage tidak tersedia: tetap coba sekali */
  }
  window.location.reload()
  return true
}

interface Props {
  children: ReactNode
  /** Tampilan ringkas di dalam layout (sidebar tetap terlihat). */
  inline?: boolean
}
interface State {
  error: Error | null
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[NetPlant] Halaman gagal dimuat:', error, info.componentStack)
    if (isChunkLoadError(error)) reloadForNewVersion()
  }

  render() {
    const { error } = this.state
    if (!error) return this.props.children
    const chunk = isChunkLoadError(error)
    return (
      <div className={this.props.inline ? 'p-6' : 'flex min-h-screen items-center justify-center bg-background p-6'}>
        <div className="mx-auto max-w-lg rounded-xl border bg-card p-6 text-center shadow-sm">
          <AlertTriangle className="mx-auto size-8 text-amber-500" />
          <h2 className="mt-3 text-lg font-semibold">{chunk ? 'Versi aplikasi baru tersedia' : 'Halaman ini mengalami kesalahan'}</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {chunk
              ? 'NetPlant baru saja diperbarui. Muat ulang halaman untuk memakai versi terbaru.'
              : 'Coba muat ulang. Jika masih terjadi, kirimkan pesan di bawah ini ke admin.'}
          </p>
          {!chunk && <pre className="mt-3 max-h-32 overflow-auto rounded bg-muted p-2 text-left text-xs">{error.message}</pre>}
          <button
            onClick={() => {
              try { sessionStorage.removeItem(RELOAD_KEY) } catch { /* abaikan */ }
              window.location.reload()
            }}
            className="mt-4 inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            <RefreshCw className="size-4" /> Muat ulang
          </button>
        </div>
      </div>
    )
  }
}
