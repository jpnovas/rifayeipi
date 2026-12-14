import { create } from 'zustand'
import type {
  Buyer,
  CashBonusSelection,
  ExtraordinaryIncomeEntry,
  Payment,
  PaymentMethod,
  PaymentPlan,
  RaffleConfig,
  RaffleSnapshot,
  RaffleStatus,
  Seller,
  Ticket,
  TicketStatus,
} from '../domain/types'
import { nowISO, uid } from '../domain/ids'
import { createDemoSnapshot, createEmptySnapshot, makeConfig } from '../domain/demoData'
import { buildInventory, isTicketPersisted } from '../domain/inventory'
import { isTicketOverdue, validateCashBonusSelection } from '../domain/validation'
import { getInstallmentStatus } from '../domain/validation'
import { TICKET_STATUS_LABELS } from '../domain/labels'
import {
  createDataPort,
  createLocalPort,
  type DataPort,
  type StorageMode,
} from '../services/persistence'
import { normalizeConfig } from '../services/snapshot'

export interface Toast {
  id: string
  message: string
  type: 'success' | 'error' | 'info'
}

export interface SellTicketInput {
  buyer: Buyer
  sellerId: string | null
  plan: PaymentPlan
  method: PaymentMethod
  collectNow: boolean
}

interface AppState {
  config: RaffleConfig | null
  tickets: Ticket[]
  sellers: Seller[]
  ledger: ExtraordinaryIncomeEntry[]
  loading: boolean
  saving: boolean
  hydrated: boolean
  storageMode: StorageMode
  storageWarning: string | null
  lastError: string | null
  toasts: Toast[]

  hydrate: () => Promise<void>
  createBlank: () => Promise<void>
  loadDemo: () => Promise<void>
  importSnapshot: (snapshot: RaffleSnapshot) => Promise<void>
  updateConfig: (config: RaffleConfig) => Promise<void>
  setRaffleStatus: (status: RaffleStatus) => Promise<void>
  addSeller: (seller: Omit<Seller, 'id'>) => Promise<void>
  updateSeller: (id: string, patch: Partial<Omit<Seller, 'id'>>) => Promise<void>
  removeSeller: (id: string) => Promise<void>
  assignTicketsToSeller: (sellerId: string, from: number, to: number) => Promise<number>
  unassignAvailableFromSeller: (sellerId: string) => Promise<number>
  sellTicket: (ticketNumber: number, input: SellTicketInput) => Promise<void>
  registerPayment: (
    ticketNumber: number,
    amount: number,
    method: PaymentMethod,
    notes?: string,
    date?: string,
  ) => Promise<void>
  completeCashPayment: (
    ticketNumber: number,
    selection: CashBonusSelection | null,
    method: PaymentMethod,
  ) => Promise<{ eligible: boolean }>
  setCashBonusSelection: (ticketNumber: number, selection: CashBonusSelection) => Promise<void>
  returnTicket: (ticketNumber: number) => Promise<void>
  markDefaulted: (ticketNumber: number, note?: string) => Promise<void>
  releaseDefaulted: (ticketNumber: number) => Promise<void>
  runOverdueCutoff: () => Promise<{ count: number; amount: number }>
  releaseAllDefaulted: () => Promise<{ count: number; amount: number }>
  releaseReturnedTickets: () => Promise<number>
  notify: (message: string, type?: Toast['type']) => void
  dismissToast: (id: string) => void
}

let activePort: DataPort | null = null

function port(): DataPort {
  if (!activePort) activePort = createDataPort()
  return activePort
}

function cloneTicket(ticket: Ticket): Ticket {
  return {
    ...ticket,
    assignedNumbers: [...ticket.assignedNumbers],
    buyer: ticket.buyer ? { ...ticket.buyer } : null,
    payments: ticket.payments.map((payment) => ({ ...payment })),
    historyLog: ticket.historyLog.map((event) => ({ ...event })),
    cashBonusSelection: ticket.cashBonusSelection ? { ...ticket.cashBonusSelection } : null,
  }
}

function event(type: Ticket['historyLog'][number]['type'], message: string) {
  return { id: uid('hist'), date: nowISO(), type, message }
}

