export type Page = 'dashboard' | 'tickets' | 'sellers' | 'draw' | 'config'

const PAGES: Page[] = ['dashboard', 'tickets', 'sellers', 'draw', 'config']

export function readPageFromHash(): Page {
  const hash = window.location.hash.replace(/^#\/?/, '').split('?')[0]
  return (PAGES as string[]).includes(hash) ? (hash as Page) : 'dashboard'
}

export function writePageToHash(page: Page): void {
  if (readPageFromHash() === page) return
  window.location.hash = `/${page}`
}
