import * as XLSX from 'xlsx'
import type {
  CashBonusResolution,
  CashBonusStage1Line,
  CoverageLine,
  CoverageSummary,
  ExtraordinaryIncomeEntry,
  NumberExposure,
  RaffleConfig,
  Seller,
  Ticket,
} from '../domain/types'
import { computeSellerStats } from '../domain/stats'
import { PAYMENT_METHOD_LABELS, TICKET_STATUS_LABELS } from '../domain/labels'
import { formatDate } from '../domain/format'

function slug(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40)
}

function saveWorkbook(workbook: XLSX.WorkBook, filename: string): void {
  XLSX.writeFile(workbook, filename, { compression: true })
}

export function exportCoverageExcel(
  config: RaffleConfig,
  summary: CoverageSummary,
  lines: CoverageLine[],
  exposures: NumberExposure[],
  stage1: CashBonusStage1Line[],
  resolution: CashBonusResolution | null,
): void {
  const workbook = XLSX.utils.book_new()

  const summaryRows = [
    ['Club', config.clubName],
    ['Rifa', config.title],
    ['Fecha de sorteo', formatDate(config.drawDate)],
    ['Boletas pagas (cobertura)', summary.coveredTickets],
    ['Números jugados', summary.totalNumbers],
    ['Costo cobertura base', summary.baseCost],
    ['Costo Bono Contado', summary.cashBonusCost],
    ['Costo total de cobertura', summary.totalCost],
    ['Costo promedio por boleta', summary.averageCostPerTicket],
    ['Tope de banca por número', config.maxBetPerNumberAlert],
    ['Generado', new Date().toLocaleString('es-AR')],
  ]
  XLSX.utils.book_append_sheet(
    workbook,
    XLSX.utils.aoa_to_sheet([['Concepto', 'Valor'], ...summaryRows]),
    'Resumen',
  )

  const baseRows = [
    ['Puesto', 'Premio', 'Número', 'Apuesta', 'Boletas'],
    ...lines.map((line) => [
      line.rankLabel,
      line.prizeDescription,
      line.number,
      line.amount,
      line.ticketNumbers.join(' / '),
    ]),
  ]
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(baseRows), 'Jugadas base')

  const exposureRows = [
    ['Número', 'Total a apostar', 'Supera tope', 'Posiciones', 'Boletas'],
    ...exposures.map((exposure) => [
      exposure.number,
      exposure.totalAmount,
      exposure.overLimit ? 'SÍ — dividir jugada' : 'No',
      exposure.locations.map((location) => `${location.rankLabel}: $${location.amount}`).join(' | '),
      exposure.ticketNumbers.join(' / '),
    ]),
  ]
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(exposureRows), 'Exposición')

  if (config.cashBonusConfig?.enabled) {
    const stage1Rows = [
      ['Número 2 cifras', 'Apuesta total', 'Veces elegido', 'Boletas', 'Compradores'],
      ...stage1.map((line) => [
        line.number2,
        line.amount,
        line.timesChosen,
        line.ticketNumbers.join(' / '),
        line.buyers.join(' / '),
      ]),
    ]
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(stage1Rows), 'Bono E1 Vespertina')
  }

  if (resolution) {
    const stage2Rows = [
      ['Número 4 cifras', 'Apuesta a la cabeza', 'Supera tope', 'Boletas', 'Compradores'],
      ...resolution.lines.map((line) => [
        line.number4,
        line.amount,
        line.overLimit ? 'SÍ — dividir jugada' : 'No',
        line.ticketNumbers.join(' / '),
        line.buyers.join(' / '),
      ]),
    ]
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(stage2Rows), 'Bono E2 Nocturna')
    const winnersRows = [
      ['Boleta', 'Comprador', 'N° Vespertina', 'Apuesta', 'Pago', 'N° Nocturna', 'Reinversión'],
      ...resolution.winners.map((winner) => [
        winner.ticketNumber,
        winner.buyerName,
        winner.number2,
        winner.stake,
        winner.payout,
        winner.number4 ?? '—',
        winner.reinvested,
      ]),
    ]
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(winnersRows), 'Ganadores E1')
  }

  saveWorkbook(workbook, `${slug(config.title)}-cobertura.xlsx`)
}

