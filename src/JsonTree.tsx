import { useState, useMemo, useEffect, useRef, useCallback } from 'react'
import { useVirtualizer } from '@tanstack/react-virtual'

function getType(value: unknown): string {
  if (value === null) return 'null'
  if (Array.isArray(value)) return 'array'
  return typeof value
}

function Literal({ value }: { value: unknown }) {
  const type = getType(value)
  switch (type) {
    case 'string':
      return <span className="text-json-string">{JSON.stringify(value)}</span>
    case 'number':
      return <span className="text-json-number">{String(value)}</span>
    case 'boolean':
      return <span className="text-json-boolean">{String(value)}</span>
    case 'null':
      return <span className="text-json-null">null</span>
    default:
      return <span>{String(value)}</span>
  }
}

function tryParse(raw: string): unknown {
  const trimmed = raw.trim()
  try {
    return JSON.parse(trimmed)
  } catch {
    return trimmed
  }
}

interface RenderRow {
  id: string
  kind: 'scalar' | 'header' | 'close'
  path: string
  keyName: string | number | undefined
  value: unknown
  depth: number
  collapsed?: boolean
  childCount?: number
}

type StackItem =
  | { type: 'node'; path: string; keyName: string | number | undefined; value: unknown; depth: number }
  | { type: 'close'; path: string; value: unknown; depth: number }

function buildRenderRows(value: unknown, collapsedPaths: Set<string>): RenderRow[] {
  const rows: RenderRow[] = []
  const stack: StackItem[] = [{ type: 'node', path: '$', keyName: undefined, value, depth: 0 }]

  while (stack.length > 0) {
    const item = stack.pop()!

    if (item.type === 'close') {
      rows.push({
        id: item.path + '-c',
        kind: 'close',
        path: item.path,
        keyName: undefined,
        value: item.value,
        depth: item.depth,
      })
      continue
    }

    const type = getType(item.value)
    const isCollapsible = type === 'object' || type === 'array'

    if (!isCollapsible) {
      rows.push({
        id: item.path + '-s',
        kind: 'scalar',
        path: item.path,
        keyName: item.keyName,
        value: item.value,
        depth: item.depth,
      })
      continue
    }

    const entries: [string | number, unknown][] =
      type === 'array'
        ? (item.value as unknown[]).map((v, i) => [i, v] as [number, unknown])
        : Object.entries(item.value as Record<string, unknown>)

    const collapsed = collapsedPaths.has(item.path)

    rows.push({
      id: item.path + '-h',
      kind: 'header',
      path: item.path,
      keyName: item.keyName,
      value: item.value,
      depth: item.depth,
      collapsed,
      childCount: entries.length,
    })

    if (!collapsed) {
      stack.push({ type: 'close', path: item.path, value: item.value, depth: item.depth })
      for (let i = entries.length - 1; i >= 0; i--) {
        const [k, v] = entries[i]
        stack.push({ type: 'node', path: item.path + '/' + k, keyName: k, value: v, depth: item.depth + 1 })
      }
    }
  }

  return rows
}

function getParentPath(path: string): string | null {
  if (path === '$') return null
  const lastSlash = path.lastIndexOf('/')
  return lastSlash > 0 ? path.slice(0, lastSlash) : '$'
}

function parseBreadcrumbSegments(path: string): { label: string; path: string }[] {
  const parts = path.split('/')
  const segments: { label: string; path: string }[] = []
  let currentPath = ''
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i]
    if (i === 0) {
      currentPath = part
      segments.push({ label: part, path: currentPath })
    } else {
      currentPath = currentPath + '/' + part
      const label = /^\d+$/.test(part) ? `[${part}]` : part
      segments.push({ label, path: currentPath })
    }
  }
  return segments
}

function toJsonPath(path: string): string {
  if (path === '$') return '$'
  const parts = path.split('/')
  let result = '$'
  for (let i = 1; i < parts.length; i++) {
    const part = parts[i]
    if (/^\d+$/.test(part)) {
      result += `[${part}]`
    } else {
      result += '.' + part
    }
  }
  return result
}

interface JsonTreeProps {
  value: unknown
  generation?: number
  onEdit?: (path: string, newValue: unknown) => void
}

