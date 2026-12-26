import apiClient from './client'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

export interface CollectionItem {
  id: string
  name: string
  description: string
  tags: string[]
  created_at: string
  updated_at: string
  document_filenames: string[]
  doc_count: number
  total_pages: number
  total_chunks: number
  total_size_bytes: number
  indexed_count: number
  processing_count: number
  failed_count: number
  last_chat_at?: string | null
}

export interface CollectionDocumentItem {
  filename: string
  extension: string
  file_size: number
  pages: number
  chunks: number
  uploaded_at: string
  added_at: string
  status: 'Indexed' | 'Processing' | 'Failed'
}

export interface CollectionSessionItem {
  session_id: string
  title: string
  messages: number
  created_at: string
  last_activity: string
}

export interface CollectionsListResponse {
  success: boolean
  collections: CollectionItem[]
  summary: {
    total_collections: number
    total_documents: number
    total_pages: number
    latest_updated_at?: string | null
  }
}

export interface CollectionDetailResponse {
  success: boolean
  collection: CollectionItem
  documents: CollectionDocumentItem[]
  sessions: CollectionSessionItem[]
}

export async function getCollections(): Promise<CollectionsListResponse> {
  return apiClient.get<unknown, CollectionsListResponse>('/collections')
}

export async function getCollectionDetail(collectionId: string): Promise<CollectionDetailResponse> {
  return apiClient.get<unknown, CollectionDetailResponse>(`/collections/${encodeURIComponent(collectionId)}`)
}

export async function createCollection(payload: {
  name: string
  description?: string
  tags?: string[]
  document_filenames?: string[]
}): Promise<{ success: boolean; message: string; collection: CollectionItem }> {
  return apiClient.post('/collections', payload)
}

export async function updateCollection(
  collectionId: string,
  payload: { name?: string; description?: string; tags?: string[] }
): Promise<{ success: boolean; message: string }> {
  return apiClient.patch(`/collections/${encodeURIComponent(collectionId)}`, payload)
}

export async function duplicateCollection(
  collectionId: string
): Promise<{ success: boolean; message: string; collection_id: string }> {
  return apiClient.post(`/collections/${encodeURIComponent(collectionId)}/duplicate`)
}

export async function deleteCollection(collectionId: string): Promise<{ success: boolean; message: string }> {
  return apiClient.delete(`/collections/${encodeURIComponent(collectionId)}`)
}

export async function addDocumentsToCollection(
  collectionId: string,
  filenames: string[]
): Promise<{ success: boolean; added: number; message: string }> {
  return apiClient.post(`/collections/${encodeURIComponent(collectionId)}/documents`, { filenames })
}

export async function removeDocumentFromCollection(
  collectionId: string,
  filename: string
): Promise<{ success: boolean; message: string }> {
  return apiClient.delete(
    `/collections/${encodeURIComponent(collectionId)}/documents/${encodeURIComponent(filename)}`
  )
}

export async function uploadToCollection(
  collectionId: string,
  files: File[]
): Promise<{ success: boolean; files_processed: number; message: string }> {
  const formData = new FormData()
  files.forEach((f) => formData.append('files', f))
  return apiClient.post(`/collections/${encodeURIComponent(collectionId)}/upload`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  })
}

export async function renameCollectionSession(
  collectionId: string,
  sessionId: string,
  title: string
): Promise<{ success: boolean; message: string }> {
  return apiClient.patch(
    `/collections/${encodeURIComponent(collectionId)}/sessions/${encodeURIComponent(sessionId)}`,
    { title }
  )
}

export async function deleteCollectionSession(
  collectionId: string,
  sessionId: string
): Promise<{ success: boolean; message: string }> {
  return apiClient.delete(
    `/collections/${encodeURIComponent(collectionId)}/sessions/${encodeURIComponent(sessionId)}`
  )
}

export function useCollections() {
  return useQuery<CollectionsListResponse, Error>({
    queryKey: ['collections'],
    queryFn: getCollections,
    staleTime: 1000 * 10,
  })
}

export function useCollectionDetail(collectionId?: string) {
  return useQuery<CollectionDetailResponse, Error>({
    queryKey: ['collection-detail', collectionId],
    queryFn: () => getCollectionDetail(collectionId!),
    enabled: Boolean(collectionId),
    staleTime: 1000 * 5,
  })
}

export function useCreateCollection() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: createCollection,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['collections'] })
    },
  })
}

export function useUpdateCollection() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: { name?: string; description?: string; tags?: string[] } }) =>
      updateCollection(id, payload),
    onSuccess: (_d, vars) => {
      qc.invalidateQueries({ queryKey: ['collections'] })
      qc.invalidateQueries({ queryKey: ['collection-detail', vars.id] })
    },
  })
}

export function useDuplicateCollection() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: duplicateCollection,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['collections'] })
    },
  })
}

export function useDeleteCollection() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: deleteCollection,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['collections'] })
    },
  })
}

export function useAddDocumentsToCollection() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, filenames }: { id: string; filenames: string[] }) => addDocumentsToCollection(id, filenames),
    onSuccess: (_d, vars) => {
      qc.invalidateQueries({ queryKey: ['collections'] })
      qc.invalidateQueries({ queryKey: ['collection-detail', vars.id] })
    },
  })
}

export function useRemoveDocumentFromCollection() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, filename }: { id: string; filename: string }) => removeDocumentFromCollection(id, filename),
    onSuccess: (_d, vars) => {
      qc.invalidateQueries({ queryKey: ['collections'] })
      qc.invalidateQueries({ queryKey: ['collection-detail', vars.id] })
    },
  })
}

export function useUploadToCollection() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, files }: { id: string; files: File[] }) => uploadToCollection(id, files),
    onSuccess: (_d, vars) => {
      qc.invalidateQueries({ queryKey: ['collections'] })
      qc.invalidateQueries({ queryKey: ['collection-detail', vars.id] })
      qc.invalidateQueries({ queryKey: ['documents'] })
      qc.invalidateQueries({ queryKey: ['documents-list'] })
    },
  })
}

export function useRenameCollectionSession() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ collectionId, sessionId, title }: { collectionId: string; sessionId: string; title: string }) =>
      renameCollectionSession(collectionId, sessionId, title),
    onSuccess: (_d, vars) => {
      qc.invalidateQueries({ queryKey: ['collection-detail', vars.collectionId] })
      qc.invalidateQueries({ queryKey: ['chat-sessions'] })
    },
  })
}

export function useDeleteCollectionSession() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ collectionId, sessionId }: { collectionId: string; sessionId: string }) =>
      deleteCollectionSession(collectionId, sessionId),
    onSuccess: (_d, vars) => {
      qc.invalidateQueries({ queryKey: ['collection-detail', vars.collectionId] })
      qc.invalidateQueries({ queryKey: ['chat-sessions'] })
    },
  })
}
