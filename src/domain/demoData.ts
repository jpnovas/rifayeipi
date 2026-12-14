import type {
  Buyer,
  CashBonusConfig,
  ExtraordinaryIncomeEntry,
  Payment,
  PaymentMethod,
  PrizeConfig,
  RaffleConfig,
  RaffleSnapshot,
  Seller,
  Ticket,
} from './types'
import { addDaysISO, nowISO, uid } from './ids'
import { buildInventory } from './inventory'
import { prizeEconomics } from './coverageEngine'

export const DEFAULT_PRIZES: PrizeConfig[] = [
  {
    id: 'prize_head',
    rankLabel: '1° Premio',
    description: 'Cuatriciclo 250cc 0km',
    marketValue: 5_600_000,
    lotteryLocations: 1,
    baseMultiplier: 3500,
    ...prizeEconomics({
      id: 'prize_head',
      rankLabel: '1° Premio',
      description: 'Cuatriciclo 250cc 0km',
      marketValue: 5_600_000,
      lotteryLocations: 1,
      baseMultiplier: 3500,
      effectiveMultiplier: 0,
      betPerNumber: 0,
    }),
  },
  {
    id: 'prize_mid',
    rankLabel: '2° al 6° Premio',
    description: '5 Electrodomésticos Rurales/Hogar',
    marketValue: 1_800_000,
    lotteryLocations: 5,
    baseMultiplier: 3500,
    ...prizeEconomics({
      id: 'prize_mid',
      rankLabel: '2° al 6° Premio',
      description: '5 Electrodomésticos Rurales/Hogar',
      marketValue: 1_800_000,
      lotteryLocations: 5,
      baseMultiplier: 3500,
      effectiveMultiplier: 0,
      betPerNumber: 0,
    }),
  },
  {
    id: 'prize_tail',
    rankLabel: '7° al 11° Premio',
    description: '5 Órdenes de compra de $100.000',
    marketValue: 500_000,
    lotteryLocations: 5,
    baseMultiplier: 3500,
    ...prizeEconomics({
      id: 'prize_tail',
      rankLabel: '7° al 11° Premio',
      description: '5 Órdenes de compra de $100.000',
      marketValue: 500_000,
      lotteryLocations: 5,
      baseMultiplier: 3500,
      effectiveMultiplier: 0,
      betPerNumber: 0,
    }),
  },
]

export const DEFAULT_CASH_BONUS: CashBonusConfig = {
  enabled: true,
  prizeDescription: 'Auto 0km / Camioneta',
  targetPrizeValue: 21_000_000,
  stage1Digits: 2,
  stage1BetPerTicket: 85,
  stage1Multiplier: 70,
  stage2Digits: 4,
  stage2Multiplier: 3500,
}

export function makeConfig(overrides: Partial<RaffleConfig> = {}): RaffleConfig {
  const now = nowISO()
  const base: RaffleConfig = {
    id: uid('raffle'),
    clubName: 'Club Social y Deportivo 12 de Octubre',
    title: 'Gran Rifa Anual Agro-Deportiva',
    status: 'ACTIVE',
    totalDigits: 4,
    numbersPerTicket: 2,
    totalTickets: 1000,
    ticketPrice: 25_000,
    installmentsCount: 4,
    installmentValue: 6_250,
    cashPaymentDeadline: addDaysISO(25),
    drawDate: addDaysISO(45),
    prizes: DEFAULT_PRIZES.map((prize) => ({ ...prize })),
    cashBonusConfig: { ...DEFAULT_CASH_BONUS },
    maxBetPerNumberAlert: 10_000,
    installmentIntervalDays: 30,
    numberSeed: 12062026,
    createdAt: now,
    updatedAt: now,
  }
  const merged = { ...base, ...overrides }
  merged.installmentValue =
    overrides.installmentValue ?? merged.ticketPrice / Math.max(1, merged.installmentsCount)
  return merged
}

export function createEmptySnapshot(config: RaffleConfig = makeConfig()): RaffleSnapshot {
  return {
    version: 1,
    config,
    sellers: [],
    tickets: buildInventory(config),
    ledger: [],
  }
}

