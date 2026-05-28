import { useState } from 'react'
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

export default function App() {
  const [input, setInput] = useState(SAMPLE_JSON)
  const [parsed, setParsed] = useState<unknown>(() => {
    try { return JSON.parse(SAMPLE_JSON) } catch { return null }
  })
  const [error, setError] = useState<string | null>(null)

  const handleChange = (value: string) => {
    setInput(value)
    try {
      const result = JSON.parse(value)
      setParsed(result)
      setError(null)
    } catch (err) {
      setParsed(null)
      setError(err instanceof Error ? err.message : 'Invalid JSON')
    }
  }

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
            <JsonTree value={parsed} />
          )}
        </div>
      </div>
    </div>
  )
}
