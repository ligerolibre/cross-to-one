import type { ChartState } from '~/types/chart'

const DB_NAME = 'cross-to-one-db'
const DB_VERSION = 1
const STORE_NAME = 'charts'
const AUTOSAVE_KEY = 'autosave-v1'
const LOCALSTORAGE_FALLBACK_KEY = 'cross-to-one:autosave-v1'

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not available'))
      return
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME)
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

export async function saveChartToStorage(state: ChartState): Promise<void> {
  const payload = JSON.parse(JSON.stringify(state)) as ChartState
  try {
    const db = await openDB()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite')
      const store = tx.objectStore(STORE_NAME)
      store.put(payload, AUTOSAVE_KEY)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
    db.close()
  } catch {
    try {
      localStorage.setItem(LOCALSTORAGE_FALLBACK_KEY, JSON.stringify(payload))
    } catch {
      // Ignore quota errors on fallback
    }
  }
}

export async function loadChartFromStorage(): Promise<ChartState | null> {
  try {
    const db = await openDB()
    const result = await new Promise<ChartState | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly')
      const store = tx.objectStore(STORE_NAME)
      const req = store.get(AUTOSAVE_KEY)
      req.onsuccess = () => resolve((req.result as ChartState | undefined) ?? null)
      req.onerror = () => reject(req.error)
    })
    db.close()
    if (result) return result
  } catch {
    // Fallback to localStorage
  }

  try {
    const raw = localStorage.getItem(LOCALSTORAGE_FALLBACK_KEY)
    if (!raw) return null
    return JSON.parse(raw) as ChartState
  } catch {
    return null
  }
}

export function serializeChartToJson(state: ChartState, includeImages: boolean): string {
  if (includeImages) {
    return JSON.stringify(state)
  }

  const withoutImages: ChartState = {
    ...state,
    rows: state.rows.map((row) => ({
      ...row,
      profileImage: null,
      nodes: row.nodes.map((node) => ({
        ...node,
        image: null,
      })),
    })),
  }
  return JSON.stringify(withoutImages)
}