export default function JsonTree({ value, generation = 0, onEdit }: JsonTreeProps) {
  const [collapsedPaths, setCollapsedPaths] = useState<Set<string>>(new Set())
  const [focusedIndex, setFocusedIndex] = useState(0)
  const [searchQuery, setSearchQuery] = useState('')
  const [editingPath, setEditingPath] = useState<string | null>(null)
  const [editDraft, setEditDraft] = useState('')
  const prevGenRef = useRef(generation)
  const containerRef = useRef<HTMLDivElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (prevGenRef.current !== generation) {
      prevGenRef.current = generation
      setCollapsedPaths(new Set())
      setFocusedIndex(0)
      setEditingPath(null)
    }
  }, [generation])

  const rows = useMemo(() => buildRenderRows(value, collapsedPaths), [value, collapsedPaths])

  const { visibleRows, matchStates } = useMemo(() => {
    const query = searchQuery.trim()
    if (!query) {
      return { visibleRows: rows, matchStates: new Map<number, { isMatch: boolean; isDimmed: boolean }>() }
    }

    const q = query.toLowerCase()
    const matchingPaths = new Set<string>()
    const ancestorPaths = new Set<string>()

    for (const row of rows) {
      let match = false
      const keyText = row.keyName !== undefined
        ? (typeof row.keyName === 'number' ? `[${row.keyName}]` : JSON.stringify(row.keyName))
        : ''
      const valText = row.kind === 'scalar'
        ? (typeof row.value === 'string' ? JSON.stringify(row.value) : String(row.value))
        : ''

      if (keyText.toLowerCase().includes(q)) match = true
      if (valText.toLowerCase().includes(q)) match = true
      if (toJsonPath(row.path).toLowerCase().includes(q)) match = true

      if (match) {
        matchingPaths.add(row.path)
        let p = row.path
        while (p !== '$') {
          const parent = getParentPath(p)
          if (!parent) break
          ancestorPaths.add(parent)
          p = parent
        }
      }
    }

    const visible = rows.filter(row => {
      if (row.kind === 'header' || row.kind === 'scalar') {
        return matchingPaths.has(row.path) || ancestorPaths.has(row.path)
      }
      if (row.kind === 'close') {
        return matchingPaths.has(row.path) || ancestorPaths.has(row.path)
      }
      return false
    })

    const states = new Map<number, { isMatch: boolean; isDimmed: boolean }>()
    for (let i = 0; i < visible.length; i++) {
      const row = visible[i]
      const isMatch = matchingPaths.has(row.path)
      const isDimmed = !isMatch && (ancestorPaths.has(row.path) || matchingPaths.has(row.path))
      states.set(i, { isMatch, isDimmed })
    }

    return { visibleRows: visible, matchStates: states }
  }, [rows, searchQuery])

  useEffect(() => {
    if (visibleRows.length > 0 && focusedIndex >= visibleRows.length) {
      setFocusedIndex(visibleRows.length - 1)
    }
  }, [visibleRows.length, focusedIndex])

  useEffect(() => {
    if (searchQuery.trim()) {
      setEditingPath(null)
    }
  }, [searchQuery])

  const virtualizer = useVirtualizer({
    count: visibleRows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => 24,
    overscan: 20,
    getItemKey: (index) => visibleRows[index]?.id ?? index,
  })

  useEffect(() => {
    if (visibleRows.length > 0) {
      virtualizer.scrollToIndex(focusedIndex, { align: 'auto' })
    }
  }, [focusedIndex, visibleRows.length, virtualizer])

  const startEdit = useCallback((row: RenderRow) => {
    setEditingPath(row.path)
    setEditDraft(typeof row.value === 'string' ? JSON.stringify(row.value) : String(row.value))
  }, [])

  const commitEdit = useCallback((path: string) => {
    const parsed = tryParse(editDraft)
    onEdit?.(path, parsed)
    setEditingPath(null)
  }, [editDraft, onEdit])

  const expand = useCallback((path: string) => {
    setCollapsedPaths(prev => {
      const next = new Set(prev)
      next.delete(path)
      return next
    })
  }, [])

  const collapse = useCallback((path: string) => {
    setCollapsedPaths(prev => {
      const next = new Set(prev)
      next.add(path)
      return next
    })
  }, [])

  const toggle = useCallback((path: string) => {
    setCollapsedPaths(prev => {
      const next = new Set(prev)
      if (next.has(path)) next.delete(path)
      else next.add(path)
      return next
    })
  }, [])

  const focusPath = useCallback((targetPath: string) => {
    const idx = visibleRows.findIndex(r => r.path === targetPath && (r.kind === 'header' || r.kind === 'scalar'))
    if (idx !== -1) setFocusedIndex(idx)
  }, [visibleRows])

  const focusParent = useCallback((path: string) => {
    const parentPath = getParentPath(path)
    if (parentPath) focusPath(parentPath)
  }, [focusPath])

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    const target = e.target as HTMLElement
    if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable) return

    const row = visibleRows[focusedIndex]
    if (!row) return

    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault()
        setFocusedIndex(i => Math.min(i + 1, visibleRows.length - 1))
        break
      case 'ArrowUp':
        e.preventDefault()
        setFocusedIndex(i => Math.max(i - 1, 0))
        break
      case 'ArrowRight':
        e.preventDefault()
        if (row.kind === 'header' && row.collapsed) expand(row.path)
        break
      case 'ArrowLeft':
        e.preventDefault()
        if (row.kind === 'header' && !row.collapsed) collapse(row.path)
        else focusParent(row.path)
        break
      case ' ':
        e.preventDefault()
        if (row.kind === 'header') toggle(row.path)
        break
      case 'Enter':
        e.preventDefault()
        {
          const val = row.value
          const text = typeof val === 'string' ? val : JSON.stringify(val)
          navigator.clipboard.writeText(text).catch(() => {})
        }
        break
      case '/':
        e.preventDefault()
        searchRef.current?.focus()
        break
    }
  }, [visibleRows, focusedIndex, expand, collapse, toggle, focusParent])

  const focusedPath = visibleRows[focusedIndex]?.path ?? '$'
  const breadcrumb = useMemo(() => parseBreadcrumbSegments(focusedPath), [focusedPath])

  const virtualItems = virtualizer.getVirtualItems()
  const totalSize = virtualizer.getTotalSize()

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      onKeyDown={handleKeyDown}
      className="flex flex-col outline-none h-full"
      onClick={(e) => {
        const target = e.target as HTMLElement
        if (target.closest('input, button, textarea, select')) return
        containerRef.current?.focus()
      }}
    >
      <div ref={scrollRef} className="flex-1 overflow-auto relative">
        <div style={{ height: totalSize, width: '100%', position: 'relative' }}>
          {virtualItems.map(virtualItem => {
            const i = virtualItem.index
            const row = visibleRows[i]
            const indent = row.depth * 16
            const isFocused = i === focusedIndex
            const rowMatch = matchStates.get(i)
            const isMatch = rowMatch?.isMatch ?? false
            const isDimmed = rowMatch?.isDimmed ?? false

            let rowClasses = 'transition-colors '
            if (isMatch) {
              rowClasses += 'bg-yellow-100 dark:bg-yellow-900/40 hover:bg-yellow-200 dark:hover:bg-yellow-900/60 '
            } else if (isFocused) {
              rowClasses += 'bg-blue-50 dark:bg-blue-900/30 ring-1 ring-blue-300 dark:ring-blue-700 opacity-100 '
            } else {
              rowClasses += 'hover:bg-gray-50 dark:hover:bg-gray-800/50 '
            }
            if (isDimmed && !isFocused) {
              rowClasses += 'opacity-50 '
            }

            const guideWidth = row.depth * 16 + 1
            const rowStyle: React.CSSProperties = {
              position: 'absolute',
              top: 0,
              left: 0,
              width: '100%',
              height: `${virtualItem.size}px`,
              transform: `translateY(${virtualItem.start}px)`,
              paddingLeft: indent,
              backgroundImage: row.depth > 0
                ? `repeating-linear-gradient(90deg, transparent, transparent 15px, rgba(156,163,175,0.12) 15px, rgba(156,163,175,0.12) 16px)`
                : undefined,
              backgroundSize: row.depth > 0 ? `${guideWidth}px 100%` : undefined,
              backgroundRepeat: 'no-repeat',
            }

            const content = (() => {
              if (row.kind === 'scalar') {
                return (
                  <>
                    {row.keyName !== undefined && (
                      <>
                        <span className="text-json-key">
                          {typeof row.keyName === 'number' ? `[${row.keyName}]` : JSON.stringify(row.keyName)}
                        </span>
                        <span className="text-gray-400 dark:text-gray-600 mr-1">:</span>
                      </>
                    )}
                    {editingPath === row.path ? (
                      <input
                        autoFocus
                        type="text"
                        value={editDraft}
                        onChange={e => setEditDraft(e.target.value)}
                        onKeyDown={e => {
                          if (e.key === 'Enter') {
                            e.preventDefault()
                            commitEdit(row.path)
                          } else if (e.key === 'Escape') {
                            e.preventDefault()
                            setEditingPath(null)
                          }
                        }}
                        onBlur={() => setEditingPath(null)}
                        className="font-mono text-sm outline-none border-b-2 border-indigo-400 dark:border-indigo-500 bg-transparent text-gray-900 dark:text-gray-100 inline-block transition-colors"
                        style={{ width: `${Math.max(40, editDraft.length * 9 + 20)}px` }}
                      />
                    ) : (
                      <span
                        className="cursor-pointer rounded px-0.5 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
                        onClick={e => {
                          e.stopPropagation()
                          startEdit(row)
                        }}
                      >
                        <Literal value={row.value} />
                      </span>
                    )}
                  </>
                )
              }

              if (row.kind === 'close') {
                const closeBrace = getType(row.value) === 'array' ? ']' : '}'
                return <span className="text-gray-500 dark:text-gray-400">{closeBrace}</span>
              }

              const type = getType(row.value)
              const openBrace = type === 'array' ? '[' : '{'
              const closeBrace = type === 'array' ? ']' : '}'
              const collapsed = row.collapsed ?? false

              return (
                <>
                  {row.keyName !== undefined && (
                    <>
                      <span className="text-json-key">
                        {typeof row.keyName === 'number' ? `[${row.keyName}]` : JSON.stringify(row.keyName)}
                      </span>
                      <span className="text-gray-400 dark:text-gray-600 mr-1">:</span>
                    </>
                  )}
                  <button
                    className="inline-flex items-center justify-center w-4 h-4 mr-1 rounded text-gray-400 dark:text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800 hover:text-gray-600 dark:hover:text-gray-300 cursor-pointer select-none transition-colors"
                    onClick={(e) => {
                      e.stopPropagation()
                      toggle(row.path)
                    }}
                    aria-label={collapsed ? 'Expand' : 'Collapse'}
                  >
                    <span className="text-[10px]">{collapsed ? '▶' : '▼'}</span>
                  </button>
                  <span className="text-gray-500 dark:text-gray-400">{openBrace}</span>
                  {collapsed && (
                    <>
                      <span className="text-gray-400 dark:text-gray-600">…</span>
                      <span className="text-gray-500 dark:text-gray-400">{closeBrace}</span>
                      <span className="text-gray-400 dark:text-gray-600 ml-1">{row.childCount} items</span>
                    </>
                  )}
                </>
              )
            })()

            return (
              <div
                key={virtualItem.key}
                className={rowClasses}
                style={rowStyle}
                onClick={() => setFocusedIndex(i)}
              >
                {content}
              </div>
            )
          })}
        </div>
      </div>

      <div className="bg-white dark:bg-gray-950 border-t border-gray-200 dark:border-gray-800 pt-2 pb-1 mt-2">
        <div className="flex flex-wrap items-center gap-1 text-[11px] font-mono mb-2">
          {breadcrumb.map((seg, i) => (
            <span key={seg.path} className="flex items-center">
              {i > 0 && <span className="mx-1 text-gray-300 dark:text-gray-700">{'>'}</span>}
              <button
                className="px-1.5 py-0.5 rounded-md bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors cursor-pointer"
                onClick={() => {
                  expand(seg.path)
                  focusPath(seg.path)
                }}
              >
                {seg.label}
              </button>
            </span>
          ))}
        </div>
        <input
          ref={searchRef}
          type="text"
          value={searchQuery}
          onChange={e => setSearchQuery(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Escape') {
              e.preventDefault()
              containerRef.current?.focus()
            }
          }}
          placeholder="Search keys, values, or JSONPath..."
          className="w-full px-2.5 py-1.5 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg text-xs font-mono outline-none focus:border-indigo-400 dark:focus:border-indigo-500 focus:ring-1 focus:ring-indigo-400/30 dark:focus:ring-indigo-500/30 text-gray-900 dark:text-gray-100 placeholder-gray-400 dark:placeholder-gray-600 transition-all"
        />
      </div>
    </div>
  )
}
