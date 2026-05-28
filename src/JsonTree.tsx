import { useState } from 'react'

interface JsonTreeProps {
  value: unknown
  keyName?: string | number
  depth?: number
}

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

export default function JsonTree({ value, keyName, depth = 0 }: JsonTreeProps) {
  const type = getType(value)
  const [expanded, setExpanded] = useState(true)

  const isCollapsible = type === 'object' || type === 'array'
  const indent = depth * 16

  if (!isCollapsible) {
    return (
      <div style={{ paddingLeft: indent }}>
        {keyName !== undefined && (
          <>
            <span className="text-json-key">
              {typeof keyName === 'number' ? `[${keyName}]` : JSON.stringify(keyName)}
            </span>
            <span className="text-gray-500 mr-1">:</span>
          </>
        )}
        <Literal value={value} />
      </div>
    )
  }

  const entries = type === 'array'
    ? (value as unknown[]).map((v, i) => [i, v] as [number, unknown])
    : Object.entries(value as Record<string, unknown>)

  const openBrace = type === 'array' ? '[' : '{'
  const closeBrace = type === 'array' ? ']' : '}'

  return (
    <div>
      <div style={{ paddingLeft: indent }}>
        {keyName !== undefined && (
          <>
            <span className="text-json-key">
              {typeof keyName === 'number' ? `[${keyName}]` : JSON.stringify(keyName)}
            </span>
            <span className="text-gray-500 mr-1">:</span>
          </>
        )}
        <button
          className="inline-flex items-center justify-center w-4 h-4 mr-1 rounded hover:bg-gray-100 cursor-pointer select-none"
          onClick={() => setExpanded((e) => !e)}
          aria-label={expanded ? 'Collapse' : 'Expand'}
        >
          <span className="text-xs text-gray-500">{expanded ? '▼' : '▶'}</span>
        </button>
        <span className="text-gray-500">{openBrace}</span>
        {!expanded && (
          <>
            <span className="text-gray-400">…</span>
            <span className="text-gray-500">{closeBrace}</span>
            <span className="text-gray-400 ml-1">{entries.length} items</span>
          </>
        )}
      </div>

      {expanded && (
        <>
          {entries.map(([k, v]) => (
            <JsonTree key={String(k)} value={v} keyName={k} depth={depth + 1} />
          ))}
          <div style={{ paddingLeft: indent }}>
            <span className="text-gray-500">{closeBrace}</span>
          </div>
        </>
      )}
    </div>
  )
}