function paymentEntry(
  installmentNumber: number,
  amount: number,
  method: PaymentMethod,
  notes?: string,
  date = nowISO(),
): Payment {
  return { id: uid('pay'), installmentNumber, amount, date, method, notes }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Ocurrió un error inesperado.'
}

const unconfiguredState = {
  config: null,
  tickets: [] as Ticket[],
  sellers: [] as Seller[],
  ledger: [] as ExtraordinaryIncomeEntry[],
}

export const useAppStore = create<AppState>((set, get) => {
  const notify: AppState['notify'] = (message, type = 'info') => {
    const toast: Toast = { id: uid('toast'), message, type }
    set((state) => ({ toasts: [...state.toasts, toast] }))
    setTimeout(() => {
      set((state) => ({ toasts: state.toasts.filter((item) => item.id !== toast.id) }))
    }, 5_000)
  }

  const persistError = (error: unknown) => {
    const message = errorMessage(error)
    console.error('Error de persistencia', error)
    set({ lastError: message })
    notify(`No se pudo guardar: ${message}`, 'error')
  }

  const applySnapshot = (snapshot: RaffleSnapshot) => {
    set({
      ...unconfiguredState,
      config: snapshot.config,
      tickets: snapshot.tickets,
      sellers: snapshot.sellers,
      ledger: snapshot.ledger,
      hydrated: true,
      loading: false,
    })
  }

  const saveMeta = async () => {
    const state = get()
    if (!state.config) return
    try {
      await port().saveMeta({
        config: state.config,
        sellers: state.sellers,
        ledger: state.ledger,
      })
    } catch (error) {
      persistError(error)
    }
  }

  const saveTickets = async (changed: Ticket[], removed: number[] = []) => {
    if (changed.length === 0 && removed.length === 0) return
    try {
      set({ saving: true })
      await port().saveTickets(changed, removed)
    } catch (error) {
      persistError(error)
    } finally {
      set({ saving: false })
    }
  }

  const getTicket = (ticketNumber: number): Ticket => {
    const ticket = get().tickets.find((item) => item.ticketNumber === ticketNumber)
    if (!ticket) throw new Error(`No se encontró la boleta N° ${ticketNumber}.`)
    return ticket
  }

  const replaceTicket = (updated: Ticket) => {
    set((state) => ({
      tickets: state.tickets.map((ticket) =>
        ticket.ticketNumber === updated.ticketNumber ? updated : ticket,
      ),
    }))
  }

  const addLedgerEntry = (entry: ExtraordinaryIncomeEntry) => {
    set((state) => ({ ledger: [...state.ledger, entry] }))
  }

  const requireConfig = (): RaffleConfig => {
    const { config } = get()
    if (!config) throw new Error('La rifa todavía no está configurada.')
    return config
  }

  return {
    ...unconfiguredState,
    loading: true,
    saving: false,
    hydrated: false,
    storageMode: 'local',
    storageWarning: null,
    lastError: null,
    toasts: [],

    hydrate: async () => {
      set({ loading: true, lastError: null })
      const chosen = createDataPort()
      activePort = chosen
      try {
        const snapshot = await chosen.load()
        set({ storageMode: chosen.mode })
        if (snapshot) applySnapshot(snapshot)
        else set({ loading: false, hydrated: true, storageMode: chosen.mode })
      } catch (error) {
        console.error('Fallo la carga remota', error)
        const local = createLocalPort()
        activePort = local
        try {
          const snapshot = await local.load()
          if (snapshot) applySnapshot(snapshot)
          else set({ loading: false, hydrated: true })
          set({
            storageMode: 'local',
            storageWarning:
              'Firestore no respondió (revisá reglas, red o configuración). La sesión continúa con respaldo local en este dispositivo.',
          })
          notify('Se activó el modo local de respaldo.', 'info')
        } catch (fallbackError) {
          set({
            loading: false,
            hydrated: true,
            storageMode: 'local',
            lastError: errorMessage(fallbackError),
          })
        }
      }
    },

    createBlank: async () => {
      const snapshot = createEmptySnapshot(makeConfig())
      set({ saving: true })
      try {
        await port().replaceAll(snapshot)
        applySnapshot(snapshot)
        notify('Rifa creada. Ya podés configurarla y cargar vendedores.', 'success')
      } catch (error) {
        persistError(error)
        throw error
      } finally {
        set({ saving: false })
      }
    },

    loadDemo: async () => {
      const snapshot = createDemoSnapshot()
      set({ saving: true })
      try {
        await port().replaceAll(snapshot)
        applySnapshot(snapshot)
        notify('Datos de prueba cargados: 50 boletas en todos los estados.', 'success')
      } catch (error) {
        persistError(error)
        throw error
      } finally {
        set({ saving: false })
      }
    },

    importSnapshot: async (snapshot) => {
      set({ saving: true })
      try {
        await port().replaceAll(snapshot)
        applySnapshot(snapshot)
        notify('Respaldo importado correctamente.', 'success')
      } catch (error) {
        persistError(error)
        throw error
      } finally {
        set({ saving: false })
      }
    },

    updateConfig: async (input) => {
      const normalized = normalizeConfig(input)
      const previous = get().tickets
      const persisted = previous.filter(isTicketPersisted)
      if (normalized.totalTickets < previous.length) {
        const highest = Math.max(...persisted.map((ticket) => ticket.ticketNumber), 0)
        if (highest > normalized.totalTickets) {
          throw new Error(
            `No se puede reducir a ${normalized.totalTickets} boletas: la boleta N° ${highest} ya tiene movimientos.`,
          )
        }
      }
      if (normalized.totalDigits !== get().config?.totalDigits) {
        const affected = persisted.filter((ticket) =>
          ticket.assignedNumbers.some((number) => number.length !== normalized.totalDigits),
        )
        if (affected.length > 0) {
          throw new Error(
            `No se puede cambiar la cantidad de cifras: ${affected.length} boletas ya trabajadas tienen números de otra longitud.`,
          )
        }
      }
      let inventory: Ticket[]
      try {
        inventory = buildInventory(normalized, previous)
      } catch (error) {
        throw new Error(`No se pudo regenerar el inventario: ${errorMessage(error)}`)
      }
      if (normalized.numbersPerTicket !== get().config?.numbersPerTicket) {
        const lost = previous.filter(
          (ticket) =>
            isTicketPersisted(ticket) &&
            ticket.assignedNumbers.length !== normalized.numbersPerTicket,
        )
        if (lost.length > 0) {
          throw new Error(
            `No se puede cambiar la cantidad de números por boleta: ${lost.length} boletas ya trabajadas quedarían inconsistentes.`,
          )
        }
      }
      const renumbered = inventory.filter((ticket) => {
        if (!isTicketPersisted(ticket)) return false
        const before = previous.find((item) => item.ticketNumber === ticket.ticketNumber)
        return (
          before &&
          before.assignedNumbers.join(',') !== ticket.assignedNumbers.join(',')
        )
      })
      set({ config: normalized, tickets: inventory })
      await saveMeta()
      if (renumbered.length > 0) await saveTickets(renumbered)
      notify('Configuración guardada. Los cálculos se actualizaron.', 'success')
    },

    setRaffleStatus: async (status) => {
      const config = requireConfig()
      set({ config: { ...config, status, updatedAt: nowISO() } })
      await saveMeta()
      notify('Estado de la rifa actualizado.', 'success')
    },

    addSeller: async (input) => {
      const seller: Seller = { ...input, id: uid('seller') }
      set((state) => ({ sellers: [...state.sellers, seller] }))
      await saveMeta()
      notify(`Vendedor ${seller.name} agregado.`, 'success')
    },

    updateSeller: async (id, patch) => {
      set((state) => ({
        sellers: state.sellers.map((seller) =>
          seller.id === id ? { ...seller, ...patch } : seller,
        ),
      }))
      await saveMeta()
      notify('Vendedor actualizado.', 'success')
    },

    removeSeller: async (id) => {
      const released = get().tickets
        .filter((ticket) => ticket.sellerId === id)
        .map((ticket) => {
          const copy = cloneTicket(ticket)
          copy.sellerId = null
          copy.historyLog.push(
            event('NOTE', 'Vendedor eliminado del sistema; la boleta vuelve a secretaría.'),
          )
          return copy
        })
      set((state) => ({
        sellers: state.sellers.filter((seller) => seller.id !== id),
        tickets: state.tickets.map(
          (ticket) => released.find((item) => item.ticketNumber === ticket.ticketNumber) ?? ticket,
        ),
      }))
      await saveMeta()
      await saveTickets(released)
      notify('Vendedor eliminado y boletas recuperadas.', 'success')
    },

    assignTicketsToSeller: async (sellerId, from, to) => {
      const config = requireConfig()
      const seller = get().sellers.find((item) => item.id === sellerId)
      if (!seller) throw new Error('Vendedor inexistente.')
      const start = Math.max(1, Math.min(config.totalTickets, Math.floor(from)))
      const end = Math.max(start, Math.min(config.totalTickets, Math.floor(to)))
      const changed: Ticket[] = []
      set((state) => ({
        tickets: state.tickets.map((ticket) => {
          if (
            ticket.ticketNumber >= start &&
            ticket.ticketNumber <= end &&
            ticket.status === 'AVAILABLE' &&
            !ticket.sellerId
          ) {
            const copy = cloneTicket(ticket)
            copy.sellerId = sellerId
            copy.historyLog.push(
              event(
                'ASSIGNED',
                `Entregada a ${seller.name} (lote ${start}-${end}) para venta.`,
              ),
            )
            changed.push(copy)
            return copy
          }
          return ticket
        }),
      }))
      if (changed.length > 0) {
        set((state) => ({
          sellers: state.sellers.map((item) =>
            item.id === sellerId
              ? { ...item, assignedTicketRange: { from: start, to: end } }
              : item,
          ),
        }))
        await saveMeta()
      }
      await saveTickets(changed)
      if (changed.length === 0) notify('No había boletas disponibles en ese rango.', 'info')
      return changed.length
    },

    unassignAvailableFromSeller: async (sellerId) => {
      const changed: Ticket[] = []
      set((state) => ({
        tickets: state.tickets.map((ticket) => {
          if (ticket.sellerId === sellerId && ticket.status === 'AVAILABLE') {
            const copy = cloneTicket(ticket)
            copy.sellerId = null
            copy.historyLog.push(event('NOTE', 'Boleta no vendida reclamada por secretaría.'))
            changed.push(copy)
            return copy
          }
          return ticket
        }),
      }))
      await saveTickets(changed)
      return changed.length
    },

    sellTicket: async (ticketNumber, input) => {
      const config = requireConfig()
      const current = getTicket(ticketNumber)
      if (!['AVAILABLE', 'RESERVED', 'RETURNED'].includes(current.status)) {
        throw new Error(
          `La boleta está en estado "${TICKET_STATUS_LABELS[current.status]}" y no se puede vender.`,
        )
      }
      const fullName = input.buyer.fullName.trim()
      const phone = input.buyer.phone.trim()
      if (fullName.length < 3) throw new Error('Ingresá el nombre completo del comprador.')
      if (phone.length < 6) throw new Error('Ingresá un teléfono de contacto válido.')
      if (input.sellerId && !get().sellers.some((seller) => seller.id === input.sellerId)) {
        throw new Error('El vendedor seleccionado no existe.')
      }
      const now = new Date()
      const updated = cloneTicket(current)
      updated.buyer = { ...input.buyer, fullName, phone }
      updated.sellerId = input.sellerId
      updated.paymentPlan = input.plan
      updated.soldAt = now.toISOString()
      updated.cashBonusSelection = null
      updated.isEligibleForCashBonus = false
      updated.payments = []
      updated.totalPaid = 0
      updated.status = 'IN_PROGRESS'

      const addPayment = (amount: number, notes: string) => {
        const entry = paymentEntry(updated.payments.length + 1, amount, input.method, notes, now.toISOString())
        updated.payments.push(entry)
        updated.totalPaid += amount
        updated.historyLog.push(
          event(
            'PAYMENT',
            `Cobro #${entry.installmentNumber}: $${amount.toLocaleString('es-AR')} (${input.method}).`,
          ),
        )
      }

      if (input.plan === 'CASH') {
        addPayment(config.ticketPrice, 'Pago contado al momento de la venta')
        updated.status = 'PAID_FULL'
        updated.isEligibleForCashBonus =
          now.getTime() <= new Date(config.cashPaymentDeadline).getTime()
      } else if (input.collectNow) {
        addPayment(Math.min(config.installmentValue, config.ticketPrice), 'Primera cuota')
        if (updated.totalPaid >= config.ticketPrice - 0.01) updated.status = 'PAID_FULL'
      }

      updated.historyLog.push(
        event(
          'SOLD',
          `Vendida a ${fullName} — plan ${input.plan === 'CASH' ? 'contado' : `${config.installmentsCount} cuotas`}.`,
        ),
      )
      if (updated.status === 'PAID_FULL') {
        updated.historyLog.push(
          event('PAID_FULL', 'Boleta paga en su totalidad. Entra en el cálculo de cobertura.'),
        )
      }
      replaceTicket(updated)
      await saveTickets([updated])
      notify(`Boleta ${ticketNumber} vendida a ${fullName}.`, 'success')
    },

    registerPayment: async (ticketNumber, amount, method, notes, date) => {
      const config = requireConfig()
      const current = getTicket(ticketNumber)
      if (!['IN_PROGRESS', 'RESERVED'].includes(current.status)) {
        throw new Error('Solo se pueden cobrar cuotas de boletas vendidas o reservadas.')
      }
      const remaining = Math.max(0, config.ticketPrice - current.totalPaid)
      if (remaining <= 0.01) throw new Error('La boleta ya está paga en su totalidad.')
      const value = Math.round(Math.min(amount, remaining))
      if (!Number.isFinite(value) || value <= 0) throw new Error('El importe debe ser mayor a cero.')

      const updated = cloneTicket(current)
      const entry = paymentEntry(
        updated.payments.length + 1,
        value,
        method,
        notes,
        date ?? nowISO(),
      )
      updated.payments.push(entry)
      updated.totalPaid += value
      updated.paymentPlan = updated.paymentPlan ?? 'INSTALLMENTS'
      if (updated.status === 'RESERVED' && updated.totalPaid < config.ticketPrice - 0.01) {
        updated.status = 'IN_PROGRESS'
      }
      updated.soldAt = updated.soldAt ?? nowISO()
      updated.historyLog.push(
        event(
          'PAYMENT',
          `Cobro #${entry.installmentNumber}: $${value.toLocaleString('es-AR')} (${method})${notes ? ` — ${notes}` : ''}.`,
        ),
      )
      if (updated.totalPaid >= config.ticketPrice - 0.01) {
        updated.status = 'PAID_FULL'
        if (updated.paymentPlan === 'CASH') {
          updated.isEligibleForCashBonus =
            new Date(entry.date).getTime() <= new Date(config.cashPaymentDeadline).getTime()
        }
        updated.historyLog.push(
          event('PAID_FULL', 'Boleta completa: entra en el cálculo de cobertura.'),
        )
      }
      replaceTicket(updated)
      await saveTickets([updated])
      notify(
        `Cobro registrado. Saldo: $${Math.max(0, config.ticketPrice - updated.totalPaid).toLocaleString('es-AR')}.`,
        'success',
      )
    },

    completeCashPayment: async (ticketNumber, selection, method) => {
      const config = requireConfig()
      const current = getTicket(ticketNumber)
      if (current.totalPaid >= config.ticketPrice - 0.01) {
        throw new Error('La boleta ya está paga. Usá "Editar Bono Contado" si necesitás corregir números.')
      }
      if (config.cashBonusConfig?.enabled) {
        const validation = validateCashBonusSelection(config, selection)
        if (validation) throw new Error(validation)
      }
      const updated = cloneTicket(current)
      const remaining = Math.max(0, config.ticketPrice - updated.totalPaid)
      const entry = paymentEntry(
        updated.payments.length + 1,
        remaining,
        method,
        'Pago contado / saldo final',
      )
      updated.payments.push(entry)
      updated.totalPaid = config.ticketPrice
      updated.paymentPlan = 'CASH'
      updated.status = 'PAID_FULL'
      updated.isEligibleForCashBonus =
        new Date(entry.date).getTime() <= new Date(config.cashPaymentDeadline).getTime()
      updated.cashBonusSelection =
        config.cashBonusConfig?.enabled && selection
          ? { ...selection }
          : updated.cashBonusSelection
      updated.historyLog.push(
        event('PAYMENT', `Pago contado: $${remaining.toLocaleString('es-AR')} (${method}).`),
      )
      updated.historyLog.push(event('PAID_FULL', 'Boleta paga en su totalidad. Entra en cobertura.'))
      if (updated.isEligibleForCashBonus && updated.cashBonusSelection) {
        updated.historyLog.push(
          event(
            'CASH_BONUS',
            `Bono Contado cargado: ${updated.cashBonusSelection.stage1Number2Digits} (Vespertina) / ${updated.cashBonusSelection.stage2Number4Digits} (Nocturna).`,
          ),
        )
      }
      replaceTicket(updated)
      await saveTickets([updated])
      return { eligible: updated.isEligibleForCashBonus }
    },

    setCashBonusSelection: async (ticketNumber, selection) => {
      const config = requireConfig()
      const validation = validateCashBonusSelection(config, selection)
      if (validation) throw new Error(validation)
      const current = getTicket(ticketNumber)
      if (current.status !== 'PAID_FULL') {
        throw new Error('Solo las boletas pagas al 100% pueden jugar el Bono Contado.')
      }
      if (!current.isEligibleForCashBonus) {
        throw new Error('La boleta no es elegible al Bono Contado (pago fuera de plazo o en cuotas).')
      }
      const updated = cloneTicket(current)
      updated.cashBonusSelection = { ...selection }
      updated.historyLog.push(
        event(
          'CASH_BONUS',
          `Números del Bono Contado actualizados: ${selection.stage1Number2Digits} / ${selection.stage2Number4Digits}.`,
        ),
      )
      replaceTicket(updated)
      await saveTickets([updated])
      notify('Bono Contado actualizado.', 'success')
    },

    returnTicket: async (ticketNumber) => {
      const current = getTicket(ticketNumber)
      if (current.status === 'AVAILABLE') throw new Error('La boleta ya está disponible.')
      if (current.totalPaid > 0) {
        addLedgerEntry({
          id: uid('mora'),
          ticketNumber,
          buyerName: current.buyer?.fullName ?? 'Sin comprador',
          amount: current.totalPaid,
          date: nowISO(),
          reason: 'RETURN',
          note: 'Importe retenido por devolución de boleta.',
        })
      }
      const updated = cloneTicket(current)
      const paid = current.totalPaid
      const buyerName = current.buyer?.fullName ?? 'sin comprador'
      updated.status = 'AVAILABLE'
      updated.buyer = null
      updated.sellerId = null
      updated.paymentPlan = null
      updated.cashBonusSelection = null
      updated.isEligibleForCashBonus = false
      updated.payments = []
      updated.totalPaid = 0
      updated.soldAt = undefined
      updated.historyLog.push(
        event(
          'RETURNED',
          `Devuelta por ${buyerName}.${paid > 0 ? ` Se retuvieron $${paid.toLocaleString('es-AR')} como ingreso por devolución.` : ''} Números liberados para reventa.`,
        ),
      )
      replaceTicket(updated)
      await saveTickets([updated])
      if (paid > 0) await saveMeta()
      notify('Boleta devuelta y liberada para reventa.', 'success')
    },

    markDefaulted: async (ticketNumber, note) => {
      const current = getTicket(ticketNumber)
      if (current.status === 'DEFAULTED') throw new Error('La boleta ya está marcada como caída.')
      if (current.status === 'AVAILABLE') throw new Error('La boleta ni siquiera está vendida.')
      const updated = cloneTicket(current)
      updated.status = 'DEFAULTED'
      updated.historyLog.push(
        event('DEFAULTED', note?.trim() || 'Marcada como caída por falta de pago. Pendiente de liberación.'),
      )
      replaceTicket(updated)
      await saveTickets([updated])
      notify('Boleta marcada como caída.', 'success')
    },

    releaseDefaulted: async (ticketNumber) => {
      const current = getTicket(ticketNumber)
      if (current.status !== 'DEFAULTED') throw new Error('La boleta no está marcada como caída.')
      const paid = current.totalPaid
      const buyerName = current.buyer?.fullName ?? 'Sin comprador'
      if (paid > 0) {
        addLedgerEntry({
          id: uid('mora'),
          ticketNumber,
          buyerName,
          amount: paid,
          date: nowISO(),
          reason: 'DEFAULT',
          note: 'Cobrado antes de la caída; pasa a Ingresos Extraordinarios por Mora.',
        })
      }
      const updated = cloneTicket(current)
      updated.status = 'AVAILABLE'
      updated.buyer = null
      updated.sellerId = null
      updated.paymentPlan = null
      updated.cashBonusSelection = null
      updated.isEligibleForCashBonus = false
      updated.payments = []
      updated.totalPaid = 0
      updated.soldAt = undefined
      updated.historyLog.push(
        event(
          'RELEASED',
          `Números liberados para reventa.${paid > 0 ? ` $${paid.toLocaleString('es-AR')} consolidados como ingreso por mora.` : ''}`,
        ),
      )
      replaceTicket(updated)
      await saveTickets([updated])
      if (paid > 0) await saveMeta()
      notify('Boleta caída liberada; números disponibles otra vez.', 'success')
    },

    runOverdueCutoff: async () => {
      const config = requireConfig()
      const now = new Date()
      const changed: Ticket[] = []
      let amount = 0
      set((state) => ({
        tickets: state.tickets.map((ticket) => {
          if (!isTicketOverdue(config, ticket, now)) return ticket
          const copy = cloneTicket(ticket)
          const status = getInstallmentStatus(config, ticket, now)
          amount += status.overdueAmount
          copy.status = 'DEFAULTED' as TicketStatus
          copy.historyLog.push(
            event(
              'DEFAULTED',
              `Corte por mora: ${status.overdueCount} cuota(s) vencida(s) por $${status.overdueAmount.toLocaleString('es-AR')}. Boleta caída.`,
            ),
          )
          changed.push(copy)
          return copy
        }),
      }))
      await saveTickets(changed)
      return { count: changed.length, amount }
    },

    releaseAllDefaulted: async () => {
      const defaulted = get().tickets.filter((ticket) => ticket.status === 'DEFAULTED')
      if (defaulted.length === 0) return { count: 0, amount: 0 }
      let amount = 0
      const entries: ExtraordinaryIncomeEntry[] = []
      const changed = defaulted.map((ticket) => {
        if (ticket.totalPaid > 0) {
          amount += ticket.totalPaid
          entries.push({
            id: uid('mora'),
            ticketNumber: ticket.ticketNumber,
            buyerName: ticket.buyer?.fullName ?? 'Sin comprador',
            amount: ticket.totalPaid,
            date: nowISO(),
            reason: 'DEFAULT',
            note: 'Cobrado antes de la caída; pasa a Ingresos Extraordinarios por Mora.',
          })
        }
        const copy = cloneTicket(ticket)
        const paid = copy.totalPaid
        copy.status = 'AVAILABLE'
        copy.buyer = null
        copy.sellerId = null
        copy.paymentPlan = null
        copy.cashBonusSelection = null
        copy.isEligibleForCashBonus = false
        copy.payments = []
        copy.totalPaid = 0
        copy.soldAt = undefined
        copy.historyLog.push(
          event(
            'RELEASED',
            `Liberación masiva para reventa.${paid > 0 ? ` $${paid.toLocaleString('es-AR')} consolidados como mora.` : ''}`,
          ),
        )
        return copy
      })
      set((state) => ({ ledger: [...state.ledger, ...entries] }))
      set((state) => ({
        tickets: state.tickets.map(
          (ticket) => changed.find((item) => item.ticketNumber === ticket.ticketNumber) ?? ticket,
        ),
      }))
      await saveTickets(changed)
      await saveMeta()
      return { count: changed.length, amount }
    },

    releaseReturnedTickets: async () => {
      const returned = get().tickets.filter((ticket) => ticket.status === 'RETURNED')
      const changed = returned.map((ticket) => {
        const copy = cloneTicket(ticket)
        copy.status = 'AVAILABLE'
        copy.buyer = null
        copy.paymentPlan = null
        copy.historyLog.push(event('RELEASED', 'Devolución revisada: boleta disponible para reventa.'))
        return copy
      })
      set((state) => ({
        tickets: state.tickets.map(
          (ticket) => changed.find((item) => item.ticketNumber === ticket.ticketNumber) ?? ticket,
        ),
      }))
      await saveTickets(changed)
      if (changed.length > 0) notify(`${changed.length} boletas devueltas liberadas.`, 'success')
      return changed.length
    },

    notify,
    dismissToast: (id) =>
      set((state) => ({ toasts: state.toasts.filter((toast) => toast.id !== id) })),
  }
})

export function isTicketPersistedInCloud(ticket: Ticket): boolean {
  return isTicketPersisted(ticket)
}
