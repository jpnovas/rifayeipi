import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  CalendarClock,
  Database,
  Download,
  Loader2,
  Plus,
  RotateCcw,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Trophy,
  Upload,
  Wallet,
} from 'lucide-react'
import { useAppStore } from '../store/useAppStore'
import type { CashBonusConfig, PrizeConfig, RaffleConfig, RaffleStatus } from '../domain/types'
import { normalizePrizes } from '../domain/coverageEngine'
import { validateConfig } from '../domain/validation'
import { inventoryCapacity } from '../domain/inventory'
import { formatARS, formatNumber, formatPercent, fromDateInput, toDateInput } from '../domain/format'
import { RAFFLE_STATUS_LABELS } from '../domain/labels'
import { uid } from '../domain/ids'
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
  Select,
  Toggle,
  cn,
} from '../components/ui'
import { PageHeader } from '../components/PageHeader'
import { ConfirmDialog } from '../components/ConfirmDialog'

const SUGGESTED_MULTIPLIER: Record<number, number> = { 2: 70, 3: 600, 4: 3500, 5: 35000, 6: 350000 }

function statusOptions(): RaffleStatus[] {
  return ['DRAFT', 'ACTIVE', 'CLOSED', 'FINISHED']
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
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    setDraft(config)
    setDirty(false)
  }, [config])

  const update = (patch: Partial<RaffleConfig>) => {
    setDirty(true)
    setDraft((previous) => {
      const next = { ...previous, ...patch }
      if ('ticketPrice' in patch || 'installmentsCount' in patch) {
        next.installmentValue = next.ticketPrice / Math.max(1, next.installmentsCount)
      }
      return next
    })
  }

  const updatePrize = (index: number, patch: Partial<PrizeConfig>) => {
    setDirty(true)
    setDraft((previous) => ({
      ...previous,
      prizes: previous.prizes.map((prize, prizeIndex) =>
        prizeIndex === index ? { ...prize, ...patch } : prize,
      ),
    }))
  }

  const addPrize = () => {
    setDirty(true)
    setDraft((previous) => ({
      ...previous,
      prizes: [
        ...previous.prizes,
        {
          id: uid('prize'),
          rankLabel: `${previous.prizes.length + 1}° Premio`,
          description: '',
          marketValue: 0,
          lotteryLocations: 1,
          baseMultiplier: SUGGESTED_MULTIPLIER[previous.totalDigits] ?? 3500,
          effectiveMultiplier: 0,
          betPerNumber: 0,
        },
      ],
    }))
  }

  const removePrize = (index: number) => {
    setDirty(true)
    setDraft((previous) => ({
      ...previous,
      prizes: previous.prizes.filter((_, prizeIndex) => prizeIndex !== index),
    }))
  }

  const updateBonus = (patch: Partial<CashBonusConfig>) => {
    setDirty(true)
    setDraft((previous) => {
      const prevBonus = previous.cashBonusConfig ?? {
        enabled: false,
        prizeDescription: '',
        targetPrizeValue: 0,
        stage1Digits: 2,
        stage1BetPerTicket: 85,
        stage1Multiplier: 70,
        stage2Digits: 4,
        stage2Multiplier: 3500,
      }
      const nextBonus = { ...prevBonus, ...patch }
      if ('targetPrizeValue' in patch || 'stage1Multiplier' in patch || 'stage2Multiplier' in patch) {
        const target = Number(nextBonus.targetPrizeValue) || 0
        const m1 = Math.max(1, Number(nextBonus.stage1Multiplier) || 1)
        const m2 = Math.max(1, Number(nextBonus.stage2Multiplier) || 1)
        if (target > 0) {
          nextBonus.stage1BetPerTicket = Math.round(target / m1 / m2)
        }
      }
      return { ...previous, cashBonusConfig: nextBonus }
    })
  }

  const updatePunctual = (patch: Partial<NonNullable<RaffleConfig['punctualPrizeConfig']>>) => {
    setDirty(true)
    setDraft((previous) => ({
      ...previous,
      punctualPrizeConfig: {
        enabled: previous.punctualPrizeConfig?.enabled ?? false,
        description: previous.punctualPrizeConfig?.description ?? '',
        betPerTicket: previous.punctualPrizeConfig?.betPerTicket ?? 0,
        ...patch,
      },
    }))
  }

  const updateMonthlyDraw = (index: number, patch: Partial<NonNullable<RaffleConfig['monthlyDraws']>[number]>) => {
    setDirty(true)
    setDraft((previous) => ({
      ...previous,
      monthlyDraws: (previous.monthlyDraws ?? []).map((d, i) => (i === index ? { ...d, ...patch } : d)),
    }))
  }

  const addMonthlyDraw = () => {
    setDirty(true)
    setDraft((previous) => {
      const list = previous.monthlyDraws ?? []
      const nextIndex = list.length + 1
      return {
        ...previous,
        monthlyDraws: [
          ...list,
          {
            index: nextIndex,
            label: nextIndex >= (previous.installmentsCount || 4) ? 'Gran Final' : `Sorteo Mensual ${nextIndex}`,
            kind: nextIndex >= (previous.installmentsCount || 4) ? 'FINAL' : 'MONTHLY',
            drawDate: '',
            prizeDescription: '',
            prizeValue: 0,
            betPerNumber: 0,
            numbersCoveredPerTicket: previous.numbersPerTicket || 2,
          },
        ],
      }
    })
  }

  const removeMonthlyDraw = (index: number) => {
    setDirty(true)
    setDraft((previous) => ({
      ...previous,
      monthlyDraws: (previous.monthlyDraws ?? []).filter((_, i) => i !== index).map((d, i) => ({ ...d, index: i + 1 })),
    }))
  }

  const issues = useMemo(() => validateConfig(draft), [draft])
  const errors = issues.filter((issue) => issue.severity === 'error')
  const warnings = issues.filter((issue) => issue.severity === 'warning')
  const prizes = useMemo(() => normalizePrizes(draft), [draft])
  const perNumber = prizes.reduce((sum, prize) => sum + prize.betPerNumber, 0)
  const bonusCost = draft.cashBonusConfig?.enabled ? draft.cashBonusConfig.stage1BetPerTicket : 0
  const coveragePerTicket = perNumber * Math.max(1, draft.numbersPerTicket) + bonusCost
  const marginPerTicket = draft.ticketPrice - coveragePerTicket
  const coverageRatio = draft.ticketPrice > 0 ? coveragePerTicket / draft.ticketPrice : 0
  const totalRevenue = draft.ticketPrice * draft.totalTickets
  const totalCoverage = coveragePerTicket * draft.totalTickets
  const maxCapacity = Math.floor(inventoryCapacity(draft) / Math.max(1, draft.numbersPerTicket))
  const capacityOk = draft.totalTickets <= maxCapacity
  const structuralChange =
    draft.totalDigits !== config.totalDigits ||
    draft.numbersPerTicket !== config.numbersPerTicket ||
    draft.totalTickets !== config.totalTickets ||
    draft.numberSeed !== config.numberSeed
  const riskyStructural = draft.numbersPerTicket !== config.numbersPerTicket || draft.totalDigits !== config.totalDigits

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
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo importar el respaldo.')
    } finally {
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Panel paramétrico"
        title="Configuración de la rifa"
        description="Todos los parámetros del motor son editables. El simulador muestra el impacto antes de guardar."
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
              >
                <RotateCcw className="h-4 w-4" />
                Descartar
              </Button>
            )}
            <Button onClick={save} disabled={busy || errors.length > 0}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Guardar cambios
            </Button>
          </>
        }
      />

      {error && (
        <div className="mb-4">
          <Alert tone="danger" title="No se pudo guardar">
            {error}
          </Alert>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <div className="space-y-4">
          <Card>
            <CardHeader title="Identidad de la campaña" subtitle="Datos visibles en reportes y tickets." icon={ShieldCheck} />
            <div className="grid gap-3 p-4 sm:grid-cols-2">
              <Field label="Club / entidad" className="sm:col-span-2">
                <Input value={draft.clubName} onChange={(event) => update({ clubName: event.target.value })} />
              </Field>
              <Field label="Título de la rifa" className="sm:col-span-2">
                <Input value={draft.title} onChange={(event) => update({ title: event.target.value })} />
              </Field>
              <Field label="Estado">
                <Select value={draft.status} onChange={(event) => update({ status: event.target.value as RaffleStatus })}>
                  {statusOptions().map((status) => (
                    <option key={status} value={status}>
                      {RAFFLE_STATUS_LABELS[status]}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field
                label="Cantidad de cifras del número"
                hint={`Universo de 0 a ${formatNumber(inventoryCapacity({ totalDigits: draft.totalDigits }) - 1)}`}
              >
                <Select value={draft.totalDigits} onChange={(event) => update({ totalDigits: Number(event.target.value) })}>
                  {[2, 3, 4, 5, 6].map((digits) => (
                    <option key={digits} value={digits}>
                      {digits} cifras · {formatNumber(inventoryCapacity({ totalDigits: digits }))} números
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
          </Card>

          <Card>
            <CardHeader
              title="Estructura del talonario"
              subtitle="Cantidad de boletas y números por boleta. Los cambios regeneran el inventario."
              icon={SlidersHorizontal}
            />
            <div className="grid gap-3 p-4 sm:grid-cols-3">
              <Field label="Boletas totales" hint={`Capacidad máx. ${formatNumber(maxCapacity)}`}>
                <Input
                  type="number"
                  min={1}
                  max={maxCapacity}
                  value={draft.totalTickets}
                  onChange={(event) => update({ totalTickets: Math.max(1, Number(event.target.value) || 1) })}
                  className={cn(!capacityOk && 'ring-2 ring-rose-400')}
                />
              </Field>
              <Field label="Números por boleta">
                <Input
                  type="number"
                  min={1}
                  value={draft.numbersPerTicket}
                  onChange={(event) => update({ numbersPerTicket: Math.max(1, Number(event.target.value) || 1) })}
                />
              </Field>
              <Field label="Semilla del inventario" hint="Avanzado: no cambiar sin necesidad">
                <Input
                  type="number"
                  value={draft.numberSeed}
                  onChange={(event) => update({ numberSeed: Math.max(1, Number(event.target.value) || 1) })}
                />
              </Field>
            </div>
            <div className="px-4 pb-4">
              <div className="rounded-xl bg-slate-50 px-3.5 py-2.5 text-[11px] leading-relaxed text-slate-500 ring-1 ring-inset ring-slate-100">
                Capacidad disponible: {formatNumber(maxCapacity)} boletas para {draft.numbersPerTicket} número(s)
                cada una. Boletas trabajadas actualmente: {formatNumber(tickets.filter((ticket) => ticket.historyLog.length > 0).length)}.
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader title="Finanzas y calendario" subtitle="Precio, cuotas y fechas del Bono Contado." icon={Wallet} />
            <div className="grid gap-3 p-4 sm:grid-cols-2">
              <Field label="Precio de la boleta (ARS)">
                <Input
                  type="number"
                  min={0}
                  value={draft.ticketPrice}
                  onChange={(event) => update({ ticketPrice: Math.max(0, Number(event.target.value) || 0) })}
                />
              </Field>
              <Field label="Cantidad de cuotas">
                <Input
                  type="number"
                  min={1}
                  value={draft.installmentsCount}
                  onChange={(event) => update({ installmentsCount: Math.max(1, Number(event.target.value) || 1) })}
                />
              </Field>
              <Field label="Valor de cada cuota" hint="Se calcula como precio / cuotas, editable">
                <Input
                  type="number"
                  min={0}
                  value={Math.round(draft.installmentValue)}
                  onChange={(event) => update({ installmentValue: Math.max(0, Number(event.target.value) || 0) })}
                />
              </Field>
              <Field label="Días entre cuotas" hint="Usado por el corte por mora">
                <Input
                  type="number"
                  min={1}
                  value={draft.installmentIntervalDays}
                  onChange={(event) => update({ installmentIntervalDays: Math.max(1, Number(event.target.value) || 1) })}
                />
              </Field>
              <Field label="Límite pago contado" hint="Acceso al Bono Auto">
                <Input
                  type="date"
                  value={toDateInput(draft.cashPaymentDeadline)}
                  onChange={(event) => update({ cashPaymentDeadline: fromDateInput(event.target.value) })}
                />
              </Field>
              <Field label="Fecha del sorteo">
                <Input
                  type="date"
                  value={toDateInput(draft.drawDate)}
                  onChange={(event) => update({ drawDate: fromDateInput(event.target.value) })}
                />
              </Field>
              <Field label="Tope de banca por número (ARS)" hint="Alerta para dividir jugadas en la agencia">
                <Input
                  type="number"
                  min={0}
                  value={draft.maxBetPerNumberAlert}
                  onChange={(event) => update({ maxBetPerNumberAlert: Math.max(0, Number(event.target.value) || 0) })}
                />
              </Field>
            </div>
          </Card>

          <Card>
            <CardHeader
              title="Sorteos programados (mensuales y final)"
              subtitle="Definí fecha, premio y cobertura por boleta de cada sorteo. La elegibilidad mensual usa pagos registrados (cuota 1 → Mes 1, etc.)."
              icon={CalendarClock}
              actions={
                <Button variant="secondary" size="sm" onClick={addMonthlyDraw}>
                  <Plus className="h-3.5 w-3.5" />
                  Agregar sorteo
                </Button>
              }
            />
            <div className="space-y-3 p-4">
              {(draft.monthlyDraws ?? []).length === 0 && (
                <p className="text-xs text-slate-500">No hay sorteos programados. Agregá al menos uno (el último se tratará como Final).</p>
              )}
              {(draft.monthlyDraws ?? []).map((draw, idx) => (
                <div key={idx} className="rounded-2xl bg-slate-50 p-3.5 ring-1 ring-inset ring-slate-200">
                  <div className="grid gap-2.5 sm:grid-cols-12">
                    <Field label="Etiqueta" className="sm:col-span-3">
                      <Input value={draw.label} onChange={(e) => updateMonthlyDraw(idx, { label: e.target.value })} />
                    </Field>
                    <Field label="Tipo" className="sm:col-span-2">
                      <Select value={draw.kind} onChange={(e) => updateMonthlyDraw(idx, { kind: e.target.value as 'MONTHLY' | 'FINAL' })}>
                        <option value="MONTHLY">Mensual</option>
                        <option value="FINAL">Final</option>
                      </Select>
                    </Field>
                    <Field label="Fecha" className="sm:col-span-3">
                      <Input type="date" value={toDateInput(draw.drawDate || '')} onChange={(e) => updateMonthlyDraw(idx, { drawDate: fromDateInput(e.target.value) })} />
                    </Field>
                    <Field label="Premio (ARS)" className="sm:col-span-2">
                      <Input type="number" min={0} value={draw.prizeValue ?? 0} onChange={(e) => updateMonthlyDraw(idx, { prizeValue: Math.max(0, Number(e.target.value) || 0) })} />
                    </Field>
                    <div className="flex items-end sm:col-span-2">
                      <Button variant="ghost" size="icon-sm" className="text-rose-500 hover:bg-rose-50" onClick={() => removeMonthlyDraw(idx)} aria-label="Eliminar sorteo">
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                    <Field label="Descripción premio" className="sm:col-span-6">
                      <Input value={draw.prizeDescription ?? ''} onChange={(e) => updateMonthlyDraw(idx, { prizeDescription: e.target.value })} placeholder="Ej. $350.000 cabeza" />
                    </Field>
                    <Field label="Apuesta por número (ARS)" className="sm:col-span-3" hint="Costo de cobertura por número en este sorteo">
                      <Input type="number" min={0} value={draw.betPerNumber ?? 0} onChange={(e) => updateMonthlyDraw(idx, { betPerNumber: Math.max(0, Number(e.target.value) || 0) })} />
                    </Field>
                    <Field label="Números cubiertos/boleta" className="sm:col-span-3" hint="Por defecto: números por boleta">
                      <Input type="number" min={1} value={draw.numbersCoveredPerTicket ?? draft.numbersPerTicket ?? 1} onChange={(e) => updateMonthlyDraw(idx, { numbersCoveredPerTicket: Math.max(1, Number(e.target.value) || 1) })} />
                    </Field>
                  </div>
                </div>
              ))}
            </div>
          </Card>

          <Card>
            <CardHeader
              title="Tabla de premios"
              subtitle="Multiplicador efectivo = base / ubicaciones · Apuesta por número = valor / multiplicador efectivo."
              icon={Trophy}
              actions={
                <Button variant="secondary" size="sm" onClick={addPrize}>
                  <Plus className="h-3.5 w-3.5" />
                  Agregar premio
                </Button>
              }
            />
            <div className="space-y-3 p-4">
              {prizes.map((prize, index) => (
                <div key={prize.id} className="rounded-2xl bg-slate-50 p-3.5 ring-1 ring-inset ring-slate-200">
                  <div className="grid gap-2.5 sm:grid-cols-12">
                    <Field label="Puesto" className="sm:col-span-3">
                      <Input
                        value={prize.rankLabel}
                        onChange={(event) => updatePrize(index, { rankLabel: event.target.value })}
                      />
                    </Field>
                    <Field label="Descripción" className="sm:col-span-5">
                      <Input
                        value={prize.description}
                        onChange={(event) => updatePrize(index, { description: event.target.value })}
                        placeholder="Ej. Cuatriciclo 250cc 0km"
                      />
                    </Field>
                    <Field label="Valor (ARS)" className="sm:col-span-3">
                      <Input
                        type="number"
                        min={0}
                        value={prize.marketValue}
                        onChange={(event) => updatePrize(index, { marketValue: Math.max(0, Number(event.target.value) || 0) })}
                      />
                    </Field>
                    <div className="flex items-end sm:col-span-1">
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        className="text-rose-500 hover:bg-rose-50"
                        onClick={() => removePrize(index)}
                        disabled={draft.prizes.length <= 1}
                        aria-label="Eliminar premio"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                    <Field label="Ubicaciones" className="sm:col-span-2" hint="1 = cabeza, 6 = 1° al 6°">
                      <Input
                        type="number"
                        min={1}
                        value={prize.lotteryLocations}
                        onChange={(event) => updatePrize(index, { lotteryLocations: Math.max(1, Number(event.target.value) || 1) })}
                      />
                    </Field>
                    <Field label="Multiplicador base" className="sm:col-span-3" hint="4 cifras: 3500 · 3: 600 · 2: 70">
                      <Input
                        type="number"
                        min={1}
                        value={prize.baseMultiplier}
                        onChange={(event) => updatePrize(index, { baseMultiplier: Math.max(1, Number(event.target.value) || 1) })}
                      />
                    </Field>
                    <div className="sm:col-span-7">
                      <span className="label">Cálculo automático</span>
                      <div className="flex h-[42px] items-center gap-3 rounded-xl bg-white px-3 text-xs ring-1 ring-inset ring-slate-200">
                        <span className="text-slate-500">
                          Multiplicador efectivo{' '}
                          <strong className="text-slate-800">{prize.effectiveMultiplier.toFixed(2)}</strong>
                        </span>
                        <span className="h-3 w-px bg-slate-200" />
                        <span className="text-slate-500">
                          Apuesta / número{' '}
                          <strong className="font-semibold text-pitch-700">{formatARS(prize.betPerNumber)}</strong>
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
              <div className="flex items-center justify-between rounded-xl bg-pitch-50 px-4 py-3 ring-1 ring-inset ring-pitch-100">
                <span className="text-xs font-medium text-pitch-900">
                  Costo por número (todas las posiciones)
                </span>
                <span className="font-display text-base font-bold text-pitch-900">{formatARS(perNumber)}</span>
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader title="Bono Contado — premio estímulo" subtitle="Flujo en dos etapas: Vespertina y Nocturna." icon={Sparkles} />
            <div className="p-4">
              <Toggle
                checked={Boolean(draft.cashBonusConfig?.enabled)}
                onChange={(value) => updateBonus({ enabled: value })}
                label="Habilitar Bono Contado"
                description="Solo para boletas 100% pagas antes de la fecha límite."
              />
              {draft.cashBonusConfig?.enabled && (
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <Field label="Premio estímulo" className="sm:col-span-2">
                    <Input
                      value={draft.cashBonusConfig.prizeDescription}
                      onChange={(event) => updateBonus({ prizeDescription: event.target.value })}
                      placeholder="Ej. Auto 0km / Camioneta"
                    />
                  </Field>
                  <Field label="Valor objetivo (ARS)">
                    <Input
                      type="number"
                      min={0}
                      value={draft.cashBonusConfig.targetPrizeValue}
                      onChange={(event) => updateBonus({ targetPrizeValue: Math.max(0, Number(event.target.value) || 0) })}
                    />
                  </Field>
                  <Field label="Apuesta por boleta etapa 1 (ARS)">
                    <Input
                      type="number"
                      min={0}
                      value={draft.cashBonusConfig.stage1BetPerTicket}
                      onChange={(event) => updateBonus({ stage1BetPerTicket: Math.max(0, Number(event.target.value) || 0) })}
                    />
                  </Field>
                  <Field label="Cifras etapa 1 (Vespertina)">
                    <Input
                      type="number"
                      min={1}
                      max={draft.totalDigits}
                      value={draft.cashBonusConfig.stage1Digits}
                      onChange={(event) => updateBonus({ stage1Digits: Math.min(draft.totalDigits, Math.max(1, Number(event.target.value) || 1)) })}
                    />
                  </Field>
                  <Field label="Multiplicador etapa 1">
                    <Input
                      type="number"
                      min={1}
                      value={draft.cashBonusConfig.stage1Multiplier}
                      onChange={(event) => updateBonus({ stage1Multiplier: Math.max(1, Number(event.target.value) || 1) })}
                    />
                  </Field>
                  <Field label="Cifras etapa 2 (Nocturna)">
                    <Input
                      type="number"
                      min={1}
                      max={draft.totalDigits}
                      value={draft.cashBonusConfig.stage2Digits}
                      onChange={(event) => updateBonus({ stage2Digits: Math.min(draft.totalDigits, Math.max(1, Number(event.target.value) || 1)) })}
                    />
                  </Field>
                  <Field label="Multiplicador etapa 2">
                    <Input
                      type="number"
                      min={1}
                      value={draft.cashBonusConfig.stage2Multiplier}
                      onChange={(event) => updateBonus({ stage2Multiplier: Math.max(1, Number(event.target.value) || 1) })}
                    />
                  </Field>
                </div>
              )}
            </div>
          </Card>

          <Card>
            <CardHeader title="Premio cumplidor puntual (opcional)" subtitle="Extra para quienes pagan todas las cuotas en fecha (según tu regla)." icon={Sparkles} />
            <div className="p-4">
              <Toggle
                checked={Boolean(draft.punctualPrizeConfig?.enabled)}
                onChange={(value) => updatePunctual({ enabled: value })}
                label="Habilitar premio cumplidor"
                description="Cobertura adicional configurada por ti (informativo en esta versión)."
              />
              {draft.punctualPrizeConfig?.enabled && (
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <Field label="Descripción" className="sm:col-span-2">
                    <Input
                      value={draft.punctualPrizeConfig?.description ?? ''}
                      onChange={(event) => updatePunctual({ description: event.target.value })}
                      placeholder="Ej. 3er número para el pozo final"
                    />
                  </Field>
                  <Field label="Aporte/cobertura por boleta (ARS)">
                    <Input
                      type="number"
                      min={0}
                      value={draft.punctualPrizeConfig?.betPerTicket ?? 0}
                      onChange={(event) => updatePunctual({ betPerTicket: Math.max(0, Number(event.target.value) || 0) })}
                    />
                  </Field>
                </div>
              )}
            </div>
          </Card>
        </div>

        <div className="space-y-4 lg:sticky lg:top-6 lg:self-start">
          <Card className="overflow-hidden">
            <div className="bg-gradient-to-br from-pitch-950 to-pitch-800 px-5 py-4 text-white">
              <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-pitch-200">
                <Sparkles className="h-3.5 w-3.5" />
                Simulador en vivo
              </p>
              <p className="mt-1.5 font-display text-2xl font-bold">
                {formatARS(marginPerTicket)}
                <span className="ml-1 text-xs font-medium text-pitch-200/70">por boleta</span>
              </p>
              <p className="mt-0.5 text-[11px] text-pitch-200/70">
                {marginPerTicket >= 0 ? 'Margen bruto antes de gastos' : 'Déficit por boleta'}
              </p>
            </div>
            <div className="p-4">
              <div className="space-y-2 text-xs">
                <SimRow label="Precio de boleta" value={formatARS(draft.ticketPrice)} />
                <SimRow label={`Costo de cobertura (${draft.numbersPerTicket} números)`} value={`− ${formatARS(coveragePerTicket)}`} />
                {bonusCost > 0 && <SimRow label="Incluye Bono Contado" value={formatARS(bonusCost)} muted />}
                <div className="border-t border-slate-100 pt-2">
                  <SimRow label="Margen por boleta" value={formatARS(marginPerTicket)} strong />
                </div>
              </div>

              <div className="mt-4">
                <div className="mb-1 flex items-center justify-between text-[11px] text-slate-500">
                  <span>Cobertura sobre precio</span>
                  <span
                    className={cn(
                      'font-semibold',
                      coverageRatio > 1 ? 'text-rose-600' : coverageRatio > 0.75 ? 'text-amber-600' : 'text-emerald-600',
                    )}
                  >
                    {formatPercent(coverageRatio, 1)}
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-slate-200">
                  <div
                    className={cn(
                      'h-full rounded-full transition-all',
                      coverageRatio > 1 ? 'bg-rose-500' : coverageRatio > 0.75 ? 'bg-amber-500' : 'bg-emerald-500',
                    )}
                    style={{ width: `${Math.min(100, coverageRatio * 100)}%` }}
                  />
                </div>
                <p className="mt-2 text-[10px] leading-relaxed text-slate-500">
                  Con {formatPercent(Math.min(1, coverageRatio), 0)} de las boletas vendidas se financia
                  la cobertura total (escenario sin mora).
                </p>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2">
                <SimBox label="Recaudación potencial" value={formatARS(totalRevenue)} />
                <SimBox label="Cobertura total" value={formatARS(totalCoverage)} />
                <SimBox label="Margen potencial" value={formatARS(totalRevenue - totalCoverage)} tone={totalRevenue - totalCoverage >= 0 ? 'green' : 'red'} />
                <SimBox label="Boletas" value={formatNumber(draft.totalTickets)} />
              </div>

              {!capacityOk && (
                <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-[11px] font-medium text-rose-700">
                  La cantidad de boletas supera la capacidad del universo de números.
                </p>
              )}
            </div>
          </Card>

          {(errors.length > 0 || warnings.length > 0) && (
            <Card>
              <CardHeader
                title="Validación"
                subtitle={`${errors.length} error(es) · ${warnings.length} advertencia(s)`}
                icon={AlertTriangle}
              />
              <div className="space-y-2 p-4">
                {[...errors, ...warnings].slice(0, 8).map((issue, index) => (
                  <div
                    key={`${issue.field}-${index}`}
                    className={cn(
                      'rounded-lg px-3 py-2 text-[11px] leading-relaxed ring-1 ring-inset',
                      issue.severity === 'error'
                        ? 'bg-rose-50 text-rose-800 ring-rose-200'
                        : 'bg-amber-50 text-amber-800 ring-amber-200',
                    )}
                  >
                    <strong className="font-semibold capitalize">{issue.field.replaceAll('.', ' › ')}:</strong>{' '}
                    {issue.message}
                  </div>
                ))}
                {errors.length === 0 && warnings.length === 0 && (
                  <p className="rounded-lg bg-emerald-50 px-3 py-2 text-[11px] text-emerald-800">
                    Configuración consistente.
                  </p>
                )}
              </div>
            </Card>
          )}

          <Card>
            <CardHeader title="Datos y respaldo" subtitle="Exportá antes de cambios masivos." icon={Database} />
            <div className="space-y-2 p-4">
              <Button
                variant="secondary"
                className="w-full justify-start"
                onClick={() =>
                  exportSnapshotFile({ version: 1, config, tickets, sellers, ledger })
                }
              >
                <Download className="h-4 w-4" />
                Exportar respaldo JSON
              </Button>
              <Button
                variant="secondary"
                className="w-full justify-start"
                onClick={() => fileRef.current?.click()}
              >
                <Upload className="h-4 w-4" />
                Importar respaldo JSON
              </Button>
              <input
                ref={fileRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={(event) => onImportFile(event.target.files?.[0])}
              />
              <div className="my-2 h-px bg-slate-100" />
              <p className="px-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                Brief para folleto (IA)
              </p>
              <Button
                variant="secondary"
                className="w-full justify-start"
                onClick={() => {
                  downloadFlyerBriefMarkdown(draft)
                  notify('Brief en Markdown descargado. Podés pegárselo a una IA para generar el folleto.', 'success')
                }}
              >
                <Download className="h-4 w-4" />
                Descargar brief (Markdown)
              </Button>
              <Button
                variant="secondary"
                className="w-full justify-start"
                onClick={async () => {
                  await exportFlyerBriefPDF(draft)
                  notify('Brief en PDF descargado.', 'success')
                }}
              >
                <Download className="h-4 w-4" />
                Descargar brief (PDF)
              </Button>
              <div className="my-2 h-px bg-slate-100" />
              <Button variant="amber" className="w-full justify-start" onClick={() => setConfirmDemo(true)}>
                <Sparkles className="h-4 w-4" />
                Cargar datos de prueba
              </Button>
              <Button variant="danger" className="w-full justify-start" onClick={() => setConfirmReset(true)}>
                <RotateCcw className="h-4 w-4" />
                Reiniciar rifa desde cero
              </Button>
              {dirty && (
                <div className="mt-2 flex items-center justify-between rounded-lg bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
                  <span className="flex items-center gap-1.5">
                    <CalendarClock className="h-3.5 w-3.5" />
                    Hay cambios sin guardar
                  </span>
                  <button type="button" className="font-semibold underline" onClick={save}>
                    Guardar
                  </button>
                </div>
              )}
            </div>
          </Card>

          <div className="rounded-xl bg-slate-100 px-4 py-3 text-[10px] leading-relaxed text-slate-500">
            Los cambios estructurales (cifras, números por boleta, cantidad de boletas o semilla)
            regeneran el inventario. Las boletas ya trabajadas conservan sus números siempre que la
            estructura lo permita.
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={confirmStructural}
        onClose={() => setConfirmStructural(false)}
        title="Confirmar cambio estructural"
        description={
          riskyStructural
            ? 'Estás cambiando las cifras o la cantidad de números por boleta. Las boletas trabajadas podrían quedar inconsistentes y se bloqueará el guardado si eso ocurre. Revisá el inventario antes de continuar.'
            : 'La cantidad de boletas o la semilla del inventario cambiarán. Las boletas ya trabajadas conservan sus números; las nuevas se generan de forma determinística.'
        }
        confirmLabel="Guardar y regenerar"
        tone="amber"
        onConfirm={persistDraft}
      />

      <ConfirmDialog
        open={confirmDemo}
        onClose={() => setConfirmDemo(false)}
        title="Reemplazar todo con datos de prueba"
        description="Se borra la rifa actual (boletas, vendedores e historial) y se cargan 50 boletas simuladas con cobertura lista para validar. Exportá un respaldo antes si querés conservar los datos."
        confirmLabel="Cargar demo"
        tone="amber"
        onConfirm={async () => {
          await loadDemo()
        }}
      />

      <ConfirmDialog
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        title="Reiniciar la rifa desde cero"
        description="Se elimina toda la información actual y se crea una rifa vacía con la configuración por defecto. Esta acción no se puede deshacer."
        confirmLabel="Reiniciar rifa"
        onConfirm={async () => {
          await createBlank()
        }}
      />
    </div>
  )
}

function SimRow({
  label,
  value,
  muted,
  strong,
}: {
  label: string
  value: string
  muted?: boolean
  strong?: boolean
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className={cn('text-slate-500', muted && 'text-slate-400')}>{label}</span>
      <span
        className={cn(
          'tabular-nums text-slate-700',
          muted && 'text-slate-400',
          strong && 'text-sm font-bold text-slate-900',
        )}
      >
        {value}
      </span>
    </div>
  )
}

function SimBox({ label, value, tone }: { label: string; value: string; tone?: 'green' | 'red' }) {
  return (
    <div className="rounded-xl bg-slate-50 px-3 py-2.5 ring-1 ring-inset ring-slate-100">
      <p className="text-[9px] font-semibold uppercase tracking-wide text-slate-400">{label}</p>
      <p
        className={cn(
          'mt-0.5 text-sm font-bold tabular-nums',
          tone === 'green' ? 'text-emerald-700' : tone === 'red' ? 'text-rose-600' : 'text-slate-800',
        )}
      >
        {value}
      </p>
    </div>
  )
}
