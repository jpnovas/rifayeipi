import { useMemo, useState } from 'react'
import {
  HandCoins,
  Loader2,
  PackagePlus,
  Pencil,
  Percent,
  Phone,
  Plus,
  RotateCcw,
  Trash2,
  Users,
  Wallet,
} from 'lucide-react'
import { useAppStore } from '../store/useAppStore'
import type { Seller } from '../domain/types'
import { computeSellerStats } from '../domain/stats'
import { formatARS, formatNumber, formatPercent, initials } from '../domain/format'
import { exportCollectionExcel } from '../exporters/excel'
import {
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  Field,
  Input,
  Modal,
  ProgressBar,
  cn,
} from '../components/ui'
import { PageHeader } from '../components/PageHeader'
import { KpiCard } from '../components/KpiCard'
import { AssignTicketsModal } from '../components/AssignTicketsModal'
import { ConfirmDialog } from '../components/ConfirmDialog'

export function SellersPage() {
  const config = useAppStore((state) => state.config)!
  const sellers = useAppStore((state) => state.sellers)
  const tickets = useAppStore((state) => state.tickets)
  const ledger = useAppStore((state) => state.ledger)
  const unassign = useAppStore((state) => state.unassignAvailableFromSeller)
  const removeSeller = useAppStore((state) => state.removeSeller)
  const notify = useAppStore((state) => state.notify)

  const [editor, setEditor] = useState<Seller | 'new' | null>(null)
  const [assignSeller, setAssignSeller] = useState<string | null>(null)
  const [assignOpen, setAssignOpen] = useState(false)
  const [claimSeller, setClaimSeller] = useState<Seller | null>(null)
  const [deleteSeller, setDeleteSeller] = useState<Seller | null>(null)

  const stats = useMemo(
    () => computeSellerStats(config, sellers, tickets).sort((a, b) => b.collected - a.collected),
    [config, sellers, tickets],
  )
  const totals = useMemo(
    () =>
      stats.reduce(
        (accumulator, item) => ({
          collected: accumulator.collected + item.collected,
          pending: accumulator.pending + item.pending,
          commission: accumulator.commission + item.commissionAmount,
          available: accumulator.available + item.available,
          sold: accumulator.sold + item.sold,
        }),
        { collected: 0, pending: 0, commission: 0, available: 0, sold: 0 },
      ),
    [stats],
  )

  return (
    <div>
      <PageHeader
        eyebrow="Red de venta"
        title="Vendedores y rendiciones"
        description="Controlá qué talonarios tiene cada subcomisión, cuánto rindió y qué boletas debe devolver."
        actions={
          <>
            <Button variant="secondary" onClick={() => exportCollectionExcel(config, sellers, tickets, ledger)}>
              Exportar rendición
            </Button>
            <Button
              onClick={() => {
                setAssignSeller(sellers[0]?.id ?? null)
                setAssignOpen(true)
              }}
              disabled={sellers.length === 0}
            >
              <PackagePlus className="h-4 w-4" />
              Asignar talonario
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard
          label="Recaudado por vendedores"
          value={formatARS(totals.collected)}
          hint={`${totals.sold} boletas vendidas`}
          icon={Wallet}
          tone="green"
        />
        <KpiCard
          label="Pendiente de cobro"
          value={formatARS(totals.pending)}
          hint="Cuotas y reservas en curso"
          icon={HandCoins}
          tone="amber"
        />
        <KpiCard
          label="Comisiones estimadas"
          value={formatARS(totals.commission)}
          hint="Calculadas sobre lo efectivamente cobrado"
          icon={Percent}
          tone="violet"
        />
        <KpiCard
          label="En poder de vendedores"
          value={formatNumber(totals.available)}
          hint="Boletas disponibles para reclamar"
          icon={Users}
          tone="blue"
        />
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {sellers.length === 0 && (
          <Card className="sm:col-span-2">
            <EmptyState
              icon={Users}
              title="Todavía no hay vendedores"
              description="Agregá comisiones, subcomisiones o colaboradores y asignales un rango de talonario."
              action={
                <Button onClick={() => setEditor('new')}>
                  <Plus className="h-4 w-4" />
                  Agregar vendedor
                </Button>
              }
            />
          </Card>
        )}
        {stats.map((item) => {
          const seller = item.seller
          const soldPercent = item.assigned > 0 ? item.sold / item.assigned : 0
          return (
            <Card key={seller.id} className="overflow-hidden">
              <div className="flex items-start justify-between gap-3 border-b border-slate-100 p-4">
                <div className="flex min-w-0 items-start gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-pitch-50 text-xs font-bold text-pitch-800 ring-1 ring-inset ring-pitch-100">
                    {initials(seller.name)}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">{seller.name}</p>
                    <p className="flex items-center gap-1 text-[11px] text-slate-500">
                      <Phone className="h-3 w-3" />
                      {seller.phone || 'Sin teléfono'}
                    </p>
                    <p className="mt-1 text-[10px] font-medium uppercase tracking-wide text-slate-400">
                      Talonario {seller.assignedTicketRange.from}–{seller.assignedTicketRange.to}
                    </p>
                  </div>
                </div>
                <div className="flex flex-col items-end gap-1.5">
                  <Badge className="bg-violet-50 text-violet-700 ring-violet-200">
                    {seller.commissionPercentage}% comisión
                  </Badge>
                  <div className="flex gap-0.5">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => setEditor(seller)}
                      aria-label={`Editar ${seller.name}`}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      className="text-rose-500 hover:bg-rose-50"
                      onClick={() => setDeleteSeller(seller)}
                      aria-label={`Eliminar ${seller.name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </div>

              <div className="p-4">
                <div className="flex items-end justify-between">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                      Cobrado
                    </p>
                    <p className="font-display text-xl font-bold text-slate-900">
                      {formatARS(item.collected)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                      A rendir pendiente
                    </p>
                    <p className="text-sm font-semibold text-amber-600">{formatARS(item.pending)}</p>
                  </div>
                </div>

                <div className="mt-3">
                  <div className="mb-1 flex items-center justify-between text-[11px] text-slate-500">
                    <span>
                      {item.sold} vendidas de {item.assigned} asignadas
                    </span>
                    <span>{formatPercent(soldPercent, 0)}</span>
                  </div>
                  <ProgressBar value={item.sold} max={Math.max(1, item.assigned)} />
                </div>

                <div className="mt-3 grid grid-cols-4 gap-1.5 rounded-xl bg-slate-50 p-2 ring-1 ring-inset ring-slate-100">
                  <MiniStat label="Asign." value={item.assigned} />
                  <MiniStat label="Vend." value={item.sold} />
                  <MiniStat label="Pagas" value={item.paid} tone="green" />
                  <MiniStat label="Disp." value={item.available} tone="blue" />
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  <p className="text-[11px] text-slate-500">
                    Comisión:{' '}
                    <strong className="font-semibold text-slate-700">
                      {formatARS(item.commissionAmount)}
                    </strong>
                  </p>
                  <div className="flex gap-1.5">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setAssignSeller(seller.id)
                        setAssignOpen(true)
                      }}
                    >
                      <PackagePlus className="h-3.5 w-3.5" />
                      Asignar
                    </Button>
                    {item.available > 0 && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setClaimSeller(seller)}
                        title="Reclamar boletas disponibles"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Reclamar
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            </Card>
          )
        })}

        {sellers.length > 0 && (
          <button
            type="button"
            onClick={() => setEditor('new')}
            className="flex min-h-[220px] flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-200 bg-white/60 p-6 text-slate-400 transition hover:border-pitch-300 hover:bg-pitch-50/40 hover:text-pitch-700"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100">
              <Plus className="h-5 w-5" />
            </span>
            <span className="text-sm font-semibold">Agregar vendedor</span>
            <span className="max-w-[220px] text-center text-[11px]">
              Comisión directiva, subcomisión o colaborador externo.
            </span>
          </button>
        )}
      </div>

      {sellers.length > 0 && (
        <Card className="mt-4 overflow-hidden">
          <CardHeader
            title="Rendición consolidada"
            subtitle="Resumen para la reunión de comisión directiva"
            icon={HandCoins}
            actions={
              <Button
                variant="secondary"
                size="sm"
                onClick={() => exportCollectionExcel(config, sellers, tickets, ledger)}
              >
                Descargar Excel
              </Button>
            }
          />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse">
              <thead className="bg-slate-50/80">
                <tr>
                  <th className="table-th">Vendedor</th>
                  <th className="table-th text-center">Rango</th>
                  <th className="table-th text-center">Asignadas</th>
                  <th className="table-th text-center">Vendidas</th>
                  <th className="table-th text-center">Disponibles</th>
                  <th className="table-th text-right">Cobrado</th>
                  <th className="table-th text-right">Pendiente</th>
                  <th className="table-th text-right">Comisión</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {stats.map((item) => (
                  <tr key={item.seller.id} className="hover:bg-slate-50/60">
                    <td className="table-td font-medium text-slate-900">{item.seller.name}</td>
                    <td className="table-td text-center text-xs text-slate-500">
                      {item.seller.assignedTicketRange.from}–{item.seller.assignedTicketRange.to}
                    </td>
                    <td className="table-td text-center tabular-nums">{item.assigned}</td>
                    <td className="table-td text-center tabular-nums">{item.sold}</td>
                    <td className="table-td text-center tabular-nums">
                      <span className={cn(item.available > 0 && 'font-semibold text-sky-700')}>
                        {item.available}
                      </span>
                    </td>
                    <td className="table-td text-right font-semibold tabular-nums">{formatARS(item.collected)}</td>
                    <td className="table-td text-right tabular-nums text-amber-600">{formatARS(item.pending)}</td>
                    <td className="table-td text-right tabular-nums">{formatARS(item.commissionAmount)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t border-slate-200 bg-slate-50/60">
                <tr className="text-sm font-semibold">
                  <td className="px-4 py-3 text-slate-700" colSpan={5}>
                    Totales
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums text-slate-900">
                    {formatARS(totals.collected)}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums text-amber-700">
                    {formatARS(totals.pending)}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums text-slate-900">
                    {formatARS(totals.commission)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </Card>
      )}

      {editor !== null && (
        <SellerFormModal
          key={editor === 'new' ? 'new' : editor.id}
          seller={editor === 'new' ? null : editor}
          onClose={() => setEditor(null)}
          onSaved={() => setEditor(null)}
        />
      )}

      <AssignTicketsModal
        open={assignOpen}
        onClose={() => setAssignOpen(false)}
        defaultSellerId={assignSeller}
      />

      <ConfirmDialog
        open={claimSeller !== null}
        onClose={() => setClaimSeller(null)}
        title="Reclamar boletas disponibles"
        description={`Se retiran del talonario de ${claimSeller?.name ?? ''} las boletas que aún no vendió. Quedan nuevamente en secretaría, sin perder el historial.`}
        confirmLabel="Reclamar boletas"
        tone="amber"
        onConfirm={async () => {
          if (!claimSeller) return
          const count = await unassign(claimSeller.id)
          notify(`${count} boletas reclamadas a ${claimSeller.name}.`, 'success')
        }}
      />

      <ConfirmDialog
        open={deleteSeller !== null}
        onClose={() => setDeleteSeller(null)}
        title="Eliminar vendedor"
        description={`Se elimina a ${deleteSeller?.name ?? ''} del sistema. Sus boletas vuelven a secretaría y conservan el historial de auditoría.`}
        confirmLabel="Eliminar vendedor"
        onConfirm={async () => {
          if (!deleteSeller) return
          await removeSeller(deleteSeller.id)
        }}
      />
    </div>
  )
}

function MiniStat({ label, value, tone }: { label: string; value: number; tone?: 'green' | 'blue' }) {
  return (
    <div className="text-center">
      <p
        className={cn(
          'font-display text-sm font-bold',
          tone === 'green' ? 'text-emerald-700' : tone === 'blue' ? 'text-sky-700' : 'text-slate-800',
        )}
      >
        {value}
      </p>
      <p className="text-[9px] font-medium uppercase tracking-wide text-slate-400">{label}</p>
    </div>
  )
}

function SellerFormModal({
  seller,
  onClose,
  onSaved,
}: {
  seller: Seller | null
  onClose: () => void
  onSaved: () => void
}) {
  const config = useAppStore((state) => state.config)!
  const addSeller = useAppStore((state) => state.addSeller)
  const updateSeller = useAppStore((state) => state.updateSeller)
  const [name, setName] = useState(seller?.name ?? '')
  const [phone, setPhone] = useState(seller?.phone ?? '')
  const [commission, setCommission] = useState(String(seller?.commissionPercentage ?? 0))
  const [from, setFrom] = useState(String(seller?.assignedTicketRange.from ?? 1))
  const [to, setTo] = useState(String(seller?.assignedTicketRange.to ?? Math.min(50, config.totalTickets)))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async () => {
    setBusy(true)
    setError(null)
    try {
      if (name.trim().length < 2) throw new Error('Ingresá el nombre del vendedor.')
      const start = Math.max(1, Math.min(config.totalTickets, Number(from) || 1))
      const end = Math.max(start, Math.min(config.totalTickets, Number(to) || start))
      const payload = {
        name: name.trim(),
        phone: phone.trim(),
        commissionPercentage: Math.min(100, Math.max(0, Number(commission) || 0)),
        assignedTicketRange: { from: start, to: end },
      }
      if (seller) await updateSeller(seller.id, payload)
      else await addSeller(payload)
      onSaved()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el vendedor.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={seller ? 'Editar vendedor' : 'Agregar vendedor'}
      subtitle="Los rangos se usan para asignar talonarios y controlar devoluciones."
      size="md"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancelar
          </Button>
          <Button onClick={submit} disabled={busy}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            {seller ? 'Guardar cambios' : 'Agregar vendedor'}
          </Button>
        </div>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Nombre o subcomisión" className="sm:col-span-2">
          <Input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Ej. Subcomisión Fútbol"
          />
        </Field>
        <Field label="Teléfono">
          <Input
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            placeholder="3884 400000"
          />
        </Field>
        <Field label="Comisión (%)" hint="0 si no cobra comisión">
          <Input
            type="number"
            min={0}
            max={100}
            value={commission}
            onChange={(event) => setCommission(event.target.value)}
          />
        </Field>
        <Field label="Talonario desde" hint={`Máx. ${config.totalTickets}`}>
          <Input
            type="number"
            min={1}
            max={config.totalTickets}
            value={from}
            onChange={(event) => setFrom(event.target.value)}
          />
        </Field>
        <Field label="Talonario hasta" hint={`Máx. ${config.totalTickets}`}>
          <Input
            type="number"
            min={1}
            max={config.totalTickets}
            value={to}
            onChange={(event) => setTo(event.target.value)}
          />
        </Field>
      </div>
      <div className="mt-3 rounded-xl bg-slate-50 px-4 py-3 text-[11px] leading-relaxed text-slate-500 ring-1 ring-inset ring-slate-100">
        Podés superponer rangos: la asignación efectiva se controla al entregar boletas, que solo
        toma las que están disponibles y sin vendedor.
      </div>
      {error && (
        <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">{error}</p>
      )}
    </Modal>
  )
}
