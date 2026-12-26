import React, { createContext, useContext, useState, useEffect } from 'react'

interface DocumentContextType {
  selectedDocNames: string[]
  setSelectedDocNames: React.Dispatch<React.SetStateAction<string[]>>
  toggleDocSelect: (name: string) => void
  selectAllDocs: (allNames: string[]) => void
  clearAllDocs: () => void
  isDocSelected: (name: string) => boolean
}

const DocumentContext = createContext<DocumentContextType | undefined>(undefined)

const STORAGE_KEY = 'documind_selected_docs'

export function DocumentProvider({ children }: { children: React.ReactNode }) {
  const [selectedDocNames, setSelectedDocNames] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY)
      return saved ? JSON.parse(saved) : []
    } catch {
      return []
    }
  })

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(selectedDocNames))
    } catch {}
  }, [selectedDocNames])

  const toggleDocSelect = (name: string) => {
    setSelectedDocNames((prev) =>
      prev.includes(name) ? prev.filter((n) => n !== name) : [...prev, name]
    )
  }

  const selectAllDocs = (allNames: string[]) => {
    setSelectedDocNames(allNames)
  }

  const clearAllDocs = () => {
    setSelectedDocNames([])
  }

  const isDocSelected = (name: string) => {
    return selectedDocNames.includes(name)
  }

  return (
    <DocumentContext.Provider
      value={{
        selectedDocNames,
        setSelectedDocNames,
        toggleDocSelect,
        selectAllDocs,
        clearAllDocs,
        isDocSelected,
      }}
    >
      {children}
    </DocumentContext.Provider>
  )
}

export function useDocumentContext() {
  const context = useContext(DocumentContext)
  if (!context) {
    throw new Error('useDocumentContext must be used within a DocumentProvider')
  }
  return context
}
