import { useState, useMemo, useEffect, useRef } from 'react'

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

interface JsonTreeProps {
  value: unknown
}

export default function JsonTree({ value }: JsonTreeProps) {
  const [collapsedPaths, setCollapsedPaths] = useState<Set<string>>(new Set())
  const prevValueRef = useRef(value)

  useEffect(() => {
    if (prevValueRef.current !== value) {
      prevValueRef.current = value
      setCollapsedPaths(new Set())
    }
  }, [value])

  const rows = useMemo(() => buildRenderRows(value, collapsedPaths), [value, collapsedPaths])

  return (
    <div>
      {rows.map((row) => {
        const indent = row.depth * 16

        if (row.kind === 'scalar') {
          return (
            <div key={row.id} style={{ paddingLeft: indent }}>
              {row.keyName !== undefined && (
                <>
                  <span className="text-json-key">
                    {typeof row.keyName === 'number' ? `[${row.keyName}]` : JSON.stringify(row.keyName)}
                  </span>
                  <span className="text-gray-500 mr-1">:</span>
                </>
              )}
              <Literal value={row.value} />
            </div>
          )
        }

        if (row.kind === 'close') {
          const closeBrace = getType(row.value) === 'array' ? ']' : '}'
          return (
            <div key={row.id} style={{ paddingLeft: indent }}>
              <span className="text-gray-500">{closeBrace}</span>
            </div>
          )
        }

        const type = getType(row.value)
        const openBrace = type === 'array' ? '[' : '{'
        const closeBrace = type === 'array' ? ']' : '}'
        const collapsed = row.collapsed ?? false

        return (
          <div key={row.id} style={{ paddingLeft: indent }}>
            {row.keyName !== undefined && (
              <>
                <span className="text-json-key">
                  {typeof row.keyName === 'number' ? `[${row.keyName}]` : JSON.stringify(row.keyName)}
                </span>
                <span className="text-gray-500 mr-1">:</span>
              </>
            )}
            <button
              className="inline-flex items-center justify-center w-4 h-4 mr-1 rounded hover:bg-gray-100 cursor-pointer select-none"
              onClick={() =>
                setCollapsedPaths((prev) => {
                  const next = new Set(prev)
                  if (next.has(row.path)) {
                    next.delete(row.path)
                  } else {
                    next.add(row.path)
                  }
                  return next
                })
              }
              aria-label={collapsed ? 'Expand' : 'Collapse'}
            >
              <span className="text-xs text-gray-500">{collapsed ? '▶' : '▼'}</span>
            </button>
            <span className="text-gray-500">{openBrace}</span>
            {collapsed && (
              <>
                <span className="text-gray-400">…</span>
                <span className="text-gray-500">{closeBrace}</span>
                <span className="text-gray-400 ml-1">{row.childCount} items</span>
              </>
            )}
          </div>
        )
      })}
    </div>
  )
}
