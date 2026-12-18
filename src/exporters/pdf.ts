import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import type { AgencyDayPlan, RaffleConfig } from '../domain/types'
import { formatARS, formatDate } from '../domain/format'
import {
  CONDICION_PARTICIPACION_LABELS,
  REGLA_GANADORES_LABELS,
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

function header(doc: jsPDF, config: RaffleConfig, subtitle: string, dateLabel: string): number {
  doc.setFillColor(14, 68, 49)
  doc.rect(0, 0, doc.internal.pageSize.getWidth(), 30, 'F')
  doc.setTextColor(255, 255, 255)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(16)
  doc.text('RifaBlindada Club', 14, 12)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10)
  doc.text(config.clubName, 14, 19)
  doc.text(subtitle, 14, 25)
  doc.setFontSize(9)
  doc.text(`Jugada: ${dateLabel}`, doc.internal.pageSize.getWidth() - 14, 12, {
    align: 'right',
  })
  doc.text(`Emitido: ${new Date().toLocaleString('es-AR')}`, doc.internal.pageSize.getWidth() - 14, 19, {
    align: 'right',
  })
  doc.setTextColor(15, 23, 42)
  return 38
}

function footer(doc: jsPDF): void {
  const pages = doc.getNumberOfPages()
  for (let i = 1; i <= pages; i += 1) {
    doc.setPage(i)
    doc.setFontSize(8)
    doc.setTextColor(100, 116, 139)
    doc.text(
      `RifaBlindada Club · Centro de Jugada Agencia · Página ${i} de ${pages}`,
      doc.internal.pageSize.getWidth() / 2,
      doc.internal.pageSize.getHeight() - 8,
      { align: 'center' },
    )
  }
}

const GREEN = [16, 104, 68] as const
const SKY = [3, 105, 161] as const

