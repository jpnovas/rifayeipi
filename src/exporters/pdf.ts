import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import type {
  CashBonusResolution,
  CashBonusStage1Line,
  CoverageLine,
  CoverageSummary,
  NumberExposure,
  RaffleConfig,
} from '../domain/types'
import { formatARS, formatDate } from '../domain/format'

function slug(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40)
}

function header(doc: jsPDF, config: RaffleConfig, subtitle: string): number {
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
  doc.text(`Sorteo: ${formatDate(config.drawDate)}`, doc.internal.pageSize.getWidth() - 14, 12, {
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
      `RifaBlindada Club · Planilla de cobertura · Página ${i} de ${pages}`,
      doc.internal.pageSize.getWidth() / 2,
      doc.internal.pageSize.getHeight() - 8,
      { align: 'center' },
    )
  }
}

const GREEN = [16, 104, 68] as const
const AMBER = [180, 83, 9] as const
const SLATE = [51, 65, 85] as const

export function exportCoveragePDF(
  config: RaffleConfig,
  summary: CoverageSummary,
  lines: CoverageLine[],
  exposures: NumberExposure[],
  stage1: CashBonusStage1Line[],
  resolution: CashBonusResolution | null,
): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' })
  let cursor = header(doc, config, 'Central de cobertura — planilla para agencia')

  doc.setFontSize(10)
  doc.setFont('helvetica', 'bold')
  doc.text(`Resumen: ${summary.coveredTickets} boletas pagas · ${summary.totalNumbers} números`, 14, cursor)
  cursor += 6
  doc.setFont('helvetica', 'normal')
  doc.text(
    `Cobertura base ${formatARS(summary.baseCost)} · Bono Contado ${formatARS(summary.cashBonusCost)} · Total ${formatARS(summary.totalCost)} · Tope por número ${formatARS(config.maxBetPerNumberAlert)}`,
    14,
    cursor,
  )
  cursor += 8

  const rankOrder = [...new Set(lines.map((line) => line.rankLabel))]
  for (const rank of rankOrder) {
    const rankLines = lines.filter((line) => line.rankLabel === rank)
    autoTable(doc, {
      startY: cursor,
      head: [[`${rank} — ${rankLines[0]?.prizeDescription ?? ''}`, 'Número', 'Apostar', 'Boletas']],
      body: rankLines.map((line, index) => [
        String(index + 1),
        line.number,
        formatARS(line.amount),
        line.ticketNumbers.join(' / '),
      ]),
      styles: { fontSize: 8, cellPadding: 1.6 },
      headStyles: { fillColor: [...GREEN], textColor: 255 },
      alternateRowStyles: { fillColor: [240, 253, 244] },
      columnStyles: {
        0: { cellWidth: 14 },
        1: { fontStyle: 'bold', cellWidth: 30 },
        2: { halign: 'right', cellWidth: 34 },
      },
      margin: { left: 14, right: 14 },
      didDrawPage: () => {
        cursor = 38
      },
    })
    cursor = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? cursor
    cursor += 6
    if (cursor > doc.internal.pageSize.getHeight() - 30) {
      doc.addPage()
      cursor = 20
    }
  }

  const alerts = exposures.filter((exposure) => exposure.overLimit)
  if (alerts.length > 0) {
    if (cursor > doc.internal.pageSize.getHeight() - 45) {
      doc.addPage()
      cursor = 20
    }
    autoTable(doc, {
      startY: cursor,
      head: [['⚠ Números que superan el tope de banca', 'Total expuesto', 'Sugerencia']],
      body: alerts.map((exposure) => [
        exposure.number,
        formatARS(exposure.totalAmount),
        'Dividir en 2 tickets / agencias distintas',
      ]),
      styles: { fontSize: 8, cellPadding: 2 },
      headStyles: { fillColor: [...AMBER], textColor: 255 },
      margin: { left: 14, right: 14 },
    })
    cursor = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? cursor
    cursor += 6
  }

  if (config.cashBonusConfig?.enabled && stage1.length > 0) {
    if (cursor > doc.internal.pageSize.getHeight() - 50) {
      doc.addPage()
      cursor = 20
    }
    autoTable(doc, {
      startY: cursor,
      head: [['Bono Contado — Etapa 1 (Vespertina)', 'Número', 'Apostar', 'Veces', 'Compradores']],
      body: stage1.map((line, index) => [
        String(index + 1),
        line.number2,
        formatARS(line.amount),
        String(line.timesChosen),
        line.buyers.join(' / '),
      ]),
      styles: { fontSize: 8, cellPadding: 1.6 },
      headStyles: { fillColor: [...SLATE], textColor: 255 },
      margin: { left: 14, right: 14 },
    })
    cursor = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? cursor
    cursor += 6
  }

  if (resolution && resolution.lines.length > 0) {
    if (cursor > doc.internal.pageSize.getHeight() - 50) {
      doc.addPage()
      cursor = 20
    }
    autoTable(doc, {
      startY: cursor,
      head: [
        [
          `Bono Contado — Etapa 2 (Nocturna) · Ganó ${resolution.winning2} en Vespertina`,
          'Número',
          'Reinvertir',
          'Boletas',
        ],
      ],
      body: resolution.lines.map((line, index) => [
        String(index + 1),
        line.number4,
        formatARS(line.amount),
        line.ticketNumbers.join(' / '),
      ]),
      styles: { fontSize: 8, cellPadding: 1.6 },
      headStyles: { fillColor: [...GREEN], textColor: 255 },
      margin: { left: 14, right: 14 },
    })
    cursor = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? cursor
  }

  footer(doc)
  doc.save(`${slug(config.title)}-planilla-cobertura.pdf`)
}

export function exportCollectionPDF(
  config: RaffleConfig,
  summary: CoverageSummary,
  lines: CoverageLine[],
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
  let cursor = header(doc, config, 'Cobranza y cobertura')
  doc.setFontSize(10)
  doc.text(
    `Boletas pagas: ${summary.coveredTickets} · Costo de cobertura: ${formatARS(summary.totalCost)}`,
    14,
    cursor,
  )
  cursor += 8
  const rankOrder = [...new Set(lines.map((line) => line.rankLabel))]
  for (const rank of rankOrder) {
    const rankLines = lines.filter((line) => line.rankLabel === rank)
    autoTable(doc, {
      startY: cursor,
      head: [[rank, 'Número', 'Monto']],
      body: rankLines.map((line) => [line.prizeDescription, line.number, formatARS(line.amount)]),
      styles: { fontSize: 8 },
      headStyles: { fillColor: [...GREEN], textColor: 255 },
      margin: { left: 14, right: 14 },
    })
    cursor = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? cursor
    cursor += 5
  }
  footer(doc)
  doc.save(`${slug(config.title)}-cobranza.pdf`)
}