// ---------------------------------------------------------------------------
// Datos de prueba
// ---------------------------------------------------------------------------

const BUYER_NAMES = [
  'Juan Carlos Pérez',
  'María Esther Gómez',
  'Roberto Díaz',
  'Silvana Fernández',
  'Héctor Ruiz',
  'Ana María Ledesma',
  'Luis Alberto Benítez',
  'Carolina Sosa',
  'Miguel Ángel Torres',
  'Graciela Molina',
  'Diego Armando Ríos',
  'Lucía Herrera',
  'Sergio Ramírez',
  'Andrea Quiroga',
  'Oscar Medina',
  'Verónica Castro',
  'Pablo Ezequiel Ayala',
  'Mónica Bustos',
  'Ramón Vera',
  'Florencia Aguirre',
  'Gustavo Pereyra',
  'Nélida Acosta',
  'Jorge Luis Figueroa',
  'Daniela Rojas',
  'Rubén Darío Luna',
  'Paola Villalba',
  'Marcelo Aranda',
  'Claudia Giménez',
  'Norberto Cáceres',
  'Vanina Ferreyra',
  'Alejandro Ponce',
  'Roxana Basualdo',
  'Fabián Escobar',
  'Silvia Mabel Ortiz',
  'Enrique Villagra',
  'Mariela Ibáñez',
  'Ítalo Correa',
  'Sandra Ríos',
  'Walter Domínguez',
  'Liliana Bravo',
]

const PHONE = (index: number) => `3884${String(100000 + index * 137).slice(0, 6)}`

const DEMO_SELLERS: Seller[] = [
  {
    id: 'seller_cd',
    name: 'Comisión Directiva',
    phone: '3884 400101',
    commissionPercentage: 0,
    assignedTicketRange: { from: 1, to: 250 },
  },
  {
    id: 'seller_futbol',
    name: 'Subcomisión Fútbol',
    phone: '3884 400102',
    commissionPercentage: 10,
    assignedTicketRange: { from: 251, to: 500 },
  },
  {
    id: 'seller_hockey',
    name: 'Subcomisión Hockey',
    phone: '3884 400103',
    commissionPercentage: 10,
    assignedTicketRange: { from: 501, to: 750 },
  },
  {
    id: 'seller_colaboradores',
    name: 'Colaboradores',
    phone: '3884 400104',
    commissionPercentage: 5,
    assignedTicketRange: { from: 751, to: 1000 },
  },
]

function buyer(index: number): Buyer {
  const name = BUYER_NAMES[index % BUYER_NAMES.length]
  return {
    fullName: name,
    phone: PHONE(index),
    dni: String(28_000_000 + index * 83_117),
    address: `Calle ${100 + index} N° ${450 + index}, Perico, Jujuy`,
  }
}

function history(type: Ticket['historyLog'][number]['type'], message: string, daysAgo: number) {
  return {
    id: uid('hist'),
    date: addDaysISO(-daysAgo),
    type,
    message,
  }
}

function payment(
  installmentNumber: number,
  amount: number,
  method: PaymentMethod,
  daysAgo: number,
  notes?: string,
): Payment {
  return {
    id: uid('pay'),
    installmentNumber,
    amount,
    date: addDaysISO(-daysAgo),
    method,
    notes,
  }
}

const METHOD_LABELS: Record<PaymentMethod, string> = {
  CASH: 'Efectivo',
  TRANSFER: 'Transferencia',
  CARD: 'Tarjeta',
  MERCADO_PAGO: 'Mercado Pago',
  OTHER: 'Otro',
}

let demoMethodCursor = 0
function nextMethod(): PaymentMethod {
  const methods: PaymentMethod[] = ['CASH', 'TRANSFER', 'MERCADO_PAGO', 'CASH']
  demoMethodCursor += 1
  return methods[demoMethodCursor % methods.length]
}