export function exportCollectionExcel(
  config: RaffleConfig,
  sellers: Seller[],
  tickets: Ticket[],
  ledger: ExtraordinaryIncomeEntry[],
): void {
  const workbook = XLSX.utils.book_new()
  const rows: (string | number)[][] = [
    [
      'Boleta',
      'Números',
      'Estado',
      'Comprador',
      'Teléfono',
      'Vendedor',
      'Plan',
      'Pagado',
      'Saldo',
      'Cuotas',
      'Cuotas pagas',
      'Bono Contado',
    ],
  ]

  const sellerById = new Map(sellers.map((seller) => [seller.id, seller]))
  for (const ticket of tickets) {
    if (ticket.status === 'AVAILABLE' && !ticket.sellerId) continue
    if (ticket.status === 'RETURNED' || ticket.buyer || ticket.sellerId) {
      rows.push([
        ticket.ticketNumber,
        ticket.assignedNumbers.join(' / '),
        TICKET_STATUS_LABELS[ticket.status],
        ticket.buyer?.fullName ?? '',
        ticket.buyer?.phone ?? '',
        ticket.sellerId ? sellerById.get(ticket.sellerId)?.name ?? '' : 'Secretaría',
        ticket.paymentPlan === 'CASH' ? 'Contado' : ticket.paymentPlan === 'INSTALLMENTS' ? 'Cuotas' : '',
        ticket.totalPaid,
        Math.max(0, config.ticketPrice - ticket.totalPaid),
        ticket.paymentPlan === 'INSTALLMENTS' ? config.installmentsCount : 1,
        ticket.payments.length,
        ticket.cashBonusSelection
          ? `${ticket.cashBonusSelection.stage1Number2Digits} / ${ticket.cashBonusSelection.stage2Number4Digits}`
          : '',
      ])
    }
  }
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(rows), 'Cobranza')

  const stats = computeSellerStats(config, sellers, tickets)
  const sellerRows: (string | number)[][] = [
    ['Vendedor', 'Teléfono', 'Comisión %', 'Asignadas', 'Disponibles', 'Vendidas', 'Pagas', 'Cobrado', 'Pendiente', 'Comisión $'],
    ...stats.map((item) => [
      item.seller.name,
      item.seller.phone,
      item.seller.commissionPercentage,
      item.assigned,
      item.available,
      item.sold,
      item.paid,
      item.collected,
      item.pending,
      item.commissionAmount,
    ]),
  ]
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(sellerRows), 'Vendedores')

  const paymentsRows: (string | number)[][] = [
    ['Boleta', 'Comprador', 'Cuota', 'Importe', 'Fecha', 'Medio', 'Notas'],
  ]
  for (const ticket of tickets) {
    for (const payment of ticket.payments) {
      paymentsRows.push([
        ticket.ticketNumber,
        ticket.buyer?.fullName ?? '',
        payment.installmentNumber,
        payment.amount,
        formatDate(payment.date),
        PAYMENT_METHOD_LABELS[payment.method],
        payment.notes ?? '',
      ])
    }
  }
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(paymentsRows), 'Pagos')

  const ledgerRows: (string | number)[][] = [
    ['Boleta', 'Comprador', 'Motivo', 'Importe', 'Fecha', 'Nota'],
    ...ledger.map((entry) => [
      entry.ticketNumber,
      entry.buyerName,
      entry.reason === 'DEFAULT' ? 'Mora' : entry.reason === 'RETURN' ? 'Devolución' : 'Ajuste',
      entry.amount,
      formatDate(entry.date),
      entry.note ?? '',
    ]),
  ]
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(ledgerRows), 'Ingresos extraordinarios')

  saveWorkbook(workbook, `${slug(config.title)}-cobranza.xlsx`)
}

export function exportTicketsExcel(config: RaffleConfig, tickets: Ticket[]): void {
  const rows: (string | number)[][] = [
    ['Boleta', 'Números', 'Estado', 'Comprador', 'Vendedor ID', 'Plan', 'Pagado', 'Cuotas pagas', 'Bono 2 cifras', 'Bono 4 cifras'],
    ...tickets.map((ticket) => [
      ticket.ticketNumber,
      ticket.assignedNumbers.join(' / '),
      TICKET_STATUS_LABELS[ticket.status],
      ticket.buyer?.fullName ?? '',
      ticket.sellerId ?? '',
      ticket.paymentPlan ?? '',
      ticket.totalPaid,
      ticket.payments.length,
      ticket.cashBonusSelection?.stage1Number2Digits ?? '',
      ticket.cashBonusSelection?.stage2Number4Digits ?? '',
    ]),
  ]
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(rows), 'Boletas')
  saveWorkbook(workbook, `${slug(config.title)}-boletas.xlsx`)
}
