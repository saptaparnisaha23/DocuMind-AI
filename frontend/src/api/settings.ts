import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import apiClient from './client'

export interface RagConfigData {
  chunk_size: number
  chunk_overlap: number
  default_top_k: number
  min_dense_candidates: number
  max_total_chunks: number
  max_context_chars: number
  rrf_k: number
  use_cross_encoder: boolean
  retrieval_method: string
}

export interface RagConfigResponse {
  success: boolean
  config: RagConfigData
  message?: string
}

export async function getRagConfig(): Promise<RagConfigResponse> {
  return apiClient.get<unknown, RagConfigResponse>('/rag-config')
}

export async function updateRagConfig(
  payload: Partial<
    Pick<
      RagConfigData,
      'chunk_size' | 'chunk_overlap' | 'default_top_k' | 'max_total_chunks' | 'max_context_chars' | 'use_cross_encoder'
    >
  >
): Promise<RagConfigResponse> {
  return apiClient.patch<unknown, RagConfigResponse>('/rag-config', payload)
}

export function useRagConfig() {
  return useQuery<RagConfigResponse, Error>({
    queryKey: ['rag-config'],
    queryFn: getRagConfig,
    staleTime: 1000 * 30,
  })
}

export function useUpdateRagConfig() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: updateRagConfig,
    onSuccess: (data) => {
      queryClient.setQueryData(['rag-config'], data)
    },
  })
}
