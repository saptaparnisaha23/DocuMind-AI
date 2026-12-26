import { useQuery } from '@tanstack/react-query'
import apiClient from './client'

export interface HealthResponse {
  success: boolean
  status: 'healthy' | string
  timestamp: string
  message?: string
  version?: string
}

/**
 * Fetch backend health status from /health
 */
export async function getHealthStatus(): Promise<HealthResponse> {
  return apiClient.get<unknown, HealthResponse>('/health')
}

/**
 * React Query hook to monitor backend health status with polling
 */
export function useHealthStatus(refetchInterval = 30000) {
  return useQuery<HealthResponse, Error>({
    queryKey: ['health-status'],
    queryFn: getHealthStatus,
    refetchInterval,
    staleTime: 10000,
    retry: 2,
  })
}
