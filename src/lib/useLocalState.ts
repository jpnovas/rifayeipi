import { useState } from 'react'

export function useLocalState<T>(key: string, initial: T): [T, (value: T) => void] {
  const storageKey = `rifablindada.ui.${key}`
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = window.localStorage.getItem(storageKey)
      return raw ? (JSON.parse(raw) as T) : initial
    } catch {
      return initial
    }
  })
  const update = (next: T) => {
    setValue(next)
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(next))
    } catch {
      /* noop */
    }
  }
  return [value, update]
}
