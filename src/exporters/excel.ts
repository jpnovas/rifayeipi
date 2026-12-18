import * as XLSX from 'xlsx'
import type {
  AgencyDayPlan,
  ExtraordinaryIncomeEntry,
  RaffleConfig,
  Seller,
  Ticket,
} from '../domain/types'
import { computeSellerStats } from '../domain/stats'
import { PAYMENT_METHOD_LABELS, TICKET_STATUS_LABELS } from '../domain/labels'
import { formatDate } from '../domain/format'
import {
  CONDICION_PARTICIPACION_SHORT,
  TURNO_LABELS,
} from '../domain/quinielaCalculator'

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

export function exportAgencyDayExcel(config: RaffleConfig, dayPlan: AgencyDayPlan): void {
  const workbook = XLSX.utils.book_new()
  const dateLabel = formatDate(`${dayPlan.fecha}T12:00:00`)

  const summaryRows: (string | number)[][] = [
    ['Concepto', 'Valor'],
    ['Club', config.clubName],
    ['Rifa', config.title],
    ['Fecha de la jugada', dateLabel],
    ['Apuesta mínima en agencia (por terminación)', config.apuestaMinimaAgencia],
    ['Criterio del mínimo', 'Individual multiplica por cada número de boleta; A repartir usa una sola apuesta por terminación'],
    ['Premios del día', dayPlan.planes.length],
    ['Premios con mínimo aplicado por terminación', dayPlan.planes.filter((plan) => plan.minimoAplicado).length],
    ['Líneas / terminaciones únicas', dayPlan.totalLineas],
    ['Boletas elegibles', dayPlan.boletasElegibles],
    ['Costo total del día', dayPlan.costoTotal],
    ['Generado', new Date().toLocaleString('es-AR')],
  ]
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(summaryRows), 'Resumen')

  const rows: (string | number)[][] = [
    ['Concepto', 'Valor'],
    ...dayPlan.planes.map((plan) => [
      `${TURNO_LABELS[plan.prize.turnoLoteria]} · ${plan.prize.nombre}`,
      `${plan.lineas.length} terminaciones · costo $${plan.costoTotal}`,
    ]),
  ]
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(rows), 'Premios')

  const playRows: (string | number)[][] = [
    [
      'Turno',
      'Premio',
      'Monto premio',
      'Cifras',
      'Regla',
      'Condición',
      'Apuesta ideal',
      'Número / Terminación',
      'Cantidad de números',
      'Monto a apostar ($)',
      'Boletas',
      'Números completos',
    ],
  ]
  for (const plan of dayPlan.planes) {
    for (const line of plan.lineas) {
      playRows.push([
        TURNO_LABELS[plan.prize.turnoLoteria],
        plan.prize.nombre,
        plan.prize.montoPremio,
        plan.prize.digitos,
        plan.prize.reglaGanadores === 'A_REPARTIR' ? 'A repartir' : 'Individual',
        CONDICION_PARTICIPACION_SHORT[plan.prize.condicionParticipacion],
        plan.apuestaUnitariaIdeal,
        line.terminacion,
        line.cantidadNumeros,
        line.montoAApostar,
        line.ticketNumbers.join(' / '),
        line.numbers.join(' / '),
      ])
    }
  }
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(playRows), 'Jugada agencia')

  const detailRows: (string | number)[][] = [
    [
      'Turno',
      'Premio',
      'Fecha',
      'Monto premio',
      'Cifras',
      'Multiplicador',
      'Apuesta ideal',
      'Regla',
      'Condición',
      'Boletas elegibles',
      'Líneas',
      'Costo ideal',
      'Costo final',
      'Estado',
    ],
    ...dayPlan.planes.map((plan) => [
      TURNO_LABELS[plan.prize.turnoLoteria],
      plan.prize.nombre,
      formatDate(`${plan.prize.fecha}T12:00:00`),
      plan.prize.montoPremio,
      plan.prize.digitos,
      plan.multiplicador,
      plan.apuestaUnitariaIdeal,
      plan.prize.reglaGanadores === 'A_REPARTIR' ? 'A repartir' : 'Individual',
      CONDICION_PARTICIPACION_SHORT[plan.prize.condicionParticipacion],
      plan.boletasElegibles,
      plan.lineas.length,
      plan.costoIdeal,
      plan.costoTotal,
      plan.minimoAplicado ? 'Mínimo aplicado por terminación' : 'Cobertura con apuesta ideal',
    ]),
  ]
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(detailRows), 'Detalle premios')

  saveWorkbook(workbook, `${slug(config.title)}-jugada-agencia-${dayPlan.fecha}.xlsx`)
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
      'Elegible Bono Contado',
    ],
  ]

  const sellerById = new Map(sellers.map((seller) => [seller.id, seller]))
  for (const ticket of tickets) {
    if (ticket.status === 'AVAILABLE' && !ticket.sellerId) continue
    if (
      ticket.status === 'RETURNED' ||
      ticket.status === 'DEFAULTED' ||
      ticket.status === 'SUSPENDED' ||
      ticket.buyer ||
      ticket.sellerId
    ) {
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
        ticket.isEligibleForCashBonus ? 'Sí' : 'No',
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
      entry.reason === 'DEFAULT'
        ? 'Mora / baja'
        : entry.reason === 'RETURN'
          ? 'Devolución'
          : 'Ajuste',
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
    [
      'Boleta',
      'Números',
      'Estado',
      'Comprador',
      'Teléfono',
      'Vendedor ID',
      'Plan',
      'Pagado',
      'Cuotas pagas',
      'Elegible Bono Contado',
    ],
    ...tickets.map((ticket) => [
      ticket.ticketNumber,
      ticket.assignedNumbers.join(' / '),
      TICKET_STATUS_LABELS[ticket.status],
      ticket.buyer?.fullName ?? '',
      ticket.buyer?.phone ?? '',
      ticket.sellerId ?? '',
      ticket.paymentPlan ?? '',
      ticket.totalPaid,
      ticket.payments.length,
      ticket.isEligibleForCashBonus ? 'Sí' : 'No',
    ]),
  ]
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(rows), 'Boletas')
  saveWorkbook(workbook, `${slug(config.title)}-boletas.xlsx`)
}
