import type { RaffleConfig, Seller, Ticket } from './types'

export interface SellerStats {
  seller: Seller
  assigned: number
  available: number
  reserved: number
  sold: number
  paid: number
  collected: number
  pending: number
  commissionAmount: number
  returnedCount: number
}

export function computeSellerStats(
  config: RaffleConfig,
  sellers: Seller[],
  tickets: Ticket[],
): SellerStats[] {
  return sellers.map((seller) => {
    const own = tickets.filter((ticket) => ticket.sellerId === seller.id)
    const available = own.filter((ticket) => ticket.status === 'AVAILABLE').length
    const reserved = own.filter((ticket) => ticket.status === 'RESERVED').length
    const paid = own.filter((ticket) => ticket.status === 'PAID_FULL').length
    const sold = own.filter((ticket) =>
      ['PAID_FULL', 'IN_PROGRESS', 'DEFAULTED', 'SUSPENDED', 'RESERVED', 'WINNER_EXEMPT'].includes(
        ticket.status,
      ),
    ).length
    const returnedCount = own.filter((ticket) => ticket.status === 'RETURNED').length
    const collected = own.reduce((sum, ticket) => sum + ticket.totalPaid, 0)
    const pending = own.reduce(
      (sum, ticket) =>
        ticket.status === 'IN_PROGRESS' || ticket.status === 'RESERVED'
          ? sum + Math.max(0, config.ticketPrice - ticket.totalPaid)
          : sum,
      0,
    )
    return {
      seller,
      assigned: own.length,
      available,
      reserved,
      sold,
      paid,
      collected,
      pending,
      returnedCount,
      commissionAmount: collected * (seller.commissionPercentage / 100),
    }
  })
}

export function sellerForTicket(sellers: Seller[], ticket: Ticket): Seller | null {
  return sellers.find((seller) => seller.id === ticket.sellerId) ?? null
}
