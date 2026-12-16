/** Terjemahkan error Supabase Auth ke Bahasa Indonesia */
const MESSAGES: Record<string, string> = {
  email_not_confirmed: 'Email belum dikonfirmasi. Buka email konfirmasi dari Supabase (cek folder Spam), atau kirim ulang di bawah.',
  invalid_credentials: 'Email atau password salah. Jika lupa password, klik "Lupa password?".',
  user_already_exists: 'Email ini sudah terdaftar. Silakan masuk, atau gunakan "Lupa password?".',
  email_exists: 'Email ini sudah terdaftar. Silakan masuk, atau gunakan "Lupa password?".',
  over_email_send_rate_limit: 'Terlalu sering meminta email. Tunggu sebentar (±1 menit) lalu coba lagi.',
  over_request_rate_limit: 'Terlalu banyak percobaan. Tunggu beberapa menit lalu coba lagi.',
  weak_password: 'Password terlalu lemah. Gunakan minimal 6 karakter.',
  otp_disabled: 'Akun dengan email ini belum terdaftar. Silakan daftar terlebih dahulu.',
  signup_disabled: 'Pendaftaran akun baru sedang dinonaktifkan oleh admin.',
  same_password: 'Password baru harus berbeda dari password lama.',
  validation_failed: 'Format email tidak valid.',
}

export function authErrorCode(err: unknown): string | undefined {
  if (err && typeof err === 'object' && 'code' in err) return String((err as { code: unknown }).code)
  return undefined
}

export function authErrorMessage(err: unknown): string {
  const code = authErrorCode(err)
  if (code && MESSAGES[code]) return MESSAGES[code]
  const msg = err instanceof Error ? err.message : String((err as { message?: unknown })?.message ?? 'Terjadi kesalahan')
  if (/email not confirmed/i.test(msg)) return MESSAGES.email_not_confirmed
  if (/invalid login credentials/i.test(msg)) return MESSAGES.invalid_credentials
  if (/already (been )?registered/i.test(msg)) return MESSAGES.user_already_exists
  if (/only request this after/i.test(msg)) return MESSAGES.over_email_send_rate_limit
  if (/signups not allowed for otp/i.test(msg)) return MESSAGES.otp_disabled
  return msg
}
