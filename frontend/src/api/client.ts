import axios from 'axios'
import type { AxiosError, AxiosResponse } from 'axios'

export interface ApiError {
  message: string
  status?: number
  details?: unknown
}

const baseURL = import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000'

export const apiClient = axios.create({
  baseURL,
  timeout: 120000,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
})

apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem('documind_auth_token')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

// Response Interceptor: extract response data directly
apiClient.interceptors.response.use(
  (response: AxiosResponse) => response.data,
  (error: AxiosError<{ detail?: string; message?: string }>) => {
    let message = 'An unexpected network error occurred'

    if (error.response?.data?.detail) {
      message = typeof error.response.data.detail === 'string'
        ? error.response.data.detail
        : JSON.stringify(error.response.data.detail)
    } else if (error.response?.data?.message) {
      message = error.response.data.message
    } else if (error.message) {
      message = error.message
    }

    const formattedError: ApiError = {
      message,
      status: error.response?.status,
      details: error.response?.data,
    }

    return Promise.reject(formattedError)
  }
)

export default apiClient
