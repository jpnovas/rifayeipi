import type { RaffleSnapshot } from '../domain/types'
import { hydrateSnapshot, toPersistedSnapshot } from './snapshot'
import { isFirebaseConfigured } from './firebase'

export interface BackupFile {
  app: 'RifaBlindadaClub'
  exportedAt: string
  snapshot: ReturnType<typeof toPersistedSnapshot>
}

export function serializeSnapshot(snapshot: RaffleSnapshot): string {
  const backup: BackupFile = {
    app: 'RifaBlindadaClub',
    exportedAt: new Date().toISOString(),
    snapshot: toPersistedSnapshot(snapshot),
  }
  return JSON.stringify(backup, null, 2)
}

export function downloadText(filename: string, content: string, mime = 'application/json'): void {
  const blob = new Blob([content], { type: `${mime};charset=utf-8` })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2_000)
}

export function snapshotFilename(snapshot: RaffleSnapshot): string {
  const date = new Date().toISOString().slice(0, 10)
  const slug = snapshot.config.title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40)
  return `${slug || 'rifa'}-${date}.json`
}

export function exportSnapshotFile(snapshot: RaffleSnapshot): void {
  downloadText(snapshotFilename(snapshot), serializeSnapshot(snapshot))
}

export function parseSnapshotFile(text: string): RaffleSnapshot {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    throw new Error('El archivo no es un JSON válido.')
  }
  if (!raw || typeof raw !== 'object') throw new Error('El archivo no contiene datos de rifa.')
  const record = raw as Record<string, unknown>
  const payload = (record.snapshot ?? record) as {
    config?: unknown
    sellers?: unknown
    tickets?: unknown
    ledger?: unknown
  }
  if (!payload.config || typeof payload.config !== 'object') {
    throw new Error('Falta la configuración de la rifa en el archivo.')
  }
  const config = payload.config as import('../domain/types').RaffleConfig
  if (!config.prizes || !Array.isArray(config.prizes) || config.prizes.length === 0) {
    throw new Error('La configuración importada no tiene premios.')
  }
  if (!Number.isFinite(Number(config.totalTickets)) || Number(config.totalTickets) < 1) {
    throw new Error('La configuración importada tiene una cantidad de boletas inválida.')
  }
  try {
    return hydrateSnapshot({
      config,
      sellers: Array.isArray(payload.sellers) ? (payload.sellers as RaffleSnapshot['sellers']) : [],
      tickets: Array.isArray(payload.tickets) ? (payload.tickets as RaffleSnapshot['tickets']) : [],
      ledger: Array.isArray(payload.ledger) ? (payload.ledger as RaffleSnapshot['ledger']) : [],
    })
  } catch (error) {
    throw new Error(
      `No se pudo reconstruir la rifa: ${error instanceof Error ? error.message : 'datos inválidos'}`,
    )
  }
}

export function storageModeLabel(): string {
  return isFirebaseConfigured ? 'Firestore' : 'Local'
}
