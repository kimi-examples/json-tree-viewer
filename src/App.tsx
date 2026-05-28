import { useState, useRef, useCallback, useEffect } from 'react'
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
  const [isDark, setIsDark] = useState(() =>
    window.matchMedia('(prefers-color-scheme: dark)').matches
  )

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark)
  }, [isDark])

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
    <div className="flex flex-col h-screen w-screen bg-white dark:bg-gray-950 text-gray-900 dark:text-gray-100">
      <header className="shrink-0 h-11 px-4 flex items-center justify-between border-b border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 select-none">
        <div className="flex items-center gap-2.5">
          <svg className="w-5 h-5 text-indigo-500" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h7" />
          </svg>
          <h1 className="font-semibold text-sm tracking-tight text-gray-900 dark:text-gray-100">JSON Tree Viewer</h1>
        </div>
        <button
          onClick={() => setIsDark(d => !d)}
          className="p-1.5 rounded-md hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-500 dark:text-gray-400 transition-colors cursor-pointer"
          aria-label="Toggle theme"
        >
          {isDark ? (
            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z" /></svg>
          ) : (
            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" /></svg>
          )}
        </button>
      </header>

      <div className="flex flex-1 overflow-hidden">
        <div className="flex flex-col w-1/2 border-r border-gray-200 dark:border-gray-800">
          <div className="px-4 py-2.5 border-b border-gray-200 dark:border-gray-800 font-semibold text-xs uppercase tracking-wider text-gray-500 dark:text-gray-400 bg-gray-50 dark:bg-gray-900 flex items-center justify-between">
            <span>JSON Input</span>
            {import.meta.env.DEV && (
              <button
                className="text-[11px] bg-gray-200 dark:bg-gray-700 hover:bg-gray-300 dark:hover:bg-gray-600 px-2 py-0.5 rounded cursor-pointer transition-colors"
                onClick={() => handleChange(JSON.stringify(generateDeepJson(1000)))}
              >
                Load 1000-deep
              </button>
            )}
          </div>
          <textarea
            ref={textareaRef}
            className="flex-1 w-full p-4 font-mono text-sm resize-none outline-none bg-gray-50 dark:bg-gray-900 text-gray-900 dark:text-gray-100 leading-relaxed"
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
          <div className="px-4 py-2.5 border-b border-gray-200 dark:border-gray-800 font-semibold text-xs uppercase tracking-wider text-gray-500 dark:text-gray-400 bg-gray-50 dark:bg-gray-900">
            Tree View
          </div>
          <div className="flex-1 overflow-hidden p-4 font-mono text-sm leading-relaxed">
            {error ? (
              <span className="text-error-text">Fix JSON errors to see the tree.</span>
            ) : (
              <JsonTree value={parsed} generation={generation} onEdit={handleTreeEdit} />
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