export function exportAgencyDayPDF(
  config: RaffleConfig,
  dayPlan: AgencyDayPlan,
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
  const dateLabel = formatDate(`${dayPlan.fecha}T12:00:00`)
  let cursor = header(
    doc,
    config,
    'Centro de Jugada — planilla para agencia',
    dateLabel,
  )

  doc.setFontSize(10)
  doc.setFont('helvetica', 'bold')
  doc.text(
    `${dayPlan.planes.length} premio(s) · ${dayPlan.totalLineas} terminaciones · ${dayPlan.boletasElegibles} boleta(s) elegible(s)`,
    14,
    cursor,
  )
  cursor += 5.5
  doc.setFont('helvetica', 'normal')
  doc.text(
    `Apuesta mínima en agencia ${formatARS(config.apuestaMinimaAgencia)} (por terminación) · Costo total del día ${formatARS(dayPlan.costoTotal)}`,
    14,
    cursor,
  )
  cursor += 8

  if (dayPlan.planes.length === 0) {
    doc.setFontSize(10)
    doc.setTextColor(100, 116, 139)
    doc.text('No hay premios programados para esta fecha.', 14, cursor)
    footer(doc)
    doc.save(`${slug(config.title)}-jugada-agencia-${dayPlan.fecha}.pdf`)
    return
  }

  for (const plan of dayPlan.planes) {
    if (cursor > doc.internal.pageSize.getHeight() - 45) {
      doc.addPage()
      cursor = 20
    }
    doc.setFontSize(11)
    doc.setFont('helvetica', 'bold')
    doc.setTextColor(15, 23, 42)
    doc.text(
      `${TURNO_LABELS[plan.prize.turnoLoteria]} · ${plan.prize.nombre}`,
      14,
      cursor,
    )
    cursor += 5
    doc.setFontSize(8.5)
    doc.setFont('helvetica', 'normal')
    doc.setTextColor(71, 85, 105)
    doc.text(
      `Premio ${formatARS(plan.prize.montoPremio)} · ${plan.prize.digitos} cifra(s) (×${plan.multiplicador}) · ${REGLA_GANADORES_LABELS[plan.prize.reglaGanadores].split(' (')[0]} · ${CONDICION_PARTICIPACION_LABELS[plan.prize.condicionParticipacion]}`,
      14,
      cursor,
    )
    cursor += 4.5
    doc.text(
      `Apuesta ideal ${formatARS(plan.apuestaUnitariaIdeal, true)} · ${plan.boletasElegibles} boleta(s) elegible(s) · Costo ${formatARS(plan.costoTotal)}`,
      14,
      cursor,
    )
    cursor += 3

    if (plan.lineas.length > 0 && plan.minimoAplicado) {
      const note =
        plan.prize.reglaGanadores === 'A_REPARTIR'
          ? `Mínimo de agencia aplicado: en A repartir se considera una sola apuesta por terminación. La apuesta ideal es ${formatARS(
              plan.apuestaUnitariaIdeal,
              true,
            )} por terminación y se completó a ${formatARS(
              config.apuestaMinimaAgencia,
              true,
            )} por cada una de las ${plan.lineas.length} terminación(es); costo total ${formatARS(
              plan.costoTotal,
              true,
            )}.`
          : `Mínimo de agencia aplicado en ${plan.lineasConMinimoAplicado} de ${plan.lineas.length} terminación(es): en Individual la apuesta ideal (${formatARS(
              plan.apuestaUnitariaIdeal,
              true,
            )}) se multiplica por la cantidad de números de cada terminación; base ideal ${formatARS(
              plan.costoIdeal,
              true,
            )} → costo total ${formatARS(plan.costoTotal, true)} (mínimo ${formatARS(
              config.apuestaMinimaAgencia,
              true,
            )} por terminación).`
      const noteLines = doc.splitTextToSize(note, doc.internal.pageSize.getWidth() - 28) as string[]
      doc.setTextColor(...SKY)
      doc.setFont('helvetica', 'bold')
      doc.text(noteLines, 14, cursor + 3)
      doc.setTextColor(15, 23, 42)
      doc.setFont('helvetica', 'normal')
      cursor += 2 + noteLines.length * 4
    } else if (plan.lineas.length > 0 && !plan.valido) {
      const note = `En Individual la apuesta ideal (${formatARS(
        plan.apuestaUnitariaIdeal,
        true,
      )}) se multiplica por la cantidad de números de cada terminación; el total de ${formatARS(
        plan.costoTotal,
        true,
      )} alcanza el mínimo de ${formatARS(
        config.apuestaMinimaAgencia,
        true,
      )} por terminación sin completar terminaciones.`
      const noteLines = doc.splitTextToSize(note, doc.internal.pageSize.getWidth() - 28) as string[]
      doc.setTextColor(...GREEN)
      doc.setFont('helvetica', 'normal')
      doc.text(noteLines, 14, cursor + 3)
      doc.setTextColor(15, 23, 42)
      cursor += 2 + noteLines.length * 4
    }

    if (plan.lineas.length === 0) {
      doc.setFontSize(8.5)
      doc.setTextColor(100, 116, 139)
      doc.text('Sin boletas elegibles para esta condición.', 14, cursor + 4)
      cursor += 10
      continue
    }

    const headFill = plan.minimoAplicado ? SKY : GREEN
    autoTable(doc, {
      startY: cursor + 2,
      head: [['Número / Terminación', 'Cantidad de números', 'Monto a apostar ($)']],
      body: plan.lineas.map((line) => [
        line.terminacion,
        String(line.cantidadNumeros),
        formatARS(line.montoAApostar, true),
      ]),
      styles: { fontSize: 8.5, cellPadding: 1.8 },
      headStyles: { fillColor: [...headFill], textColor: 255 },
      alternateRowStyles: { fillColor: [240, 253, 244] },
      columnStyles: {
        0: { fontStyle: 'bold', halign: 'center', cellWidth: 55 },
        1: { halign: 'center', cellWidth: 45 },
        2: { halign: 'right' },
      },
      margin: { left: 14, right: 14 },
    })
    cursor =
      (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? cursor
    cursor += 8
  }

  if (cursor > doc.internal.pageSize.getHeight() - 25) {
    doc.addPage()
    cursor = 20
  }
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(11)
  doc.text(`TOTAL A APOSTAR EN AGENCIA: ${formatARS(dayPlan.costoTotal, true)}`, 14, cursor)
  footer(doc)
  doc.save(`${slug(config.title)}-jugada-agencia-${dayPlan.fecha}.pdf`)
}