export function createDemoSnapshot(): RaffleSnapshot {
  demoMethodCursor = 0
  const config = makeConfig({ totalTickets: 1000, numberSeed: 20260612 })
  const tickets = buildInventory(config)
  const byNumber = new Map(tickets.map((ticket) => [ticket.ticketNumber, ticket]))
  const touch = (ticketNumber: number): Ticket => byNumber.get(ticketNumber)!

  const sellersById = new Map(DEMO_SELLERS.map((seller) => [seller.id, seller]))
  const sellerForTicket = (ticketNumber: number): Seller =>
    DEMO_SELLERS.find(
      (seller) =>
        ticketNumber >= seller.assignedTicketRange.from &&
        ticketNumber <= seller.assignedTicketRange.to,
    ) ?? DEMO_SELLERS[0]

  const planTicket = (
    ticketNumber: number,
    buyerIndex: number,
    mode: 'cash' | 'installments',
    soldDaysAgo: number,
  ): Ticket => {
    const ticket = touch(ticketNumber)
    const seller = sellerForTicket(ticketNumber)
    ticket.sellerId = seller.id
    ticket.buyer = buyer(buyerIndex)
    ticket.paymentPlan = mode === 'cash' ? 'CASH' : 'INSTALLMENTS'
    ticket.soldAt = addDaysISO(-soldDaysAgo)
    ticket.status = 'IN_PROGRESS'
    ticket.historyLog.push(
      history(
        'SOLD',
        `Vendida a ${ticket.buyer.fullName} por ${seller.name} (${mode === 'cash' ? 'contado' : 'cuotas'}).`,
        soldDaysAgo,
      ),
    )
    return ticket
  }

  const addPayments = (
    ticket: Ticket,
    count: number,
    method: PaymentMethod,
    startDaysAgo: number,
  ) => {
    for (let i = 1; i <= count; i += 1) {
      const paid = payment(i, config.installmentValue, method, startDaysAgo - (i - 1) * 25)
      ticket.payments.push(paid)
      ticket.totalPaid += paid.amount
      ticket.historyLog.push(
        history(
          'PAYMENT',
          `Cuota ${i}/${config.installmentsCount} cobrada: $${paid.amount.toLocaleString('es-AR')} (${METHOD_LABELS[method]}).`,
          startDaysAgo - (i - 1) * 25,
        ),
      )
    }
  }

  const finalizeFull = (ticket: Ticket) => {
    if (ticket.totalPaid >= config.ticketPrice - 0.01) {
      ticket.status = 'PAID_FULL'
      ticket.historyLog.push(history('PAID_FULL', 'Boleta paga en su totalidad. Entra en cobertura.', 2))
    }
  }

  // 1) 9 boletas de contado, pagas y elegibles al Bono Auto.
  for (let i = 0; i < 9; i += 1) {
    const ticket = planTicket(1 + i, i, 'cash', 20 + i * 2)
    const paid = payment(1, config.ticketPrice, nextMethod(), 18 + i * 2, 'Pago contado')
    ticket.payments = [paid]
    ticket.totalPaid = paid.amount
    ticket.isEligibleForCashBonus = true
    // Duplicamos adrede algunas terminaciones de 2 cifras para probar el agrupador.
    const stage1Choices = ['28', '28', '45', '45', '45', '07', '13', '64', '90']
    const stage2Choices = ['1428', '6428', '2545', '8745', '1045', '3307', '9013', '2864', '1190']
    ticket.cashBonusSelection = {
      stage1Number2Digits: stage1Choices[i],
      stage2Number4Digits: stage2Choices[i],
    }
    ticket.historyLog.push(
      history(
        'CASH_BONUS',
        `Bono Contado cargado: ${stage1Choices[i]} (Vespertina) y ${stage2Choices[i]} (Nocturna).`,
        18 + i * 2,
      ),
    )
    finalizeFull(ticket)
  }

  // 2) 11 boletas en cuotas, ya completas.
  for (let i = 0; i < 11; i += 1) {
    const ticket = planTicket(10 + i, 9 + i, 'installments', 110 + i * 3)
    addPayments(ticket, config.installmentsCount, nextMethod(), 105 + i * 3)
    finalizeFull(ticket)
  }

  // 3) 14 boletas en curso (5 con cuotas vencidas para probar el corte por mora).
  for (let i = 0; i < 14; i += 1) {
    const overdue = i < 5
    const soldDaysAgo = overdue ? 95 + i * 5 : 20 + i * 4
    const ticket = planTicket(21 + i, 20 + i, 'installments', soldDaysAgo)
    const paidCount = overdue ? 1 : i % 3 === 0 ? 2 : 1
    addPayments(ticket, paidCount, nextMethod(), soldDaysAgo - 2)
    if (overdue) {
      ticket.historyLog.push(
        history('NOTE', 'Cuota vencida impaga: pendiente de corte por mora.', 5),
      )
    }
  }

  // 4) 4 boletas caídas por mora, con dinero parcial cobrado.
  for (let i = 0; i < 4; i += 1) {
    const ticket = planTicket(35 + i, 34 + i, 'installments', 140 + i * 4)
    addPayments(ticket, 1 + (i % 2), 'CASH', 135 + i * 4)
    ticket.status = 'DEFAULTED'
    ticket.historyLog.push(
      history(
        'DEFAULTED',
        'Dado de baja por falta de pago de la cuota 2. Números retenidos hasta su liberación.',
        8 + i,
      ),
    )
  }

  // 5) 4 devoluciones de vendedores.
  for (let i = 0; i < 4; i += 1) {
    const ticket = touch(39 + i)
    const seller = sellerForTicket(39 + i)
    ticket.sellerId = seller.id
    ticket.status = 'RETURNED'
    ticket.paymentPlan = 'INSTALLMENTS'
    ticket.historyLog.push(
      history('RETURNED', `Devuelta por ${seller.name}. Pendiente de revisión y liberación.`, 6 + i),
    )
  }

  // 6) 2 reservadas.
  for (let i = 0; i < 2; i += 1) {
    const ticket = planTicket(43 + i, 38 + i, 'installments', 3 + i)
    ticket.status = 'RESERVED'
    ticket.historyLog.push(history('NOTE', 'Reservada con seña acordada, sin pago registrado aún.', 3 + i))
  }

  // 7) 6 boletas en poder de vendedores, listas para vender.
  for (let i = 0; i < 6; i += 1) {
    const ticket = touch(45 + i)
    ticket.sellerId = sellersById.get(DEMO_SELLERS[i % DEMO_SELLERS.length].id)!.id
    ticket.historyLog.push(
      history(
        'ASSIGNED',
        `Entregada a ${DEMO_SELLERS[i % DEMO_SELLERS.length].name} para venta.`,
        15 + i,
      ),
    )
  }

  // Boletas ya liberadas tras una caída anterior: negro contable en mora.
  const ledger: ExtraordinaryIncomeEntry[] = [
    {
      id: uid('mora'),
      ticketNumber: 903,
      buyerName: 'Raúl Alberto Paz',
      amount: 12_500,
      date: addDaysISO(-32),
      reason: 'DEFAULT',
      note: 'Cobrado 2 cuotas; boleta caída y número liberado.',
    },
    {
      id: uid('mora'),
      ticketNumber: 904,
      buyerName: 'Estela Maris Toledo',
      amount: 6_250,
      date: addDaysISO(-21),
      reason: 'DEFAULT',
      note: 'Cobrada 1 cuota; boleta caída y número liberado.',
    },
    {
      id: uid('ret'),
      ticketNumber: 905,
      buyerName: 'Comprador desistió',
      amount: 6_250,
      date: addDaysISO(-11),
      reason: 'RETURN',
      note: 'Retenido por devolución voluntaria.',
    },
  ]

  const assignedTotal = [
    ...tickets.filter((ticket) => ticket.status !== 'AVAILABLE' || ticket.sellerId),
  ].length
  void assignedTotal

  return {
    version: 1,
    config,
    sellers: DEMO_SELLERS.map((seller) => ({ ...seller, assignedTicketRange: { ...seller.assignedTicketRange } })),
    tickets,
    ledger,
  }
}

export function nextTicketNumberFor(tickets: Ticket[]): number {
  const used = new Set(tickets.map((ticket) => ticket.ticketNumber))
  for (let i = 1; i <= tickets.length; i += 1) {
    if (!used.has(i)) return i
  }
  return tickets.length + 1
}
