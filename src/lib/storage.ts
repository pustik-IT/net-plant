import { supabase } from './supabase'

export type Bucket = 'floorplans' | 'device-photos'

/** Upload file ke "<orgId>/<folder>/<uuid>.<ext>" sesuai policy storage */
export async function uploadFile(bucket: Bucket, orgId: string, folder: string, file: File): Promise<string> {
  const ext = file.name.split('.').pop()?.toLowerCase() || 'bin'
  const path = `${orgId}/${folder}/${crypto.randomUUID()}.${ext}`
  const { error } = await supabase.storage.from(bucket).upload(path, file, { upsert: false, contentType: file.type })
  if (error) throw error
  return path
}

export async function removeFile(bucket: Bucket, path: string | null | undefined) {
  if (!path) return
  await supabase.storage.from(bucket).remove([path])
}

export async function signedUrl(bucket: Bucket, path: string | null | undefined, expiresIn = 3600): Promise<string | null> {
  if (!path) return null
  const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, expiresIn)
  if (error) throw error
  return data.signedUrl
}
