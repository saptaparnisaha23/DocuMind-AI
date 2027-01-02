/**
 * Shared client-side citation highlight helpers for non-PDF viewers (DOCX, PPTX, TXT, MD).
 */

const STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'are', 'was', 'were',
  'have', 'has', 'had', 'not', 'but', 'you', 'your', 'can', 'will', 'into',
  'about', 'also', 'more', 'than', 'then', 'when', 'which', 'what', 'where',
  'there', 'their', 'they', 'them', 'been', 'being', 'does', 'did', 'some',
])

export function cleanHighlightNeedle(raw?: string): string {
  if (!raw) return ''
  return raw
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^["']|["']$/g, '')
}

export function extractDistinctiveTokens(text: string): string[] {
  const matches = text.toLowerCase().match(/[a-z0-9]{3,}/g) || []
  return Array.from(new Set(matches.filter((t) => !STOPWORDS.has(t))))
}

/**
 * Find [start, end] range inside `text` matching `highlight` robustly even when
 * line breaks, punctuation, or whitespace differ slightly from the indexed chunk.
 */
export function findHighlightRange(text: string, highlight?: string): { start: number; end: number } | null {
  const needle = cleanHighlightNeedle(highlight)
  if (!text || needle.length < 4) return null

  const lowerText = text.toLowerCase()
  const lowerNeedle = needle.toLowerCase()

  // 1. Exact case-insensitive substring
  const exactIdx = lowerText.indexOf(lowerNeedle)
  if (exactIdx !== -1) {
    return { start: exactIdx, end: exactIdx + needle.length }
  }

  // 2. Flexible whitespace regex on the full needle or first 55 chars
  const tryFlexRegex = (candidate: string): { start: number; end: number } | null => {
    const words = candidate.split(/\s+/).filter(Boolean).slice(0, 12)
    if (words.length < 2) return null
    const pattern = words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[\\s\\n\\r\\t]+')
    try {
      const m = new RegExp(pattern, 'i').exec(text)
      if (m && m.index >= 0) {
        return { start: m.index, end: m.index + m[0].length }
      }
    } catch {
      return null
    }
    return null
  }

  const flexFull = tryFlexRegex(needle)
  if (flexFull) return flexFull

  // 3. Distinctive prefix fallback
  if (needle.length > 32) {
    const shortNeedle = needle.slice(0, 42).trim()
    const shortIdx = lowerText.indexOf(shortNeedle.toLowerCase())
    if (shortIdx !== -1) {
      return { start: shortIdx, end: shortIdx + shortNeedle.length }
    }
  }

  // 4. Best-scoring sentence/line by distinctive token overlap
  const tokens = extractDistinctiveTokens(needle)
  if (tokens.length === 0) return null

  const lineRegex = /[^\n]+/g
  let match: RegExpExecArray | null
  let bestScore = 0
  let bestRange: { start: number; end: number } | null = null

  while ((match = lineRegex.exec(text)) !== null) {
    const line = match[0]
    if (line.trim().length < 8) continue
    const lineLower = line.toLowerCase()
    let hits = 0
    let weighted = 0
    for (const tok of tokens) {
      if (lineLower.includes(tok)) {
        hits += 1
        weighted += tok.length >= 6 || /\d/.test(tok) ? 2.5 : 1.0
      }
    }
    const coverage = hits / tokens.length
    if ((hits >= 2 || coverage >= 0.45) && weighted > bestScore) {
      bestScore = weighted
      bestRange = { start: match.index, end: match.index + line.length }
    }
  }

  return bestRange
}

export function scoreTextForHighlight(text: string, highlight?: string): number {
  const needle = cleanHighlightNeedle(highlight)
  if (!text || needle.length < 4) return 0
  const lowerText = text.toLowerCase()
  const probe = needle.length > 40 ? needle.slice(0, 40).toLowerCase() : needle.toLowerCase()
  if (lowerText.includes(probe)) return 100

  const tokens = extractDistinctiveTokens(needle)
  if (tokens.length === 0) return 0
  let score = 0
  for (const tok of tokens) {
    if (lowerText.includes(tok)) {
      score += tok.length >= 6 || /\d/.test(tok) ? 2.5 : 1.0
    }
  }
  return score
}
