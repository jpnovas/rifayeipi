import type { RaffleSnapshot, Ticket } from '../domain/types'
import { isTicketPersisted } from '../domain/inventory'
import { getFirebaseDb } from './firebase'
import { hydrateSnapshot, toPersistedSnapshot } from './snapshot'
import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  writeBatch,
  type Firestore,
} from 'firebase/firestore'

export type StorageMode = 'firestore' | 'local'

export interface DataPort {
  mode: StorageMode
  load(): Promise<RaffleSnapshot | null>
  saveMeta(snapshot: Pick<RaffleSnapshot, 'config' | 'sellers' | 'ledger'>): Promise<void>
  saveTickets(changed: Ticket[], removedTicketNumbers?: number[]): Promise<void>
  replaceAll(snapshot: RaffleSnapshot): Promise<void>
}

const META_DOC = 'config/main'
const TICKETS_COLLECTION = 'tickets'
const CHUNK = 400

/** Firestore no acepta `undefined`; elimina esas claves recursivamente. */
function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) return value.map((v) => stripUndefined(v)) as T
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v === undefined) continue
      out[k] = stripUndefined(v)
    }
    return out as T
  }
  return value
}

function chunks<T>(items: T[], size = CHUNK): T[][] {
  const result: T[][] = []
  for (let i = 0; i < items.length; i += size) result.push(items.slice(i, i + size))
  return result
}

function ticketId(ticketNumber: number): string {
  return String(ticketNumber)
}

class FirestorePort implements DataPort {
  mode: StorageMode = 'firestore'
  constructor(private db: Firestore) {}

  async load(): Promise<RaffleSnapshot | null> {
    const metaSnap = await getDoc(doc(this.db, META_DOC))
    if (!metaSnap.exists()) return null
    const meta = metaSnap.data() as {
      config: RaffleSnapshot['config']
      sellers?: RaffleSnapshot['sellers']
      ledger?: RaffleSnapshot['ledger']
    }
    const ticketsSnap = await getDocs(collection(this.db, TICKETS_COLLECTION))
    const tickets = ticketsSnap.docs.map((entry) => entry.data() as Ticket)
    return hydrateSnapshot({
      config: meta.config,
      sellers: meta.sellers,
      ledger: meta.ledger,
      tickets,
    })
  }

  async saveMeta(
    snapshot: Pick<RaffleSnapshot, 'config' | 'sellers' | 'ledger'>,
  ): Promise<void> {
    await setDoc(
      doc(this.db, META_DOC),
      stripUndefined({
        version: 1,
        config: snapshot.config,
        sellers: snapshot.sellers,
        ledger: snapshot.ledger,
        updatedAt: new Date().toISOString(),
      }),
    )
  }

  async saveTickets(changed: Ticket[], removedTicketNumbers: number[] = []): Promise<void> {
    const toWrite = changed.filter(isTicketPersisted)
    const toDelete = [
      ...removedTicketNumbers,
      ...changed.filter((ticket) => !isTicketPersisted(ticket)).map((ticket) => ticket.ticketNumber),
    ]
    const ids = [...new Set(toDelete)]
    for (const group of chunks(toWrite)) {
      const batch = writeBatch(this.db)
      group.forEach((ticket) => {
        batch.set(
          doc(this.db, TICKETS_COLLECTION, ticketId(ticket.ticketNumber)),
          stripUndefined(ticket),
        )
      })
      await batch.commit()
    }
    for (const group of chunks(ids)) {
      if (group.length === 0) continue
      const batch = writeBatch(this.db)
      group.forEach((ticketNumber) => {
        batch.delete(doc(this.db, TICKETS_COLLECTION, ticketId(ticketNumber)))
      })
      await batch.commit()
    }
  }

  async replaceAll(snapshot: RaffleSnapshot): Promise<void> {
    const existing = await getDocs(collection(this.db, TICKETS_COLLECTION))
    for (const group of chunks(existing.docs.map((entry) => entry.id))) {
      const batch = writeBatch(this.db)
      group.forEach((id) => batch.delete(doc(this.db, TICKETS_COLLECTION, id)))
      await batch.commit()
    }
    await this.saveMeta(snapshot)
    const persisted = snapshot.tickets.filter(isTicketPersisted)
    for (const group of chunks(persisted)) {
      const batch = writeBatch(this.db)
      group.forEach((ticket) => {
        batch.set(
          doc(this.db, TICKETS_COLLECTION, ticketId(ticket.ticketNumber)),
          stripUndefined(ticket),
        )
      })
      await batch.commit()
    }
  }
}

const LOCAL_KEY = 'rifablindada.snapshot.v1'
let memoryStore: string | null = null

function readStorage(): string | null {
  try {
    return window.localStorage.getItem(LOCAL_KEY) ?? memoryStore
  } catch {
    return memoryStore
  }
}

function writeStorage(value: string): void {
  memoryStore = value
  try {
    window.localStorage.setItem(LOCAL_KEY, value)
  } catch (error) {
    console.warn('No se pudo escribir en localStorage; se usa memoria temporal.', error)
  }
}

interface StoredSnapshot {
  version: 1
  config: RaffleSnapshot['config']
  sellers: RaffleSnapshot['sellers']
  ledger: RaffleSnapshot['ledger']
  tickets: Ticket[]
}

function readStored(): StoredSnapshot | null {
  const raw = readStorage()
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as StoredSnapshot
    if (!parsed?.config) return null
    return parsed
  } catch {
    return null
  }
}

class LocalPort implements DataPort {
  mode: StorageMode = 'local'

  async load(): Promise<RaffleSnapshot | null> {
    const stored = readStored()
    if (!stored) return null
    return hydrateSnapshot(stored)
  }

  async saveMeta(
    snapshot: Pick<RaffleSnapshot, 'config' | 'sellers' | 'ledger'>,
  ): Promise<void> {
    const stored = readStored()
    const next: StoredSnapshot = {
      version: 1,
      config: snapshot.config,
      sellers: snapshot.sellers,
      ledger: snapshot.ledger,
      tickets: stored?.tickets ?? [],
    }
    writeStorage(JSON.stringify(next))
  }

  async saveTickets(changed: Ticket[], removedTicketNumbers: number[] = []): Promise<void> {
    const stored = readStored()
    if (!stored) return
    const map = new Map(stored.tickets.map((ticket) => [ticket.ticketNumber, ticket]))
    for (const number of removedTicketNumbers) map.delete(number)
    for (const ticket of changed) {
      if (isTicketPersisted(ticket)) map.set(ticket.ticketNumber, ticket)
      else map.delete(ticket.ticketNumber)
    }
    stored.tickets = [...map.values()]
    writeStorage(JSON.stringify(stored))
  }

  async replaceAll(snapshot: RaffleSnapshot): Promise<void> {
    const stored = toPersistedSnapshot(snapshot) as StoredSnapshot
    writeStorage(JSON.stringify(stored))
  }
}

export function createDataPort(): DataPort {
  const db = getFirebaseDb()
  if (db) return new FirestorePort(db)
  return new LocalPort()
}

export function createLocalPort(): DataPort {
  return new LocalPort()
}

export function clearLocalSnapshot(): void {
  try {
    window.localStorage.removeItem(LOCAL_KEY)
  } catch {
    /* noop */
  }
  memoryStore = null
}
