import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  CalendarClock,
  Database,
  Download,
  FileText,
  Loader2,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  Trophy,
  Upload,
  Wallet,
} from 'lucide-react'
import { useAppStore } from '../store/useAppStore'
import type {
  LotteryTurn,
  ParticipationCondition,
  PrizeDigits,
  PrizeItem,
  RaffleConfig,
  RaffleStatus,
  RecurrenceFrequency,
  WinnerRule,
} from '../domain/types'
import { validateConfig } from '../domain/validation'
import { inventoryCapacity } from '../domain/inventory'
import {
  formatARS,
  formatDateLong,
  formatNumber,
  fromDateInput,
  round2,
  toDateInput,
} from '../domain/format'
import { RAFFLE_STATUS_LABELS } from '../domain/labels'
import { uid } from '../domain/ids'
import {
  APUESTA_MINIMA_AGENCIA,
  CONDICION_PARTICIPACION_LABELS,
  FRECUENCIA_LABELS,
  PRIZE_DIGITS_OPTIONS,
  REGLA_GANADORES_LABELS,
  TURNO_LABELS,
  addDaysToDate,
  expandirPremioRecurrente,
  isValidDateOnly,
  todayDateOnly,
  validatePrizeAmount,
} from '../domain/quinielaCalculator'
import {
  getNextPrizeDate,
  getPrizeDates,
  sortPrizesForAgency,
} from '../domain/agencyEngine'
import { exportSnapshotFile, parseSnapshotFile } from '../services/backup'
import { downloadFlyerBriefMarkdown, exportFlyerBriefPDF } from '../exporters/flyerBrief'
import {
  Alert,
  Badge,
  Button,
  Card,
  CardHeader,
  Field,
  Input,
  Modal,
  Select,
  Toggle,
  cn,
} from '../components/ui'
import { PageHeader } from '../components/PageHeader'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { AgencyPlayView } from '../components/AgencyPlayView'

const STATUS_OPTIONS: RaffleStatus[] = ['DRAFT', 'ACTIVE', 'CLOSED', 'FINISHED']
const TURN_OPTIONS: LotteryTurn[] = ['VESPERTINA', 'NOCTURNA']
const RULE_OPTIONS: WinnerRule[] = ['INDIVIDUAL', 'A_REPARTIR']
const CONDITION_OPTIONS: ParticipationCondition[] = [
  'TODOS',
  'CUOTA_AL_DIA',
  'PAGO_TOTAL',
  'BONO_CONTADO',
]
const FREQUENCY_OPTIONS: RecurrenceFrequency[] = ['DIARIO', 'SEMANAL', 'MENSUAL']

function defaultDigitsFor(totalDigits: number): PrizeDigits {
  if (totalDigits <= 1) return 1
  if (totalDigits === 2) return 2
  if (totalDigits === 3) return 3
  return 4
}

