import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  FolderOpen,
  MessageSquare,
  Eye,
  ArrowRight,
  FileText,
  FolderKanban,
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { useDocumentsList } from '@/api/documents'
import { useCollections } from '@/api/collections'
import { DocumentViewer } from '@/components/viewer/DocumentViewer'

export default function Workspace() {
  const navigate = useNavigate()
  const { data: docsData, isLoading } = useDocumentsList()
  const { data: colsData } = useCollections()
  const [previewFilename, setPreviewFilename] = useState<string | null>(null)

  const docs =
    docsData?.items && docsData.items.length > 0
      ? docsData.items
      : (docsData?.documents || []).map((name) => ({
          filename: name,
          extension: name.split('.').pop()?.toUpperCase() || 'DOC',
          pages: 1,
          chunks: 0,
          file_size: 0,
          indexing_status: 'completed',
          uploaded_at: '',
        }))

  const collections = colsData?.collections || []

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12">
      {previewFilename && (
        <DocumentViewer filename={previewFilename} onClose={() => setPreviewFilename(null)} />
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E5E7EB] dark:border-[#383838] pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#EFF6FF] dark:bg-[#172B45] flex items-center justify-center">
              <FolderOpen className="w-4 h-4 text-[#3B82F6] dark:text-[#60A5FA]" />
            </div>
            <h1 className="text-xl font-bold tracking-tight text-[#171717] dark:text-[#F5F5F5]">
              Current Workspace
            </h1>
          </div>
          <p className="text-xs text-[#64748B] dark:text-[#C0C0C0]">
            Active workspace documents available for grounded Q&A and cross-document analysis.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => navigate('/collections')}
            className="h-9 px-3.5 text-xs border-[#E5E7EB] dark:border-[#383838] bg-white dark:bg-[#1E1E1E] text-[#171717] dark:text-[#F5F5F5] rounded-lg"
          >
            <FolderKanban className="w-3.5 h-3.5 mr-1.5 text-[#3B82F6] dark:text-[#60A5FA]" />
            Manage Workspaces ({collections.length})
          </Button>
          <Button
            onClick={() => navigate('/chat')}
            className="h-9 px-4 text-xs font-medium bg-[#171717] hover:bg-[#262626] dark:bg-white dark:hover:bg-[#E5E5E5] text-white dark:text-[#171717] rounded-lg"
          >
            <MessageSquare className="w-3.5 h-3.5 mr-1.5" />
            Ask Workspace AI
          </Button>
        </div>
      </div>

      {/* Active Workspace Documents */}
      <Card className="border-[#E5E7EB] dark:border-[#383838] bg-white dark:bg-[#1E1E1E] rounded-xl shadow-none">
        <CardHeader className="p-5 pb-3 flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-sm font-semibold text-[#171717] dark:text-[#F5F5F5]">
              Active Workspace Context
            </CardTitle>
            <CardDescription className="text-xs text-[#64748B] dark:text-[#C0C0C0]">
              {docs.length} {docs.length === 1 ? 'document' : 'documents'} ready for retrieval in this workspace
            </CardDescription>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate('/documents')}
            className="text-xs text-[#3B82F6] dark:text-[#60A5FA]"
          >
            Open Library
            <ArrowRight className="w-3.5 h-3.5 ml-1" />
          </Button>
        </CardHeader>
        <CardContent className="p-5 pt-0">
          {isLoading ? (
            <p className="text-xs text-[#64748B] dark:text-[#C0C0C0] py-6 text-center">
              Loading workspace documents...
            </p>
          ) : docs.length === 0 ? (
            <EmptyState
              title="No documents in current workspace"
              description="Upload a document from the Dashboard or Knowledge Library to begin."
              actionLabel="Go to Dashboard"
              onAction={() => navigate('/')}
            />
          ) : (
            <div className="divide-y divide-[#E5E7EB] dark:divide-[#383838] rounded-lg border border-[#E5E7EB] dark:border-[#383838]">
              {docs.map((doc) => (
                <div
                  key={doc.filename}
                  className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#F8FAFC] dark:hover:bg-[#242424] transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-[#EFF6FF] dark:bg-[#172B45] flex items-center justify-center shrink-0">
                      <FileText className="w-4 h-4 text-[#3B82F6] dark:text-[#60A5FA]" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#171717] dark:text-[#F5F5F5] truncate">
                        {doc.filename}
                      </p>
                      <p className="text-[11px] text-[#64748B] dark:text-[#C0C0C0]">
                        {doc.extension} · {doc.pages} {doc.pages === 1 ? 'page' : 'pages'} · {doc.chunks} chunks
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setPreviewFilename(doc.filename)}
                      className="h-7 px-2.5 text-xs text-[#64748B] dark:text-[#C0C0C0] hover:text-[#3B82F6] dark:hover:text-[#60A5FA]"
                    >
                      <Eye className="w-3.5 h-3.5 mr-1" />
                      Preview
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => navigate(`/chat?document=${encodeURIComponent(doc.filename)}`)}
                      className="h-7 px-2.5 text-xs text-[#3B82F6] dark:text-[#60A5FA] hover:bg-[#EFF6FF] dark:hover:bg-[#172B45]"
                    >
                      Ask AI
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
