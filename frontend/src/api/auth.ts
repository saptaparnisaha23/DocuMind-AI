import apiClient from './client'

export interface AuthUser {
  id: number
  name: string
  email: string
  provider: string
}

export interface AuthResponse {
  success: boolean
  message?: string
  access_token: string
  token_type: string
  user: AuthUser
}

export interface MeResponse {
  success: boolean
  user: AuthUser
}

export async function registerUser(data: {
  name: string
  email: string
  password: string
}): Promise<AuthResponse> {
  return apiClient.post<unknown, AuthResponse>('/auth/register', data)
}

export async function loginUser(data: {
  email: string
  password: string
}): Promise<AuthResponse> {
  return apiClient.post<unknown, AuthResponse>('/auth/login', data)
}

export async function oauthLogin(data: {
  provider: 'google' | 'github'
  email: string
  name?: string
}): Promise<AuthResponse> {
  return apiClient.post<unknown, AuthResponse>('/auth/oauth', data)
}

export async function googleTokenLogin(data: {
  access_token?: string
  id_token?: string
}): Promise<AuthResponse> {
  return apiClient.post<unknown, AuthResponse>('/auth/google-token', data)
}

export async function fetchCurrentUser(): Promise<MeResponse> {
  return apiClient.get<unknown, MeResponse>('/auth/me')
}

export async function fetchProviderAccounts(provider: 'google' | 'github'): Promise<{
  success: boolean
  accounts: AuthUser[]
}> {
  return apiClient.get<unknown, { success: boolean; accounts: AuthUser[] }>(
    `/auth/accounts?provider=${encodeURIComponent(provider)}`
  )
}

export async function requestPasswordResetOtp(email: string): Promise<{
  success: boolean
  email_sent: boolean
  dev_otp?: string
  message: string
}> {
  return apiClient.post<
    unknown,
    { success: boolean; email_sent: boolean; dev_otp?: string; message: string }
  >('/auth/forgot-password', { email })
}

export async function verifyResetOtp(data: {
  email: string
  otp: string
}): Promise<{ success: boolean; message: string }> {
  return apiClient.post<unknown, { success: boolean; message: string }>('/auth/verify-otp', data)
}

export async function resetPasswordWithOtp(data: {
  email: string
  otp: string
  new_password: string
}): Promise<{ success: boolean; message: string }> {
  return apiClient.post<unknown, { success: boolean; message: string }>('/auth/reset-password', data)
}
