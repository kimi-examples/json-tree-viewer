import { useState, useRef, useCallback } from 'react'
import JsonTree from './JsonTree.tsx'

const SAMPLE_JSON = `{
  "name": "Alice",
  "age": 30,
  "active": true,
  "balance": null,
  "tags": ["dev", "ops"],
  "address": {
    "city": "NYC",
    "zip": 10001
  }
}`

function generateDeepJson(depth: number): unknown {
  let current: unknown = 'leaf'
  for (let i = 0; i < depth; i++) {
    current = { nested: current }
  }
  return current
}

function setValueAtPath(obj: unknown, path: string, newValue: unknown): unknown {
  if (path === '$') return newValue
  const parts = path.slice(2).split('/')
  const clone = JSON.parse(JSON.stringify(obj))
  let current: unknown = clone
  for (let i = 0; i < parts.length - 1; i++) {
    const key = parts[i]
    if (Array.isArray(current)) {
      current = current[Number(key)]
    } else if (current !== null && typeof current === 'object') {
      current = (current as Record<string, unknown>)[key]
    }
  }
  const lastKey = parts[parts.length - 1]
  if (Array.isArray(current)) {
    current[Number(lastKey)] = newValue
  } else if (current !== null && typeof current === 'object') {
    (current as Record<string, unknown>)[lastKey] = newValue
  }
  return clone
}

export default function App() {
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const [input, setInput] = useState(SAMPLE_JSON)
  const [parsed, setParsed] = useState<unknown>(() => {
    try { return JSON.parse(SAMPLE_JSON) } catch { return null }
  })
  const [error, setError] = useState<string | null>(null)
  const [generation, setGeneration] = useState(0)

  const applyValue = useCallback((value: string) => {
    setInput(value)
    try {
      const result = JSON.parse(value)
      setParsed(result)
      setError(null)
    } catch (err) {
      setParsed(null)
      setError(err instanceof Error ? err.message : 'Invalid JSON')
    }
  }, [])

  const handleChange = useCallback((value: string) => {
    applyValue(value)
    setGeneration(g => g + 1)
  }, [applyValue])

  const handleTreeEdit = useCallback((path: string, newValue: unknown) => {
    if (!parsed || typeof parsed !== 'object') return
    const updated = setValueAtPath(parsed, path, newValue)
    const newInput = JSON.stringify(updated, null, 2)

    const textarea = textareaRef.current
    const selStart = textarea?.selectionStart ?? 0
    const selEnd = textarea?.selectionEnd ?? 0

    applyValue(newInput)

    requestAnimationFrame(() => {
      const t = textareaRef.current
      if (t) {
        const len = t.value.length
        t.selectionStart = Math.min(selStart, len)
        t.selectionEnd = Math.min(selEnd, len)
      }
    })
  }, [parsed, applyValue])

  return (
    <div className="flex h-screen w-screen bg-white text-gray-900">
      <div className="flex flex-col w-1/2 border-r border-gray-200">
        <div className="px-4 py-3 border-b border-gray-200 font-semibold text-sm bg-gray-50 flex items-center justify-between">
          <span>JSON Input</span>
          {import.meta.env.DEV && (
            <button
              className="text-xs bg-gray-200 hover:bg-gray-300 px-2 py-1 rounded cursor-pointer"
              onClick={() => handleChange(JSON.stringify(generateDeepJson(1000)))}
            >
              Load 1000-deep
            </button>
          )}
        </div>
        <textarea
          ref={textareaRef}
          className="flex-1 w-full p-4 font-mono text-sm resize-none outline-none"
          spellCheck={false}
          value={input}
          onChange={(e) => handleChange(e.target.value)}
        />
        {error && (
          <div className="m-4 p-3 rounded border bg-error-bg border-error-border text-error-text text-sm">
            {error}
          </div>
        )}
      </div>

      <div className="flex flex-col w-1/2">
        <div className="px-4 py-3 border-b border-gray-200 font-semibold text-sm bg-gray-50">
          Tree View
        </div>
        <div className="flex-1 overflow-hidden p-4 font-mono text-sm">
          {error ? (
            <span className="text-error-text">Fix JSON errors to see the tree.</span>
          ) : (
            <JsonTree value={parsed} generation={generation} onEdit={handleTreeEdit} />
          )}
        </div>
      </div>
    </div>
  )
}
