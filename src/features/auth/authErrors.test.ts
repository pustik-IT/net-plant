import { describe, expect, it } from 'vitest'
import { authErrorMessage } from './authErrors'

describe('pesan error auth', () => {
  it('menerjemahkan berdasar kode', () => {
    expect(authErrorMessage({ code: 'email_not_confirmed', message: 'Email not confirmed' })).toMatch(/belum dikonfirmasi/)
    expect(authErrorMessage({ code: 'invalid_credentials', message: 'x' })).toMatch(/password salah/)
  })
  it('menerjemahkan berdasar pesan bila kode tidak ada', () => {
    expect(authErrorMessage(new Error('Email not confirmed'))).toMatch(/belum dikonfirmasi/)
    expect(authErrorMessage(new Error('For security purposes, you can only request this after 24 seconds.'))).toMatch(/Tunggu/)
  })
  it('meneruskan pesan lain apa adanya', () => expect(authErrorMessage(new Error('lain'))).toBe('lain'))
})
