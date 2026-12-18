import type { PaymentMethod, PaymentPlan, RaffleStatus, TicketStatus } from './types'

export const TICKET_STATUS_LABELS: Record<TicketStatus, string> = {
  AVAILABLE: 'Disponible',
  RESERVED: 'Reservada',
  IN_PROGRESS: 'En cuotas',
  PAID_FULL: 'Paga total',
  WINNER_EXEMPT: 'Ganadora bonificada',
  DEFAULTED: 'Caída',
  SUSPENDED: 'Suspendida',
  RETURNED: 'Devuelta',
}

export const TICKET_STATUS_DESCRIPTIONS: Record<TicketStatus, string> = {
  AVAILABLE: 'Sin vender o liberada para reventa.',
  RESERVED: 'Apartada con seña o reserva verbal.',
  IN_PROGRESS: 'Vendida con plan de cuotas en curso.',
  PAID_FULL: 'Cobrada al 100%: cumple la condición de pago total.',
  WINNER_EXEMPT: 'Ganó un sorteo mensual: cuotas restantes bonificadas; sigue participando según su condición.',
  DEFAULTED: 'Dada de baja por cuotas vencidas: excluida de los cálculos.',
  SUSPENDED: 'Suspendida temporalmente por mora: excluida de los cálculos hasta reactivarla.',
  RETURNED: 'Devuelta por el vendedor: pendiente de liberar.',
}

export const TICKET_STATUS_STYLES: Record<TicketStatus, string> = {
  AVAILABLE: 'bg-sky-50 text-sky-700 ring-sky-200',
  RESERVED: 'bg-violet-50 text-violet-700 ring-violet-200',
  IN_PROGRESS: 'bg-amber-50 text-amber-800 ring-amber-200',
  PAID_FULL: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  WINNER_EXEMPT: 'bg-teal-50 text-teal-700 ring-teal-200',
  DEFAULTED: 'bg-rose-50 text-rose-700 ring-rose-200',
  SUSPENDED: 'bg-orange-50 text-orange-700 ring-orange-200',
  RETURNED: 'bg-orange-50 text-orange-700 ring-orange-200',
}

export const TICKET_STATUS_DOTS: Record<TicketStatus, string> = {
  AVAILABLE: 'bg-sky-500',
  RESERVED: 'bg-violet-500',
  IN_PROGRESS: 'bg-amber-500',
  PAID_FULL: 'bg-emerald-500',
  WINNER_EXEMPT: 'bg-teal-500',
  DEFAULTED: 'bg-rose-500',
  SUSPENDED: 'bg-orange-500',
  RETURNED: 'bg-orange-500',
}

export const PAYMENT_PLAN_LABELS: Record<PaymentPlan, string> = {
  CASH: 'Contado',
  INSTALLMENTS: 'Cuotas',
}

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  CASH: 'Efectivo',
  TRANSFER: 'Transferencia',
  CARD: 'Tarjeta',
  MERCADO_PAGO: 'Mercado Pago',
  OTHER: 'Otro',
}

export const RAFFLE_STATUS_LABELS: Record<RaffleStatus, string> = {
  DRAFT: 'Borrador',
  ACTIVE: 'Activa',
  CLOSED: 'Cerrada',
  FINISHED: 'Finalizada',
}

export const RAFFLE_STATUS_STYLES: Record<RaffleStatus, string> = {
  DRAFT: 'bg-slate-100 text-slate-600 ring-slate-200',
  ACTIVE: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  CLOSED: 'bg-amber-50 text-amber-700 ring-amber-200',
  FINISHED: 'bg-slate-800 text-white ring-slate-700',
}

export const HISTORY_TYPE_LABELS: Record<string, string> = {
  CREATED: 'Creación',
  ASSIGNED: 'Asignación',
  SOLD: 'Venta',
  PAYMENT: 'Cobro',
  PAID_FULL: 'Pago total',
  CASH_BONUS: 'Bono Contado',
  RETURNED: 'Devolución',
  DEFAULTED: 'Baja por mora',
  SUSPENDED: 'Suspensión',
  REACTIVATED: 'Reactivación',
  CANCELLED: 'Baja',
  RELEASED: 'Liberación',
  NOTE: 'Nota',
}
