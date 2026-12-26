import apiClient from './client'

export interface CompareRequest {
  document_a: string
  document_b: string
  prompt?: string
}

export interface CompareDiffPoint {
  topic: string
  docAValue: string
  docBValue: string
  analysis: string
}

export interface CompareResponse {
  success: boolean
  message: string
  summary: string
  differences: CompareDiffPoint[]
  timestamp: string
}

/**
 * Compare two documents based on analysis prompt or standard metrics
 */
export async function compareDocuments(data: CompareRequest): Promise<CompareResponse> {
  return apiClient.post<unknown, CompareResponse>('/compare', data)
}
