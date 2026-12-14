import type { TicketStatus } from '../domain/types'
import { TICKET_STATUS_DOTS, TICKET_STATUS_LABELS, TICKET_STATUS_STYLES } from '../domain/labels'
import { Badge } from './ui'

export function TicketStatusBadge({ status }: { status: TicketStatus }) {
  return (
    <Badge className={TICKET_STATUS_STYLES[status]} dot={TICKET_STATUS_DOTS[status]}>
      {TICKET_STATUS_LABELS[status]}
    </Badge>
  )
}
