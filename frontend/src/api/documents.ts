import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import apiClient from './client'

export interface DocumentStats {
  files: number
  pages: number
  chunks: number
  storage_bytes: number
  storage_mb: number
}

export interface DocumentMetadataItem {
  filename: string
  extension: string
  pages: number
  chunks: number
  file_size: number
  indexing_status: string
  uploaded_at: string
}

export interface ListDocumentsResponse {
  success: boolean
  count: number
  documents: string[]
  items?: DocumentMetadataItem[]
  stats?: DocumentStats
}

export interface UploadDocumentsResponse {
  success: boolean
  message: string
  documents: Array<{
    document: string
    chunks: number
  }>
}

export interface DeleteDocumentResponse {
  success: boolean
  message: string
}

/**
 * List all uploaded documents from FastAPI backend
 */
export async function listDocuments(): Promise<ListDocumentsResponse> {
  return apiClient.get<unknown, ListDocumentsResponse>('/documents')
}

/**
 * Upload one or more PDF files with optional progress callback
 */
export async function uploadDocuments(
  files: File[],
  onProgress?: (progressPercent: number) => void
): Promise<UploadDocumentsResponse> {
  const formData = new FormData()
  files.forEach((file) => formData.append('files', file))

  return apiClient.post<unknown, UploadDocumentsResponse>('/upload', formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
    onUploadProgress: (progressEvent) => {
      if (progressEvent.total && onProgress) {
        const percentCompleted = Math.round((progressEvent.loaded * 100) / progressEvent.total)
        onProgress(percentCompleted)
      }
    },
  })
}

/**
 * Delete a document by filename
 */
export async function deleteDocument(filename: string): Promise<DeleteDocumentResponse> {
  return apiClient.delete<unknown, DeleteDocumentResponse>(`/documents/${encodeURIComponent(filename)}`)
}

// React Query Hooks

export function useDocumentsList() {
  return useQuery<ListDocumentsResponse, Error>({
    queryKey: ['documents'],
    queryFn: listDocuments,
    staleTime: 1000 * 10, // 10 seconds
  })
}

export function useUploadDocuments() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ files, onProgress }: { files: File[]; onProgress?: (percent: number) => void }) =>
      uploadDocuments(files, onProgress),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['documents'] })
    },
  })
}

export function useDeleteDocument() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (filename: string) => deleteDocument(filename),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['documents'] })
      queryClient.invalidateQueries({ queryKey: ['documents-list'] })
    },
  })
}

export function useDeleteAllDocuments() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => apiClient.delete<unknown, { success: boolean; message: string }>('/documents'),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['documents'] })
      queryClient.invalidateQueries({ queryKey: ['documents-list'] })
    },
  })
}

/**
 * Returns raw document file URL for stream preview in interactive viewer
 */
export function getDocumentFileUrl(filename: string): string {
  const baseURL = apiClient.defaults.baseURL || 'http://127.0.0.1:8000'
  return `${baseURL.replace(/\/$/, '')}/documents/${encodeURIComponent(filename)}/file`
}

