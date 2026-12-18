import { useMemo, useState } from 'react'
import {
  AlertTriangle,
  BadgeCheck,
  Banknote,
  HandCoins,
  History,
  Loader2,
  Receipt,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  TicketX,
  UserRound,
} from 'lucide-react'
import { useAppStore } from '../store/useAppStore'
import type { PaymentMethod, PaymentPlan } from '../domain/types'
import { formatARS, formatDate, formatDateTime } from '../domain/format'
import { ticketLabel } from '../domain/inventory'
import { getInstallmentStatus } from '../domain/validation'
import {
  HISTORY_TYPE_LABELS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_PLAN_LABELS,
} from '../domain/labels'
import { TicketStatusBadge } from './TicketStatusBadge'
import { ConfirmDialog } from './ConfirmDialog'
import {
  Alert,
  Badge,
  Button,
  Field,
  Input,
  Modal,
  ProgressBar,
  SegmentedControl,
  Select,
  Toggle,
  cn,
} from './ui'

type ConfirmAction = 'suspend' | 'reactivate' | 'cancel'

export function TicketModal({
  ticketNumber,
  onClose,
}: {
  ticketNumber: number
  onClose: () => void
}) {
  const config = useAppStore((state) => state.config)!
  const sellers = useAppStore((state) => state.sellers)
  const ticket = useAppStore((state) =>
    state.tickets.find((item) => item.ticketNumber === ticketNumber),
  )
  const suspendTicket = useAppStore((state) => state.suspendTicket)
  const reactivateTicket = useAppStore((state) => state.reactivateTicket)
  const cancelTicket = useAppStore((state) => state.cancelTicket)

  const [confirm, setConfirm] = useState<ConfirmAction | null>(null)

  const seller = sellers.find((item) => item.id === ticket?.sellerId) ?? null
  const installment = useMemo(
    () => (ticket ? getInstallmentStatus(config, ticket) : null),
    [config, ticket],
  )

  if (!ticket) return null

  const remaining = Math.max(0, config.ticketPrice - ticket.totalPaid)
  const sold = Boolean(ticket.buyer)
  const isSuspended = ticket.status === 'SUSPENDED'
  const isDefaulted = ticket.status === 'DEFAULTED'
  const isLocked = isSuspended || isDefaulted
  const canSell =
    ['AVAILABLE', 'RETURNED'].includes(ticket.status) || (!sold && ticket.status === 'RESERVED')
  const isActiveSold = ['RESERVED', 'IN_PROGRESS', 'PAID_FULL', 'WINNER_EXEMPT'].includes(
    ticket.status,
  )

  return (
    <>
      <Modal
        open
        onClose={onClose}
        size="xl"
        title={`Boleta ${ticketLabel(ticket.ticketNumber, config)}`}
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            <TicketStatusBadge status={ticket.status} />
            <span className="tabular-nums text-slate-400">
              {ticket.assignedNumbers.join(' · ')}
            </span>
          </span>
        }
      >
        <div className="grid gap-5 lg:grid-cols-[1.55fr_1fr]">
          <div className="space-y-4">
            {canSell && (
              <SellForm ticketNumber={ticket.ticketNumber} currentSellerId={ticket.sellerId} />
            )}

            {sold && (
              <>
                <div className="rounded-2xl bg-slate-50 p-4 ring-1 ring-inset ring-slate-100">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-pitch-700 ring-1 ring-inset ring-slate-200">
                        <UserRound className="h-5 w-5" />
                      </span>
                      <div>
                        <p className="text-sm font-semibold text-slate-900">
                          {ticket.buyer?.fullName}
                        </p>
                        <p className="text-xs text-slate-500">
                          {ticket.buyer?.phone}
                          {ticket.buyer?.dni ? ` · DNI ${ticket.buyer.dni}` : ''}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-400">
                          {seller ? `Vendedor: ${seller.name}` : 'Venta directa en secretaría'}
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                        Plan
                      </p>
                      <p className="text-sm font-semibold text-slate-800">
                        {ticket.paymentPlan ? PAYMENT_PLAN_LABELS[ticket.paymentPlan] : '—'}
                      </p>
                      {ticket.soldAt && (
                        <p className="text-[10px] text-slate-400">
                          Vendida {formatDate(ticket.soldAt)}
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl bg-white p-4 ring-1 ring-inset ring-slate-200">
                  <div className="flex items-end justify-between">
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                        Cobrado
                      </p>
                      <p className="font-display text-xl font-bold text-slate-900">
                        {formatARS(ticket.totalPaid)}
                        <span className="ml-1 text-xs font-medium text-slate-400">
                          de {formatARS(config.ticketPrice)}
                        </span>
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                        Saldo
                      </p>
                      <p
                        className={cn(
                          'text-sm font-bold',
                          remaining > 0 ? 'text-amber-600' : 'text-emerald-600',
                        )}
                      >
                        {remaining > 0 ? formatARS(remaining) : 'Sin saldo'}
                      </p>
                    </div>
                  </div>
                  <ProgressBar
                    value={ticket.totalPaid}
                    max={config.ticketPrice}
                    className="mt-2.5"
                    barClassName={remaining > 0 ? 'bg-amber-500' : 'bg-emerald-500'}
                  />
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                    <span>
                      {ticket.paymentPlan === 'CASH'
                        ? `Contado · ${ticket.payments.length === 1 ? '1 pago registrado' : `${ticket.payments.length} pagos registrados`}`
                        : `${ticket.payments.length} de ${config.installmentsCount} cuotas`}
                    </span>
                    {installment?.nextDueDate &&
                      !isLocked &&
                      ticket.status !== 'PAID_FULL' &&
                      ticket.status !== 'WINNER_EXEMPT' && (
                        <span className={installment.isOverdue ? 'font-semibold text-rose-600' : ''}>
                          Próximo vencimiento {formatDate(installment.nextDueDate)}
                        </span>
                      )}
                  </div>
                  {installment && installment.isOverdue && (
                    <div className="mt-3 flex items-center gap-2 rounded-lg bg-rose-50 px-3 py-2 text-[11px] font-medium text-rose-700">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      {installment.overdueCount} cuota(s) vencida(s) por{' '}
                      {formatARS(installment.overdueAmount)}.
                    </div>
                  )}

                  {ticket.payments.length > 0 && (
                    <div className="mt-3 space-y-1.5 border-t border-slate-100 pt-3">
                      {ticket.payments.map((payment) => (
                        <div
                          key={payment.id}
                          className="flex items-center justify-between text-[11px] text-slate-500"
                        >
                          <span className="flex items-center gap-1.5">
                            <Receipt className="h-3 w-3 text-slate-400" />
                            {ticket.paymentPlan === 'CASH' ? 'Pago' : `Cuota ${payment.installmentNumber}`}{' '}
                            · {PAYMENT_METHOD_LABELS[payment.method]}
                            {payment.notes ? ` · ${payment.notes}` : ''}
                          </span>
                          <span className="tabular-nums">
                            {formatARS(payment.amount)} · {formatDate(payment.date)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {(ticket.status === 'IN_PROGRESS' || ticket.status === 'RESERVED') && (
                  <>
                    <PaymentForm ticketNumber={ticket.ticketNumber} remaining={remaining} />
                    <CashPaymentForm ticketNumber={ticket.ticketNumber} remaining={remaining} />
                  </>
                )}

                {isSuspended && (
                  <Alert tone="warning" title="Boleta suspendida por mora">
                    Está excluida de los cálculos de agencia hasta que la reactives.{' '}
                    {ticket.totalPaid > 0
                      ? `Si la das de baja, se retienen ${formatARS(ticket.totalPaid)} como ingreso extraordinario por mora y los números vuelven a estar disponibles.`
                      : 'Si la das de baja, los números vuelven a estar disponibles.'}
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button variant="primary" size="sm" onClick={() => setConfirm('reactivate')}>
                        <RotateCcw className="h-3.5 w-3.5" />
                        Reactivar boleta
                      </Button>
                      <Button variant="danger" size="sm" onClick={() => setConfirm('cancel')}>
                        <TicketX className="h-3.5 w-3.5" />
                        Dar de baja
                      </Button>
                    </div>
                  </Alert>
                )}

                {isDefaulted && (
                  <Alert tone="danger" title="Boleta dada de baja por mora">
                    No participa de ningún premio ni de la cobertura de agencia. Podés reactivarla o
                    liberar definitivamente sus números.
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button variant="primary" size="sm" onClick={() => setConfirm('reactivate')}>
                        <RotateCcw className="h-3.5 w-3.5" />
                        Reactivar boleta
                      </Button>
                      <Button variant="danger" size="sm" onClick={() => setConfirm('cancel')}>
                        <TicketX className="h-3.5 w-3.5" />
                        Dar de baja y liberar números
                      </Button>
                    </div>
                  </Alert>
                )}

                {ticket.status === 'WINNER_EXEMPT' && (
                  <Alert tone="success" title="Ganadora bonificada">
                    Sus cuotas restantes quedaron exentas y sigue participando de los premios según
                    su condición de pago.
                  </Alert>
                )}

                {(ticket.status === 'PAID_FULL' || ticket.status === 'WINNER_EXEMPT') && (
                  <div className="rounded-2xl bg-emerald-50/60 p-4 ring-1 ring-inset ring-emerald-200">
                    <div className="flex items-start gap-2.5">
                      <BadgeCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-emerald-900">
                          Pago total — participa según la condición de cada premio
                        </p>
                        <p className="mt-0.5 text-xs text-emerald-800/80">
                          Sus {ticket.assignedNumbers.length} números se incluyen en la jugada de los
                          premios con condición Todos, Cuota al día, Pago total y, si corresponde,
                          Bono Contado.
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 border-t border-emerald-200/70 pt-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-emerald-900/70">
                          <Sparkles className="h-3.5 w-3.5" />
                          Premios con condición Bono Contado
                        </p>
                        {ticket.isEligibleForCashBonus ? (
                          <Badge className="bg-emerald-100 text-emerald-800 ring-emerald-200">
                            Elegible
                          </Badge>
                        ) : (
                          <Badge className="bg-slate-100 text-slate-600 ring-slate-200">
                            No elegible
                          </Badge>
                        )}
                      </div>
                      <p className="mt-2 text-[11px] leading-relaxed text-emerald-800/80">
                        {ticket.isEligibleForCashBonus
                          ? 'Habilitada por pago contado en efectivo dentro del plazo. Entra en los premios con condición Bono Contado.'
                          : `No aplica: solo alcanza a boletas pagas en efectivo antes del ${formatDate(
                              config.cashPaymentDeadline,
                            )}.`}
                      </p>
                    </div>
                  </div>
                )}
              </>
            )}

            {!sold && ticket.status === 'RETURNED' && (
              <Alert tone="warning" title="Boleta devuelta por el vendedor">
                Números retenidos y listos para reventa. Vendela a un nuevo comprador o liberala.
                <div className="mt-3">
                  <Button variant="amber" size="sm" onClick={() => setConfirm('cancel')}>
                    <RotateCcw className="h-3.5 w-3.5" />
                    Liberar devolución
                  </Button>
                </div>
              </Alert>
            )}

            {isActiveSold && (
              <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-4">
                <Button variant="amber" size="sm" onClick={() => setConfirm('suspend')}>
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Suspender boleta
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-rose-600"
                  onClick={() => setConfirm('cancel')}
                >
                  <TicketX className="h-3.5 w-3.5" />
                  Dar de baja
                </Button>
              </div>
            )}
          </div>

          <div className="space-y-4">
            <div className="rounded-2xl bg-slate-50 p-4 ring-1 ring-inset ring-slate-100">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                Resumen
              </p>
              <dl className="mt-2.5 space-y-2 text-xs">
                <SummaryRow label="Números" value={ticket.assignedNumbers.join(' · ')} mono />
                <SummaryRow label="Precio" value={formatARS(config.ticketPrice)} />
                <SummaryRow label="Cobrado" value={formatARS(ticket.totalPaid)} />
                <SummaryRow label="Saldo" value={remaining > 0 ? formatARS(remaining) : '—'} />
                <SummaryRow label="Vendedor" value={seller?.name ?? 'Secretaría'} />
                {installment?.nextDueDate &&
                  !isLocked &&
                  ticket.status !== 'PAID_FULL' &&
                  ticket.status !== 'WINNER_EXEMPT' && (
                    <SummaryRow
                      label="Próx. cuota"
                      value={`${formatDate(installment.nextDueDate)}${
                        installment.isOverdue ? ' (vencida)' : ''
                      }`}
                    />
                  )}
              </dl>
              {isLocked && (
                <div className="mt-3 flex items-center gap-2 rounded-lg bg-white px-3 py-2 text-[11px] font-semibold text-rose-700 ring-1 ring-inset ring-rose-200">
                  <AlertTriangle className="h-4 w-4" />
                  Excluida de la cobertura de agencia
                </div>
              )}
              {!isLocked && ticket.status === 'PAID_FULL' && (
                <div className="mt-3 flex items-center gap-2 rounded-lg bg-white px-3 py-2 text-[11px] font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200">
                  <ShieldCheck className="h-4 w-4" />
                  Incluida en cobertura
                </div>
              )}
            </div>

            <div className="rounded-2xl bg-white p-4 ring-1 ring-inset ring-slate-200">
              <div className="flex items-center gap-2">
                <History className="h-4 w-4 text-slate-400" />
                <p className="text-xs font-semibold text-slate-800">Historial de auditoría</p>
                <span className="ml-auto text-[10px] text-slate-400">
                  {ticket.historyLog.length} eventos
                </span>
              </div>
              <div className="scroll-thin mt-3 max-h-80 space-y-3 overflow-y-auto pr-1">
                {[...ticket.historyLog].reverse().map((item) => (
                  <div key={item.id} className="relative pl-5">
                    <span
                      className={cn(
                        'absolute left-0 top-1 h-2 w-2 rounded-full',
                        item.type === 'PAID_FULL'
                          ? 'bg-emerald-500'
                          : item.type === 'PAYMENT' || item.type === 'CASH_BONUS'
                            ? 'bg-sky-500'
                            : item.type === 'DEFAULTED' || item.type === 'CANCELLED'
                              ? 'bg-rose-500'
                              : item.type === 'SUSPENDED' || item.type === 'REACTIVATED'
                                ? 'bg-orange-500'
                                : item.type === 'RETURNED' || item.type === 'RELEASED'
                                  ? 'bg-orange-500'
                                  : 'bg-slate-300',
                      )}
                    />
                    <span className="absolute left-[3px] top-3 h-full w-px bg-slate-100" />
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                      {HISTORY_TYPE_LABELS[item.type] ?? item.type} · {formatDateTime(item.date)}
                    </p>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-slate-600">
                      {item.message}
                    </p>
                  </div>
                ))}
                {ticket.historyLog.length === 0 && (
                  <p className="text-xs text-slate-400">Sin movimientos registrados.</p>
                )}
              </div>
            </div>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={confirm === 'suspend'}
        onClose={() => setConfirm(null)}
        title="Suspender boleta"
        description={`La boleta ${ticketLabel(
          ticket.ticketNumber,
          config,
        )} quedará suspendida y excluida de los cálculos de agencia. Podés reactivarla más adelante o darla de baja.`}
        confirmLabel="Suspender"
        tone="amber"
        onConfirm={async () => {
          await suspendTicket(ticket.ticketNumber)
        }}
      />

      <ConfirmDialog
        open={confirm === 'reactivate'}
        onClose={() => setConfirm(null)}
        title="Reactivar boleta"
        description={`La boleta ${ticketLabel(
          ticket.ticketNumber,
          config,
        )} vuelve a estar activa y participará según el estado de sus cuotas y la condición de cada premio.`}
        confirmLabel="Reactivar"
        tone="primary"
        onConfirm={async () => {
          await reactivateTicket(ticket.ticketNumber)
        }}
      />

      <ConfirmDialog
        open={confirm === 'cancel'}
        onClose={() => setConfirm(null)}
        title={
          ticket.status === 'RETURNED' && !ticket.buyer
            ? 'Liberar devolución'
            : 'Dar de baja la boleta'
        }
        description={
          ticket.status === 'RETURNED' && !ticket.buyer
            ? 'Los números vuelven a estar disponibles para reventa.'
            : `Se desvinculan comprador y vendedor y los números ${
                ticket.assignedNumbers.join(' y ')
              } vuelven a estar disponibles.${
                ticket.totalPaid > 0
                  ? ` El importe cobrado (${formatARS(
                      ticket.totalPaid,
                    )}) se retiene como ingreso extraordinario.`
                  : ''
              }`
        }
        confirmLabel={ticket.status === 'RETURNED' && !ticket.buyer ? 'Liberar' : 'Dar de baja'}
        tone={ticket.status === 'RETURNED' && !ticket.buyer ? 'amber' : 'danger'}
        onConfirm={async () => {
          await cancelTicket(ticket.ticketNumber)
        }}
      />
    </>
  )
}

function SummaryRow({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <dt className="shrink-0 text-slate-400">{label}</dt>
      <dd className={cn('text-right font-medium text-slate-800', mono && 'font-mono text-[11px]')}>
        {value}
      </dd>
    </div>
  )
}

function SellForm({
  ticketNumber,
  currentSellerId,
}: {
  ticketNumber: number
  currentSellerId: string | null
}) {
  const config = useAppStore((state) => state.config)!
  const sellers = useAppStore((state) => state.sellers)
  const sellTicket = useAppStore((state) => state.sellTicket)
  const notify = useAppStore((state) => state.notify)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [dni, setDni] = useState('')
  const [address, setAddress] = useState('')
  const [sellerId, setSellerId] = useState(currentSellerId ?? '')
  const [plan, setPlan] = useState<PaymentPlan>('INSTALLMENTS')
  const [method, setMethod] = useState<PaymentMethod>('CASH')
  const [collectNow, setCollectNow] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async () => {
    setBusy(true)
    setError(null)
    try {
      await sellTicket(ticketNumber, {
        buyer: { fullName: name, phone, dni: dni || undefined, address: address || undefined },
        sellerId: sellerId || null,
        plan,
        method,
        collectNow,
      })
      if (plan === 'CASH' && method === 'CASH') {
        const eligible = new Date() <= new Date(config.cashPaymentDeadline)
        notify(
          eligible
            ? 'Pago contado dentro de plazo: habilitada para premios con condición Bono Contado.'
            : 'Pago contado registrado fuera de la fecha límite de Bono Contado.',
          eligible ? 'success' : 'info',
        )
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo registrar la venta.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="rounded-2xl border border-pitch-200 bg-pitch-50/40 p-4">
      <div className="flex items-center gap-2">
        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-pitch-100 text-pitch-700">
          <HandCoins className="h-4 w-4" />
        </span>
        <div>
          <p className="text-sm font-semibold text-slate-900">Vender esta boleta</p>
          <p className="text-[11px] text-slate-500">
            {formatARS(config.ticketPrice)} · {config.numbersPerTicket} números
          </p>
        </div>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <Field label="Nombre y apellido" className="sm:col-span-2">
          <Input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Ej. María González"
          />
        </Field>
        <Field label="Teléfono">
          <Input
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            placeholder="3884 400000"
          />
        </Field>
        <Field label="DNI (opcional)">
          <Input
            value={dni}
            onChange={(event) => setDni(event.target.value)}
            placeholder="30.123.456"
          />
        </Field>
        <Field label="Domicilio (opcional)" className="sm:col-span-2">
          <Input
            value={address}
            onChange={(event) => setAddress(event.target.value)}
            placeholder="Calle y número"
          />
        </Field>
        <Field label="Vendedor">
          <Select value={sellerId} onChange={(event) => setSellerId(event.target.value)}>
            <option value="">Venta directa / secretaría</option>
            {sellers.map((seller) => (
              <option key={seller.id} value={seller.id}>
                {seller.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Forma de pago">
          <Select value={method} onChange={(event) => setMethod(event.target.value as PaymentMethod)}>
            {Object.entries(PAYMENT_METHOD_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      <div className="mt-3">
        <span className="label">Plan</span>
        <SegmentedControl
          value={plan}
          onChange={(value) => setPlan(value)}
          options={[
            { value: 'INSTALLMENTS', label: `${config.installmentsCount} cuotas` },
            { value: 'CASH', label: 'Contado' },
          ]}
        />
      </div>

      {plan === 'INSTALLMENTS' ? (
        <div className="mt-3">
          <Toggle
            checked={collectNow}
            onChange={setCollectNow}
            label="Cobrar primera cuota ahora"
            description={`${formatARS(config.installmentValue)} · saldo restante ${formatARS(
              Math.max(0, config.ticketPrice - config.installmentValue),
            )}`}
          />
        </div>
      ) : (
        <div className="mt-3 rounded-xl bg-white px-3.5 py-2.5 text-[11px] leading-relaxed text-slate-500 ring-1 ring-inset ring-slate-200">
          Se registra el pago total de {formatARS(config.ticketPrice)}. Si es en efectivo y estás
          dentro del plazo ({formatDate(config.cashPaymentDeadline)}), la boleta accede a premios con
          condición Bono Contado.
        </div>
      )}

      {error && (
        <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
          {error}
        </p>
      )}

      <div className="mt-3 flex justify-end">
        <Button onClick={submit} disabled={busy} size="md">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <BadgeCheck className="h-4 w-4" />}
          Registrar venta
        </Button>
      </div>
    </div>
  )
}

function PaymentForm({ ticketNumber, remaining }: { ticketNumber: number; remaining: number }) {
  const config = useAppStore((state) => state.config)!
  const registerPayment = useAppStore((state) => state.registerPayment)
  const [amount, setAmount] = useState(String(Math.min(config.installmentValue, remaining)))
  const [method, setMethod] = useState<PaymentMethod>('CASH')
  const [notes, setNotes] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (value?: number) => {
    setBusy(true)
    setError(null)
    try {
      await registerPayment(ticketNumber, value ?? Number(amount), method, notes || undefined)
      setNotes('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo registrar el cobro.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="rounded-2xl bg-white p-4 ring-1 ring-inset ring-slate-200">
      <div className="flex items-center gap-2">
        <Banknote className="h-4 w-4 text-slate-400" />
        <p className="text-xs font-semibold text-slate-800">Registrar cobro de cuota</p>
      </div>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <Field label="Importe">
          <Input
            type="number"
            min={1}
            max={remaining}
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
          />
        </Field>
        <Field label="Medio">
          <Select value={method} onChange={(event) => setMethod(event.target.value as PaymentMethod)}>
            {Object.entries(PAYMENT_METHOD_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Nota (opcional)" className="sm:col-span-2">
          <Input
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            placeholder="Ej. cuota 2 entregada en mano"
          />
        </Field>
      </div>
      {error && (
        <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
          {error}
        </p>
      )}
      <div className="mt-3 flex flex-wrap justify-between gap-2">
        <div className="flex gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setAmount(String(config.installmentValue))}
          >
            Cuota {formatARS(config.installmentValue)}
          </Button>
          <Button variant="secondary" size="sm" onClick={() => setAmount(String(remaining))}>
            Saldo {formatARS(remaining)}
          </Button>
        </div>
        <Button size="sm" onClick={() => submit()} disabled={busy}>
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Receipt className="h-3.5 w-3.5" />}
          Registrar cobro
        </Button>
      </div>
    </div>
  )
}

function CashPaymentForm({
  ticketNumber,
  remaining,
}: {
  ticketNumber: number
  remaining: number
}) {
  const config = useAppStore((state) => state.config)!
  const completeCashPayment = useAppStore((state) => state.completeCashPayment)
  const notify = useAppStore((state) => state.notify)
  const [open, setOpen] = useState(false)
  const [method, setMethod] = useState<PaymentMethod>('CASH')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async () => {
    setBusy(true)
    setError(null)
    try {
      const result = await completeCashPayment(ticketNumber, method)
      notify(
        result.eligible
          ? 'Pago contado completo: la boleta accede a premios con condición Bono Contado.'
          : 'Saldo cobrado. El pago no cumple la condición de Bono Contado (efectivo dentro del plazo).',
        result.eligible ? 'success' : 'info',
      )
      setOpen(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo completar el pago.')
    } finally {
      setBusy(false)
    }
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex w-full items-center justify-between rounded-2xl border border-dashed border-slate-300 bg-slate-50/60 px-4 py-3 text-left transition hover:bg-slate-50"
      >
        <span className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-pitch-700 ring-1 ring-inset ring-slate-200">
            <Sparkles className="h-4 w-4" />
          </span>
          <span>
            <span className="block text-xs font-semibold text-slate-800">
              Cobrar saldo total (contado)
            </span>
            <span className="block text-[11px] text-slate-500">
              Completa {formatARS(remaining)} y, si es en efectivo dentro del plazo, habilita Bono
              Contado.
            </span>
          </span>
        </span>
        <BadgeCheck className="h-4 w-4 text-pitch-600" />
      </button>
    )
  }

  return (
    <div className="rounded-2xl border border-pitch-200 bg-white p-4">
      <div className="flex items-center gap-2">
        <Sparkles className="h-4 w-4 text-pitch-600" />
        <p className="text-xs font-semibold text-slate-800">Completar pago total contado</p>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="ml-auto text-[11px] font-medium text-slate-400 hover:text-slate-600"
        >
          Cancelar
        </button>
      </div>
      <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
        Se cobran {formatARS(remaining)} y la boleta pasa a paga al 100%. Accede a premios con
        condición Bono Contado solo si el medio es efectivo y la fecha no supera el{' '}
        {formatDate(config.cashPaymentDeadline)}.
      </p>

      <div className="mt-3 flex flex-wrap items-end justify-between gap-2">
        <Field label="Medio de pago" className="w-40">
          <Select value={method} onChange={(event) => setMethod(event.target.value as PaymentMethod)}>
            {Object.entries(PAYMENT_METHOD_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
        <Button size="sm" onClick={submit} disabled={busy} className="mb-0.5">
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <BadgeCheck className="h-3.5 w-3.5" />}
          Confirmar pago total
        </Button>
      </div>
      {error && (
        <p className="mt-2 rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
          {error}
        </p>
      )}
    </div>
  )
}
