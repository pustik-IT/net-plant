export default function SetupPage() {
  return (
    <div className="flex min-h-full items-center justify-center p-6">
      <div className="max-w-lg rounded-xl border bg-card p-6 shadow-sm">
        <h1 className="text-lg font-semibold">Konfigurasi Supabase belum diisi</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Salin <code>.env.example</code> menjadi <code>.env</code>, isi <code>VITE_SUPABASE_URL</code> dan{' '}
          <code>VITE_SUPABASE_ANON_KEY</code>, lalu jalankan ulang <code>npm run dev</code>. Untuk deploy, isi kedua nilai
          tersebut sebagai environment variable / GitHub Secret.
        </p>
      </div>
    </div>
  )
}
