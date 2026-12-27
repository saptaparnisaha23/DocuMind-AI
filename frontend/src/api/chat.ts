import apiClient from './client'

export interface QuestionRequest {
  session_id: string
  question: string
  document?: string | null
  documents?: string[] | null
  request_id?: string
  analysis_mode?: string | null
  collection_id?: string | null
}

export interface SourceChunk {
  source?: string
  page?: number | string
  chunk?: number | string
  text?: string
}

export interface QuestionResponse {
  success: boolean
  message: string
  data: {
    answer: string
    sources: SourceChunk[]
    confidence?: number
  }
  response_time: string
  timestamp: string
}

export interface ChatSessionItem {
  session_id: string
  title: string
  messages: number
  created_at: string
}

export interface ChatSessionListResponse {
  success: boolean
  count: number
  chats: ChatSessionItem[]
}

export interface ChatMessage {
  role: 'user' | 'assistant'
  content: string
  timestamp?: string
  sources?: SourceChunk[]
}

export interface ChatHistoryResponse {
  success: boolean
  messages: ChatMessage[]
  documents?: string[]
}

export interface DeleteChatResponse {
  success: boolean
  message: string
}

/**
 * Ask a question to the RAG chatbot
 */
export async function askQuestion(data: QuestionRequest): Promise<QuestionResponse> {
  return apiClient.post<unknown, QuestionResponse>('/ask', data)
}

export interface StreamCallbacks {
  onStatus?: (message: string) => void
  onToken: (delta: string) => void
  onDone: (payload: {
    answer: string
    sources: SourceChunk[]
    confidence?: number
    response_time?: string
  }) => void
  onError?: (message: string) => void
}

/**
 * Stream an answer progressively via Server-Sent Events (/ask/stream)
 */
export async function askQuestionStream(
  data: QuestionRequest,
  callbacks: StreamCallbacks,
  signal?: AbortSignal
): Promise<void> {
  const baseURL = (apiClient.defaults.baseURL || 'http://127.0.0.1:8000').replace(/\/$/, '')
  const token = localStorage.getItem('documind_auth_token')
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'text/event-stream',
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`
  }

  const response = await fetch(`${baseURL}/ask/stream`, {
    method: 'POST',
    headers,
    body: JSON.stringify(data),
    signal,
  })

  if (!response.ok || !response.body) {
    throw new Error(`Streaming request failed (HTTP ${response.status})`)
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder('utf-8')
  let buffer = ''
  let receivedDone = false
  let receivedError = false

  const processEventBlock = (rawEvent: string) => {
    const dataLines = rawEvent
      .split(/\r?\n/)
      .filter((l) => l.startsWith('data:'))
      .map((l) => l.slice(5).trim())
    if (dataLines.length === 0) return

    const jsonStr = dataLines.join('\n')
    if (!jsonStr) return

    const evt = JSON.parse(jsonStr)
    if (data.request_id && evt.request_id && evt.request_id !== data.request_id) {
      return
    }

    if (evt.type === 'status') {
      callbacks.onStatus?.(evt.message || 'Thinking...')
    } else if (evt.type === 'token' && evt.text) {
      callbacks.onToken(evt.text)
    } else if (evt.type === 'done') {
      receivedDone = true
      callbacks.onDone({
        answer: evt.answer || '',
        sources: evt.sources || [],
        confidence: evt.confidence,
        response_time: evt.response_time,
      })
    } else if (evt.type === 'error') {
      receivedError = true
      callbacks.onError?.(evt.message || 'Streaming error occurred.')
    }
  }

  while (true) {
    const { value, done } = await reader.read()
    if (done) break

    buffer += decoder.decode(value, { stream: true })
    const events = buffer.split(/\r?\n\r?\n/)
    buffer = events.pop() ?? ''

    for (const rawEvent of events) {
      try {
        processEventBlock(rawEvent)
      } catch {
        // Ignore malformed partial SSE frames
      }
    }
  }

  // Flush remaining UTF-8 bytes and any trailing SSE frame when the stream closes
  buffer += decoder.decode()
  if (buffer.trim()) {
    for (const rawEvent of buffer.split(/\r?\n\r?\n/)) {
      try {
        processEventBlock(rawEvent)
      } catch {
        // Ignore trailing incomplete frame
      }
    }
  }

  if (!receivedDone && !receivedError && !signal?.aborted) {
    callbacks.onError?.('Response stream ended unexpectedly before completion. Please retry.')
  }
}

/**
 * Get all existing chat session IDs and metadata
 */
export async function getChatSessions(): Promise<ChatSessionListResponse> {
  return apiClient.get<unknown, ChatSessionListResponse>('/chats')
}

/**
 * Load conversation history for a specific session ID
 */
export async function loadChatHistory(sessionId: string): Promise<ChatHistoryResponse> {
  return apiClient.get<unknown, ChatHistoryResponse>(`/chat/${encodeURIComponent(sessionId)}`)
}

/**
 * Delete a specific chat session
 */
export async function deleteChatSession(sessionId: string): Promise<DeleteChatResponse> {
  return apiClient.delete<unknown, DeleteChatResponse>(`/chat/${encodeURIComponent(sessionId)}`)
}

// React Query Hooks
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'

export function useChatSessions() {
  return useQuery<ChatSessionListResponse, Error>({
    queryKey: ['chat-sessions'],
    queryFn: getChatSessions,
    staleTime: 1000 * 5,
  })
}

export function useDeleteChatSession() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (sessionId: string) => deleteChatSession(sessionId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['chat-sessions'] })
    },
  })
}

export async function deleteAllChatSessions(): Promise<DeleteChatResponse> {
  return apiClient.delete<unknown, DeleteChatResponse>('/chats')
}

export function useDeleteAllChatSessions() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => deleteAllChatSessions(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['chat-sessions'] })
    },
  })
}