export function ConfigPage() {
  const config = useAppStore((state) => state.config)!
  const tickets = useAppStore((state) => state.tickets)
  const sellers = useAppStore((state) => state.sellers)
  const ledger = useAppStore((state) => state.ledger)
  const updateConfig = useAppStore((state) => state.updateConfig)
  const loadDemo = useAppStore((state) => state.loadDemo)
  const createBlank = useAppStore((state) => state.createBlank)
  const importSnapshot = useAppStore((state) => state.importSnapshot)
  const notify = useAppStore((state) => state.notify)

  const [draft, setDraft] = useState<RaffleConfig>(config)
  const [dirty, setDirty] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [confirmStructural, setConfirmStructural] = useState(false)
  const [confirmDemo, setConfirmDemo] = useState(false)
  const [confirmReset, setConfirmReset] = useState(false)
  const [prizeModal, setPrizeModal] = useState<{
    mode: 'add' | 'edit'
    initial: PrizeItem
  } | null>(null)
  const [prizeToDelete, setPrizeToDelete] = useState<PrizeItem | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    setDraft(config)
    setDirty(false)
  }, [config])

  const update = (patch: Partial<RaffleConfig>) => {
    setDirty(true)
    setDraft((previous) => {
      const next = { ...previous, ...patch }
      if (
        ('ticketPrice' in patch || 'installmentsCount' in patch) &&
        !('installmentValue' in patch)
      ) {
        next.installmentValue = round2(next.ticketPrice / Math.max(1, next.installmentsCount))
      }
      return next
    })
  }

  const openAddPrize = () => {
    const today = todayDateOnly()
    const defaultFecha =
      getNextPrizeDate(draft, today) ?? addDaysToDate(today, 7)
    setPrizeModal({
      mode: 'add',
      initial: {
        id: uid('prize'),
        nombre: '',
        fecha: defaultFecha,
        turnoLoteria: 'VESPERTINA',
        montoPremio: 0,
        digitos: defaultDigitsFor(draft.totalDigits),
        posicion: 1,
        reglaGanadores: 'A_REPARTIR',
        condicionParticipacion: 'TODOS',
      },
    })
  }

  const openEditPrize = (prize: PrizeItem) => {
    setPrizeModal({ mode: 'edit', initial: { ...prize } })
  }

  const savePrizeFromModal = (prize: PrizeItem, recurrenceCount: number) => {
    setDirty(true)
    setDraft((previous) => {
      if (prizeModal?.mode === 'edit') {
        return {
          ...previous,
          prizes: previous.prizes.map((item) => (item.id === prize.id ? prize : item)),
        }
      }
      const generated = prize.esRecurrente
        ? expandirPremioRecurrente(prize, recurrenceCount, () => uid('prize'))
        : [prize]
      return { ...previous, prizes: [...previous.prizes, ...generated] }
    })
    setPrizeModal(null)
  }

  const removePrize = (prizeId: string) => {
    setDirty(true)
    setDraft((previous) => ({
      ...previous,
      prizes: previous.prizes.filter((item) => item.id !== prizeId),
    }))
    setPrizeToDelete(null)
  }

  const issues = useMemo(() => validateConfig(draft), [draft])
  const errors = issues.filter((issue) => issue.severity === 'error')
  const warnings = issues.filter((issue) => issue.severity === 'warning')
  const sortedPrizes = useMemo(() => sortPrizesForAgency(draft.prizes), [draft.prizes])
  const maxCapacity = Math.floor(
    inventoryCapacity(draft) / Math.max(1, draft.numbersPerTicket),
  )
  const structuralChange =
    draft.totalDigits !== config.totalDigits ||
    draft.numbersPerTicket !== config.numbersPerTicket ||
    draft.totalTickets !== config.totalTickets ||
    draft.numberSeed !== config.numberSeed
  const riskyStructural =
    draft.numbersPerTicket !== config.numbersPerTicket ||
    draft.totalDigits !== config.totalDigits

  const save = async () => {
    if (errors.length > 0) {
      notify('Corregí los errores de configuración antes de guardar.', 'error')
      return
    }
    if (structuralChange) {
      setConfirmStructural(true)
      return
    }
    await persistDraft()
  }

  const persistDraft = async () => {
    setBusy(true)
    setError(null)
    try {
      await updateConfig(draft)
      const next = useAppStore.getState().config
      if (next) setDraft(next)
      setDirty(false)
      notify('Configuración guardada correctamente.', 'success')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar la configuración.')
    } finally {
      setBusy(false)
    }
  }

  const onImportFile = async (file: File | undefined) => {
    if (!file) return
    setError(null)
    try {
      const snapshot = parseSnapshotFile(await file.text())
      await importSnapshot(snapshot)
      notify('Respaldo importado correctamente.', 'success')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo importar el respaldo.')
    } finally {
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Panel de configuración"
        title="Configuración de la rifa"
        description="Datos comerciales, premios unificados, calculadora oficial de Quiniela Nacional y centro de jugada de agencia."
        actions={
          <>
            <Badge className="bg-slate-100 text-slate-600 ring-slate-200">
              {RAFFLE_STATUS_LABELS[config.status]}
            </Badge>
            {dirty && (
              <Button
                variant="ghost"
                onClick={() => {
                  setDraft(config)
                  setDirty(false)
                  setError(null)
                }}
                disabled={busy}
              >
                <RotateCcw className="h-4 w-4" />
                Descartar
              </Button>
            )}
            <Button onClick={save} disabled={busy || !dirty}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
              {dirty ? 'Guardar cambios' : 'Sin cambios'}
            </Button>
          </>
        }
      />

      {error && (
        <div className="mb-4">
          <Alert tone="danger" title="No se pudo completar la operación">
            {error}
          </Alert>
        </div>
      )}

      {(errors.length > 0 || warnings.length > 0) && (
        <div className="mb-4 space-y-2">
          {errors.length > 0 && (
            <Alert tone="danger" title={`${errors.length} error(es) para revisar antes de guardar`}>
              <ul className="list-disc space-y-1 pl-4">
                {errors.map((issue, index) => (
                  <li key={`${issue.field}-${index}`}>{issue.message}</li>
                ))}
              </ul>
            </Alert>
          )}
          {warnings.length > 0 && (
            <Alert tone="warning" title={`${warnings.length} advertencia(s)`}>
              <ul className="list-disc space-y-1 pl-4">
                {warnings.map((issue, index) => (
                  <li key={`${issue.field}-${index}`}>{issue.message}</li>
                ))}
              </ul>
            </Alert>
          )}
        </div>
      )}

      <div className="space-y-6">
        {/* ------------------------------------------------------------------ */}
        {/* Bloque 1: Datos de la Rifa                                         */}
        {/* ------------------------------------------------------------------ */}
        <Card>
          <CardHeader
            title="1. Datos de la Rifa"
            subtitle="Nombre, precio de boleta, cuotas y vencimientos, apuesta mínima de agencia e inventario."
            icon={ShieldCheck}
          />
          <div className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Nombre de la rifa" className="sm:col-span-2">
              <Input
                value={draft.title}
                onChange={(event) => update({ title: event.target.value })}
                placeholder="Ej. Gran Rifa Anual del Club"
              />
            </Field>
            <Field label="Institución / Club">
              <Input
                value={draft.clubName}
                onChange={(event) => update({ clubName: event.target.value })}
                placeholder="Ej. Club Social y Deportivo"
              />
            </Field>
            <Field label="Estado de la rifa">
              <Select
                value={draft.status}
                onChange={(event) => update({ status: event.target.value as RaffleStatus })}
              >
                {STATUS_OPTIONS.map((status) => (
                  <option key={status} value={status}>
                    {RAFFLE_STATUS_LABELS[status]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Precio de la boleta ($)" hint="Moneda: pesos argentinos (ARS)">
              <Input
                type="number"
                min={0}
                step={100}
                value={draft.ticketPrice}
                onChange={(event) =>
                  update({ ticketPrice: Math.max(0, Number(event.target.value) || 0) })
                }
              />
            </Field>
            <Field label="Cantidad de cuotas">
              <Input
                type="number"
                min={1}
                max={24}
                value={draft.installmentsCount}
                onChange={(event) =>
                  update({ installmentsCount: Math.max(1, Number(event.target.value) || 1) })
                }
              />
            </Field>
            <Field label="Valor de cada cuota ($)" hint="Se recalcula con precio ÷ cuotas">
              <Input
                type="number"
                min={0}
                step={100}
                value={draft.installmentValue}
                onChange={(event) =>
                  update({ installmentValue: Math.max(0, Number(event.target.value) || 0) })
                }
              />
            </Field>
            <Field label="Vencimiento entre cuotas (días)">
              <Input
                type="number"
                min={1}
                max={120}
                value={draft.installmentIntervalDays}
                onChange={(event) =>
                  update({ installmentIntervalDays: Math.max(1, Number(event.target.value) || 1) })
                }
              />
            </Field>
            <Field
              label="Fecha límite pago contado"
              hint={`${formatDateLong(draft.cashPaymentDeadline)} · habilita premios con condición Bono Contado`}
            >
              <Input
                type="date"
                value={toDateInput(draft.cashPaymentDeadline)}
                onChange={(event) =>
                  update({ cashPaymentDeadline: fromDateInput(event.target.value) })
                }
              />
            </Field>
            <Field
              label="Fecha del sorteo final"
              hint={`${formatDateLong(draft.drawDate)}`}
            >
              <Input
                type="date"
                value={toDateInput(draft.drawDate)}
                onChange={(event) => update({ drawDate: fromDateInput(event.target.value) })}
              />
            </Field>
            <Field
              label="Apuesta mínima en agencia ($)"
              hint={`Por defecto ${formatARS(APUESTA_MINIMA_AGENCIA)}. Es el mínimo por terminación: en Individual se multiplica por cada número de boleta y en A repartir se considera una sola apuesta por terminación. Si la base ideal no alcanza, se completa al mínimo.`}
            >
              <Input
                type="number"
                min={1}
                step={50}
                value={draft.apuestaMinimaAgencia}
                onChange={(event) =>
                  update({
                    apuestaMinimaAgencia: Math.max(1, Number(event.target.value) || 0),
                  })
                }
              />
            </Field>
            <Field label="Tope de alerta de banca por número ($)" hint="Solo informativo">
              <Input
                type="number"
                min={0}
                step={100}
                value={draft.maxBetPerNumberAlert}
                onChange={(event) =>
                  update({ maxBetPerNumberAlert: Math.max(0, Number(event.target.value) || 0) })
                }
              />
            </Field>
          </div>

          <div className="border-t border-slate-100 px-5 py-4">
            <p className="mb-3 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
              Inventario y estructura de números
            </p>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Field label="Cifras por número">
                <Select
                  value={draft.totalDigits}
                  onChange={(event) => {
                    const digits = Number(event.target.value)
                    update({ totalDigits: digits })
                  }}
                >
                  {[2, 3, 4, 5, 6].map((value) => (
                    <option key={value} value={value}>
                      {value} cifras
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Números por boleta">
                <Input
                  type="number"
                  min={1}
                  max={20}
                  value={draft.numbersPerTicket}
                  onChange={(event) =>
                    update({ numbersPerTicket: Math.max(1, Number(event.target.value) || 1) })
                  }
                />
              </Field>
              <Field
                label="Cantidad total de boletas"
                error={
                  draft.totalTickets > maxCapacity
                    ? `Máximo permitido con este inventario: ${formatNumber(maxCapacity)} boletas.`
                    : undefined
                }
              >
                <Input
                  type="number"
                  min={1}
                  max={maxCapacity}
                  value={draft.totalTickets}
                  onChange={(event) =>
                    update({ totalTickets: Math.max(1, Number(event.target.value) || 1) })
                  }
                />
              </Field>
              <Field label="Semilla de inventario" hint="Cambiarla reordena los números">
                <Input
                  type="number"
                  min={1}
                  value={draft.numberSeed}
                  onChange={(event) =>
                    update({ numberSeed: Math.max(1, Number(event.target.value) || 1) })
                  }
                />
              </Field>
            </div>
            <p className="mt-2 text-[11px] text-slate-400">
              Capacidad máxima con {draft.totalDigits} cifras y {draft.numbersPerTicket} número(s) por
              boleta: {formatNumber(maxCapacity)} boletas.
            </p>
          </div>
        </Card>

        {/* ------------------------------------------------------------------ */}
        {/* Bloque 2: Grilla de Premios y Sorteos                             */}
        {/* ------------------------------------------------------------------ */}
        <Card>
          <CardHeader
            title="2. Grilla de Premios y Sorteos"
            subtitle="Todos los premios viven en una única lista unificada. Cada fecha es editable y eliminable por separado."
            icon={Trophy}
            actions={
              <Button size="sm" onClick={openAddPrize}>
                <Plus className="h-4 w-4" />
                Agregar premio / sorteo
              </Button>
            }
          />

          <div className="border-b border-slate-100 bg-slate-50/70 px-5 py-3">
            <div className="grid gap-2 text-[11px] text-slate-500 sm:grid-cols-3">
              <p>
                <strong className="text-slate-700">Multiplicadores oficiales:</strong> 1 cifra ×7 · 2
                cifras ×70 · 3 cifras ×600 · 4 cifras ×3500.
              </p>
              <p>
                <strong className="text-slate-700">Apuesta mínima:</strong>{' '}
                {formatARS(draft.apuestaMinimaAgencia)} por terminación en agencia. En Individual
                se multiplica por cada número de boleta; en A repartir se considera una sola
                apuesta por terminación. Si la base ideal no alcanza, se completa al mínimo.
              </p>
              <p>
                <strong className="text-slate-700">Fechas programadas:</strong>{' '}
                {formatNumber(getPrizeDates(draft).length)} fecha(s) ·{' '}
                {formatNumber(draft.prizes.length)} premio(s).
              </p>
            </div>
          </div>

          {draft.prizes.length === 0 ? (
            <div className="p-6 text-center">
              <Trophy className="mx-auto h-8 w-8 text-slate-300" />
              <p className="mt-2 text-sm font-semibold text-slate-700">
                Todavía no hay premios ni sorteos
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Agregá el primer premio para que la rifa tenga cobertura y validación de agencia.
              </p>
              <Button className="mt-4" size="sm" onClick={openAddPrize}>
                <Plus className="h-4 w-4" />
                Agregar premio / sorteo
              </Button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[920px] border-collapse">
                <thead className="bg-slate-50/80">
                  <tr>
                    <th className="table-th">Premio / Sorteo</th>
                    <th className="table-th">Fecha y turno</th>
                    <th className="table-th">Monto y cifras</th>
                    <th className="table-th">Regla y condición</th>
                    <th className="table-th">Validación</th>
                    <th className="table-th text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {sortedPrizes.map((prize) => {
                    const validation = validatePrizeAmount(
                      prize.montoPremio,
                      prize.digitos,
                      draft.apuestaMinimaAgencia,
                    )
                    return (
                      <tr key={prize.id} className="align-top">
                        <td className="table-td">
                          <p className="font-semibold text-slate-900">{prize.nombre}</p>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            <Badge className="bg-slate-100 text-slate-600 ring-slate-200">
                              Posición {prize.posicion}
                            </Badge>
                            {prize.esRecurrente && (
                              <Badge className="bg-violet-50 text-violet-700 ring-violet-200">
                                Recurrente {FRECUENCIA_LABELS[prize.frecuencia ?? 'SEMANAL']}
                              </Badge>
                            )}
                          </div>
                        </td>
                        <td className="table-td">
                          <p className="font-mono text-xs font-semibold text-slate-800">
                            {prize.fecha}
                          </p>
                          <div className="mt-1">
                            <Badge
                              className={
                                prize.turnoLoteria === 'VESPERTINA'
                                  ? 'bg-amber-50 text-amber-800 ring-amber-200'
                                  : 'bg-indigo-50 text-indigo-800 ring-indigo-200'
                              }
                            >
                              {TURNO_LABELS[prize.turnoLoteria]}
                            </Badge>
                          </div>
                        </td>
                        <td className="table-td">
                          <p className="font-semibold tabular-nums text-slate-900">
                            {formatARS(prize.montoPremio)}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {prize.digitos} cifra{prize.digitos === 1 ? '' : 's'} · apuesta{' '}
                            {formatARS(validation.apuestaIdeal, true)}
                          </p>
                        </td>
                        <td className="table-td">
                          <p className="text-xs font-medium text-slate-700">
                            {REGLA_GANADORES_LABELS[prize.reglaGanadores]}
                          </p>
                          <p className="mt-0.5 text-[11px] text-slate-500">
                            {CONDICION_PARTICIPACION_LABELS[prize.condicionParticipacion]}
                          </p>
                        </td>
                        <td className="table-td">
                          {validation.valido ? (
                            <Badge className="bg-emerald-50 text-emerald-700 ring-emerald-200">
                              Óptimo
                            </Badge>
                          ) : (
                            <div>
                              <Badge className="bg-sky-50 text-sky-700 ring-sky-200">
                                Mínimo por terminación
                              </Badge>
                              <p className="mt-1 max-w-[230px] text-[10px] leading-relaxed text-sky-700">
                                Ideal {formatARS(validation.apuestaIdeal, true)} por terminación. En
                                Individual se multiplica por cada número de boleta; si la base no
                                alcanza {formatARS(draft.apuestaMinimaAgencia)}, se completa al
                                mínimo.
                              </p>
                            </div>
                          )}
                        </td>
                        <td className="table-td text-right">
                          <div className="flex justify-end gap-1.5">
                            <Button
                              variant="secondary"
                              size="icon-sm"
                              onClick={() => openEditPrize(prize)}
                              title="Editar premio"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              className="text-rose-600"
                              onClick={() => setPrizeToDelete(prize)}
                              title="Eliminar premio"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        {/* ------------------------------------------------------------------ */}
        {/* Bloque 3: Centro de Jugada (Agencia)                              */}
        {/* ------------------------------------------------------------------ */}
        <Card className="p-5">
          <div className="mb-4 flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-pitch-50 text-pitch-700">
              <Wallet className="h-[18px] w-[18px]" />
            </span>
            <div>
              <p className="font-display text-base font-semibold text-slate-900">
                3. Centro de Jugada (Agencia)
              </p>
              <p className="text-xs text-slate-500">
                Vista previa en vivo con la configuración editada. Guardá los cambios para persistir
                fechas y premios nuevos.
              </p>
            </div>
          </div>
          <AgencyPlayView
            config={draft}
            tickets={tickets}
            title="Plan de jugada por fecha"
            subtitle="Seleccioná una fecha para ver el plan por turno. Las boletas suspendidas, caídas, devueltas o sin comprador quedan excluidas automáticamente."
          />
        </Card>

        {/* ------------------------------------------------------------------ */}
        {/* Respaldo y materiales                                              */}
        {/* ------------------------------------------------------------------ */}
        <Card>
          <CardHeader
            title="Respaldo, datos de prueba y materiales"
            subtitle="Exportá/importá respaldos JSON, generá el brief de folleto o reiniciá los datos de prueba."
            icon={Database}
          />
          <div className="grid gap-4 p-5 lg:grid-cols-2">
            <div className="rounded-2xl bg-slate-50 p-4 ring-1 ring-inset ring-slate-200">
              <p className="text-xs font-semibold text-slate-800">Respaldo completo</p>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                El JSON incluye configuración, vendedores, boletas trabajadas e ingresos
                extraordinarios.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    exportSnapshotFile({ version: 1, config, sellers, tickets, ledger })
                    notify('Respaldo exportado.', 'success')
                  }}
                >
                  <Download className="h-3.5 w-3.5" />
                  Exportar respaldo
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => fileRef.current?.click()}
                >
                  <Upload className="h-3.5 w-3.5" />
                  Importar respaldo
                </Button>
                <input
                  ref={fileRef}
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={(event) => void onImportFile(event.target.files?.[0])}
                />
              </div>
            </div>

            <div className="rounded-2xl bg-slate-50 p-4 ring-1 ring-inset ring-slate-200">
              <p className="text-xs font-semibold text-slate-800">Brief para folleto de venta</p>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                Genera un documento con todos los premios, fechas y condiciones para pegar en una IA
                o compartir con el diseñador.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => downloadFlyerBriefMarkdown(draft)}
                >
                  <Download className="h-3.5 w-3.5" />
                  Brief Markdown
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void exportFlyerBriefPDF(draft)}
                >
                  <FileText className="h-3.5 w-3.5" />
                  Brief PDF
                </Button>
              </div>
            </div>

            <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4 lg:col-span-2">
              <p className="flex items-center gap-2 text-xs font-semibold text-amber-900">
                <Sparkles className="h-3.5 w-3.5" />
                Datos de prueba
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-amber-900/80">
                Podés cargar una rifa demo con premios variados, boletas en todos los estados y mora,
                o reiniciar todo en blanco. Estas acciones reemplazan los datos actuales.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button variant="amber" size="sm" onClick={() => setConfirmDemo(true)}>
                  <Sparkles className="h-3.5 w-3.5" />
                  Cargar datos demo
                </Button>
                <Button variant="secondary" size="sm" onClick={() => setConfirmReset(true)}>
                  <RotateCcw className="h-3.5 w-3.5" />
                  Crear rifa en blanco
                </Button>
              </div>
            </div>
          </div>
        </Card>
      </div>

      {prizeModal && (
        <PrizeEditorModal
          key={`${prizeModal.mode}-${prizeModal.initial.id}`}
          mode={prizeModal.mode}
          initial={prizeModal.initial}
          totalDigits={draft.totalDigits}
          apuestaMinima={draft.apuestaMinimaAgencia}
          onClose={() => setPrizeModal(null)}
          onSave={savePrizeFromModal}
        />
      )}

      <ConfirmDialog
        open={Boolean(prizeToDelete)}
        onClose={() => setPrizeToDelete(null)}
        title="Eliminar premio / sorteo"
        description={
          prizeToDelete
            ? `Se quitará "${prizeToDelete.nombre}" del ${prizeToDelete.fecha}. Si es parte de una serie recurrente, solo se elimina esta fecha.`
            : ''
        }
        confirmLabel="Eliminar"
        tone="danger"
        onConfirm={() => {
          if (prizeToDelete) removePrize(prizeToDelete.id)
        }}
      />

      <ConfirmDialog
        open={confirmStructural}
        onClose={() => setConfirmStructural(false)}
        title="Cambio estructural de la rifa"
        description={
          riskyStructural
            ? `Vas a cambiar cifras, números por boleta o cantidad de boletas. Las ${formatNumber(
                tickets.length,
              )} boletas actuales se reconstruirán con la nueva estructura y se perderán asignaciones que no coincidan.`
            : `Se reconstruirá el inventario de ${formatNumber(
                draft.totalTickets,
              )} boletas y se conservarán las boletas trabajadas que sigan siendo compatibles.`
        }
        confirmLabel="Aplicar y guardar"
        tone="amber"
        onConfirm={persistDraft}
      />

      <ConfirmDialog
        open={confirmDemo}
        onClose={() => setConfirmDemo(false)}
        title="Cargar datos de demostración"
        description="Se reemplazarán la configuración, los vendedores, las boletas y el historial actuales por una rifa demo completa con premios y boletas de ejemplo."
        confirmLabel="Cargar demo"
        tone="amber"
        onConfirm={async () => {
          await loadDemo()
          setDirty(false)
        }}
      />

      <ConfirmDialog
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        title="Crear rifa en blanco"
        description="Se borrarán todas las boletas, vendedores e historial actuales. La rifa quedará con la configuración mínima para empezar de cero."
        confirmLabel="Crear en blanco"
        tone="danger"
        onConfirm={async () => {
          await createBlank()
          setDirty(false)
        }}
      />
    </div>
  )
}

// ---------------------------------------------------------------------------
// Modal de alta / edición de premio con validación en vivo
// ---------------------------------------------------------------------------

function PrizeEditorModal({
  mode,
  initial,
  totalDigits,
  apuestaMinima,
  onClose,
  onSave,
}: {
  mode: 'add' | 'edit'
  initial: PrizeItem
  totalDigits: number
  apuestaMinima: number
  onClose: () => void
  onSave: (prize: PrizeItem, recurrenceCount: number) => void
}) {
  const [nombre, setNombre] = useState(initial.nombre)
  const [fecha, setFecha] = useState(initial.fecha)
  const [turnoLoteria, setTurnoLoteria] = useState<LotteryTurn>(initial.turnoLoteria)
  const [montoRaw, setMontoRaw] = useState(initial.montoPremio > 0 ? String(initial.montoPremio) : '')
  const [digitos, setDigitos] = useState<PrizeDigits>(initial.digitos)
  const [posicion, setPosicion] = useState(initial.posicion)
  const [reglaGanadores, setReglaGanadores] = useState<WinnerRule>(initial.reglaGanadores)
  const [condicionParticipacion, setCondicionParticipacion] = useState<ParticipationCondition>(
    initial.condicionParticipacion,
  )
  const [esRecurrente, setEsRecurrente] = useState(Boolean(initial.esRecurrente))
  const [frecuencia, setFrecuencia] = useState<RecurrenceFrequency>(
    initial.frecuencia ?? 'SEMANAL',
  )
  const [recurrenceCount, setRecurrenceCount] = useState(4)

  const monto = Number(montoRaw) || 0
  const validation = useMemo(
    () => validatePrizeAmount(monto, digitos, apuestaMinima),
    [monto, digitos, apuestaMinima],
  )
  const maxDigits = Math.min(4, Math.max(2, totalDigits))
  const digitsTooBig = digitos > maxDigits
  const dateOk = isValidDateOnly(fecha)
  const nameOk = nombre.trim().length > 0
  const recurrenceOk =
    mode === 'edit' ||
    !esRecurrente ||
    (Number.isFinite(recurrenceCount) && recurrenceCount >= 1 && recurrenceCount <= 100)
  const canSave =
    nameOk &&
    dateOk &&
    !digitsTooBig &&
    monto > 0 &&
    recurrenceOk &&
    posicion >= 1

  const previewDates = useMemo(() => {
    if (mode !== 'add' || !esRecurrente || !dateOk) return []
    const base: PrizeItem = {
      id: initial.id,
      nombre: nombre.trim() || 'Premio',
      fecha,
      turnoLoteria,
      montoPremio: monto,
      digitos,
      posicion,
      reglaGanadores,
      condicionParticipacion,
      esRecurrente: true,
      frecuencia,
    }
    return expandirPremioRecurrente(
      base,
      Math.max(1, Math.floor(recurrenceCount) || 1),
      (index, date) => `preview-${index}-${date}`,
    ).map((item) => item.fecha)
  }, [
    mode,
    esRecurrente,
    dateOk,
    initial.id,
    nombre,
    fecha,
    turnoLoteria,
    monto,
    digitos,
    posicion,
    reglaGanadores,
    condicionParticipacion,
    frecuencia,
    recurrenceCount,
  ])

  const submit = () => {
    if (!canSave) return
    const prize: PrizeItem = {
      id: initial.id,
      nombre: nombre.trim(),
      fecha,
      turnoLoteria,
      montoPremio: monto,
      digitos,
      posicion: Math.max(1, Math.floor(posicion) || 1),
      reglaGanadores,
      condicionParticipacion,
    }
    if (mode === 'add') {
      if (esRecurrente) {
        prize.esRecurrente = true
        prize.frecuencia = frecuencia
      }
    } else if (initial.esRecurrente) {
      prize.esRecurrente = true
      prize.frecuencia = initial.frecuencia ?? 'SEMANAL'
    }
    onSave(prize, Math.max(1, Math.floor(recurrenceCount) || 1))
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={mode === 'add' ? 'Agregar premio / sorteo' : 'Editar premio / sorteo'}
      subtitle="Calculadora oficial de Quiniela Nacional: apuesta ideal = monto del premio ÷ multiplicador."
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11px] text-slate-500">
            {canSave
              ? 'Listo para guardar en la grilla.'
              : 'Completá nombre, fecha y un monto mayor a cero.'}
          </p>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={onClose}>
              Cancelar
            </Button>
            <Button onClick={submit} disabled={!canSave}>
              <Save className="h-4 w-4" />
              {mode === 'add' && esRecurrente && recurrenceCount > 1
                ? `Agregar ${recurrenceCount} fechas`
                : mode === 'add'
                  ? 'Agregar premio'
                  : 'Guardar cambios'}
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field
            label="Nombre del premio / sorteo"
            className="sm:col-span-2"
            error={!nameOk ? 'Ingresá un nombre para identificar el premio.' : undefined}
          >
            <Input
              value={nombre}
              onChange={(event) => setNombre(event.target.value)}
              placeholder="Ej. Helado 2 kg / Gran Premio Moto 0 km"
            />
          </Field>
          <Field
            label="Fecha del sorteo"
            error={!dateOk ? 'Elegí una fecha válida.' : undefined}
          >
            <Input type="date" value={fecha} onChange={(event) => setFecha(event.target.value)} />
          </Field>
          <Field label="Turno de lotería">
            <Select
              value={turnoLoteria}
              onChange={(event) => setTurnoLoteria(event.target.value as LotteryTurn)}
            >
              {TURN_OPTIONS.map((turno) => (
                <option key={turno} value={turno}>
                  {TURNO_LABELS[turno]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Monto del premio ($)" hint="Valor total en pesos argentinos (ARS)">
            <Input
              type="number"
              min={0}
              step={100}
              value={montoRaw}
              onChange={(event) => setMontoRaw(event.target.value)}
              placeholder="Ej. 14000"
            />
          </Field>
          <Field
            label="Cantidad de cifras"
            hint={`Últimas N cifras de la boleta que participan (máximo ${maxDigits} para esta rifa).`}
            error={
              digitsTooBig
                ? `La rifa usa ${totalDigits} cifras por número; no podés jugar a más de ${maxDigits}.`
                : undefined
            }
          >
            <Select
              value={digitos}
              onChange={(event) => setDigitos(Number(event.target.value) as PrizeDigits)}
            >
              {PRIZE_DIGITS_OPTIONS.map((value) => (
                <option key={value} value={value}>
                  {value} cifra{value === 1 ? '' : 's'} (×
                  {value === 1 ? 7 : value === 2 ? 70 : value === 3 ? 600 : 3500})
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Posición de la quiniela" hint="1 = a la cabeza (por defecto)">
            <Input
              type="number"
              min={1}
              max={20}
              value={posicion}
              onChange={(event) => setPosicion(Math.max(1, Number(event.target.value) || 1))}
            />
          </Field>
          <Field label="Regla de ganadores">
            <Select
              value={reglaGanadores}
              onChange={(event) => setReglaGanadores(event.target.value as WinnerRule)}
            >
              {RULE_OPTIONS.map((rule) => (
                <option key={rule} value={rule}>
                  {REGLA_GANADORES_LABELS[rule]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Condición de participación" className="sm:col-span-2">
            <Select
              value={condicionParticipacion}
              onChange={(event) =>
                setCondicionParticipacion(event.target.value as ParticipationCondition)
              }
            >
              {CONDITION_OPTIONS.map((condition) => (
                <option key={condition} value={condition}>
                  {CONDICION_PARTICIPACION_LABELS[condition]}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <div
          className={cn(
            'rounded-2xl p-4 ring-1 ring-inset',
            validation.valido
              ? 'bg-emerald-50 ring-emerald-200'
              : 'bg-sky-50 ring-sky-200',
          )}
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p
                className={cn(
                  'flex items-center gap-1.5 text-xs font-semibold',
                  validation.valido ? 'text-emerald-900' : 'text-sky-900',
                )}
              >
                {validation.valido ? (
                  <ShieldCheck className="h-4 w-4" />
                ) : (
                  <AlertTriangle className="h-4 w-4" />
                )}
                Validación en vivo · {formatARS(apuestaMinima)} de apuesta mínima por terminación
              </p>
              <p
                className={cn(
                  'mt-1 text-sm font-semibold leading-snug',
                  validation.valido ? 'text-emerald-900' : 'text-sky-900',
                )}
              >
                {validation.mensaje}
              </p>
              <p
                className={cn(
                  'mt-1 text-[11px] leading-relaxed',
                  validation.valido ? 'text-emerald-800/80' : 'text-sky-800/90',
                )}
              >
                {validation.detalle}
              </p>
            </div>
            <div className="grid shrink-0 grid-cols-2 gap-2 text-right">
              <div className="rounded-xl bg-white/80 px-3 py-2 ring-1 ring-inset ring-black/5">
                <p className="text-[9px] font-semibold uppercase tracking-wide text-slate-400">
                  Apuesta ideal
                </p>
                <p className="mt-0.5 text-sm font-bold tabular-nums text-slate-900">
                  {formatARS(validation.apuestaIdeal, true)}
                </p>
              </div>
              <div className="rounded-xl bg-white/80 px-3 py-2 ring-1 ring-inset ring-black/5">
                <p className="text-[9px] font-semibold uppercase tracking-wide text-slate-400">
                  Cubre desde
                </p>
                <p className="mt-0.5 text-sm font-bold tabular-nums text-slate-900">
                  {formatARS(validation.premioMinimoQueCubre)}
                </p>
              </div>
            </div>
          </div>
          {!validation.valido && monto > 0 && (
            <p className="mt-3 rounded-xl bg-white/70 px-3 py-2 text-[11px] leading-relaxed text-sky-900 ring-1 ring-inset ring-sky-200">
              <strong>Se puede guardar igual.</strong> El mínimo de {formatARS(apuestaMinima)} se
              controla por cada terminación: en Individual se multiplica la apuesta ideal por cada
              número de boleta de esa terminación; en A repartir se toma una sola apuesta por
              terminación. Si la base no llega al mínimo, se completa.
            </p>
          )}
          {!validation.valido && validation.sugerenciaDigitos !== null && (
            <div className="mt-3">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  if (validation.sugerenciaDigitos) setDigitos(validation.sugerenciaDigitos)
                }}
              >
                <Sparkles className="h-3.5 w-3.5" />
                Sugerir {validation.sugerenciaDigitos} cifra
                {validation.sugerenciaDigitos === 1 ? '' : 's'} · apuesta ideal{' '}
                {formatARS(validation.sugerenciaApuesta ?? 0, true)}
              </Button>
            </div>
          )}
          {monto > 0 && !validation.valido && validation.sugerenciaDigitos === null && (
            <p className="mt-3 text-[11px] font-medium text-sky-900">
              La apuesta ideal es muy baja incluso para 1 cifra; se puede guardar y cada terminación
              se completará automáticamente al mínimo de agencia.
            </p>
          )}
        </div>

        {mode === 'add' ? (
          <div className="rounded-2xl border border-slate-200 p-4">
            <Toggle
              checked={esRecurrente}
              onChange={setEsRecurrente}
              label="Premio / sorteo recurrente"
              description="Al guardar se generan entradas independientes con fechas consecutivas. Cada una se podrá editar o eliminar por separado."
            />
            {esRecurrente && (
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <Field label="Frecuencia">
                  <Select
                    value={frecuencia}
                    onChange={(event) =>
                      setFrecuencia(event.target.value as RecurrenceFrequency)
                    }
                  >
                    {FREQUENCY_OPTIONS.map((value) => (
                      <option key={value} value={value}>
                        {FRECUENCIA_LABELS[value]}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field
                  label="Cantidad de repeticiones"
                  hint="Incluye la fecha base. Entre 1 y 100."
                >
                  <Input
                    type="number"
                    min={1}
                    max={100}
                    value={recurrenceCount}
                    onChange={(event) =>
                      setRecurrenceCount(
                        Math.min(100, Math.max(1, Math.floor(Number(event.target.value)) || 1)),
                      )
                    }
                  />
                </Field>
                {previewDates.length > 0 && (
                  <div className="sm:col-span-2">
                    <p className="label">Fechas que se van a generar</p>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {previewDates.map((date, index) => (
                        <span
                          key={`${date}-${index}`}
                          className="rounded-lg bg-violet-50 px-2 py-1 font-mono text-[11px] font-semibold text-violet-800 ring-1 ring-inset ring-violet-200"
                        >
                          {date}
                        </span>
                      ))}
                    </div>
                    {previewDates.length >= 3 && (
                      <p className="mt-1 text-[11px] text-slate-400">
                        Se crearán {previewDates.length} premios independientes en la grilla.
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
          initial.esRecurrente && (
            <div className="flex items-start gap-2 rounded-xl bg-violet-50 px-3 py-2.5 text-[11px] leading-relaxed text-violet-900 ring-1 ring-inset ring-violet-200">
              <CalendarClock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              Este premio forma parte de una serie recurrente ({FRECUENCIA_LABELS[initial.frecuencia ?? 'SEMANAL']}).
              Al guardar se modifica solo esta fecha; las demás copias siguen siendo independientes.
            </div>
          )
        )}
      </div>
    </Modal>
  )
}
