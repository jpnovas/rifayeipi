import type { RaffleConfig } from '../domain/types'
import { formatARS, formatDateLong } from '../domain/format'
import { normalizePrizes } from '../domain/coverageEngine'

function slug(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40)
}

export function buildFlyerBriefMarkdown(config: RaffleConfig): string {
  const prizes = normalizePrizes(config)
  const totalPrizeValue = prizes.reduce((sum, p) => sum + p.marketValue, 0)
  const bonus = config.cashBonusConfig
  const lines: string[] = []

  lines.push(`# Brief para folleto de venta - ${config.title}`)
  lines.push('')
  lines.push('> Documento generado por RifaBlindada Club. Podés pegar este texto en una IA para que genere el texto/diseño de un folleto de venta (WhatsApp, Instagram, impreso).')
  lines.push('')
  lines.push('## Objetivo del folleto')
  lines.push('- Vender boletas de la rifa de forma clara y confiable.')
  lines.push('- Mostrar premios, precio, forma de pago y fecha del sorteo.')
  lines.push('- Tono sugerido: cercano, confiable, de club/comunidad, simple.')
  lines.push('')
  lines.push('## Datos de la rifa')
  lines.push(`- Entidad/Club: ${config.clubName}`)
  lines.push(`- Nombre de la rifa: ${config.title}`)
  lines.push(`- Fecha del sorteo: ${formatDateLong(config.drawDate)}`)
  lines.push(`- Quiniela: Quiniela Nacional (Argentina)`)
  lines.push(`- Horarios de referencia: Vespertina 18:00 / Nocturna 21:00 (lunes a sábados)`)
  lines.push(`- Precio por boleta: ${formatARS(config.ticketPrice)}`)
  lines.push(`- Números por boleta: ${config.numbersPerTicket}`)
  lines.push(`- Cantidad de cifras por número: ${config.totalDigits}`)
  lines.push(`- Total de boletas: ${config.totalTickets}`)
  lines.push('')
  lines.push('## Formas de pago')
  lines.push(`- Contado: ${formatARS(config.ticketPrice)} (pago único)`)
  lines.push(`- Cuotas: ${config.installmentsCount} cuotas de ${formatARS(config.installmentValue)} (cada ${config.installmentIntervalDays} días)`)
  lines.push(`- Fecha límite pago contado (para bono): ${formatDateLong(config.cashPaymentDeadline)}`)
  lines.push('')
  lines.push('## Premios')
  lines.push(`Valor total de premios: ${formatARS(totalPrizeValue)}`)
  lines.push('')
  prizes.forEach((p, i) => {
    lines.push(`${i + 1}. **${p.rankLabel}**: ${p.description || 'Premio'} — ${formatARS(p.marketValue)}`)
  })
  lines.push('')
  if (bonus?.enabled) {
    lines.push('## Bono Contado (premio estímulo)')
    lines.push(`- Premio estímulo: ${bonus.prizeDescription || 'Bono Contado'}`)
    lines.push(`- Valor objetivo: ${formatARS(bonus.targetPrizeValue)}`)
    lines.push('- Aplica a quienes pagan la boleta al contado antes de la fecha límite.')
    lines.push('- Mecánica: se juega en 2 etapas (Vespertina y Nocturna) según números elegidos por el comprador.')
    lines.push(`- Fecha límite para acceder: ${formatDateLong(config.cashPaymentDeadline)}`)
    lines.push('')
  }
  lines.push('## Texto base sugerido (para que la IA lo adapte)')
  lines.push(`"${config.clubName} lanza ${config.title}.`)
  lines.push(`Participás por premios increíbles (${prizes.map(p => p.description || p.rankLabel).join(', ')}).`)
  lines.push(`Boleta: ${formatARS(config.ticketPrice)} (${config.installmentsCount} cuotas de ${formatARS(config.installmentValue)} o contado).`)
  lines.push(`Sortea el ${formatDateLong(config.drawDate)} por Quiniela Nacional.`)
  lines.push('Pedí tu número y sumate a ayudar al club."')
  lines.push('')
  lines.push('## Qué pedirle a la IA (copiar/pegar)')
  lines.push('Usá los datos de arriba y generá:')
  lines.push('1. Un texto corto para WhatsApp (con emojis moderados).')
  lines.push('2. Un texto para flyer/Instagram (título, subtítulo, bullets de premios, precio, CTA).')
  lines.push('3. Un texto para historia de Instagram (muy breve).')
  lines.push('4. Un CTA claro con placeholder de contacto: [NOMBRE VENDEDOR] / [TELÉFONO] / [ALIAS].')
  lines.push('')
  lines.push('## Restricciones / notas')
  lines.push('- No inventar premios ni precios distintos a los listados.')
  lines.push('- Mantener la fecha y el precio exactos.')
  lines.push('- Aclarar que el sorteo se define por Quiniela Nacional en la fecha indicada.')

  return lines.join('\n')
}

export function downloadFlyerBriefMarkdown(config: RaffleConfig): void {
  const md = buildFlyerBriefMarkdown(config)
  const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${slug(config.title)}-brief-folleto.md`
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}


export async function exportFlyerBriefPDF(config: RaffleConfig): Promise<void> {
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
  const prizes = normalizePrizes(config)
  const totalPrizeValue = prizes.reduce((sum, p) => sum + p.marketValue, 0)
  const bonus = config.cashBonusConfig
  const margin = 14
  const pageW = doc.internal.pageSize.getWidth()
  const maxW = pageW - margin * 2
  let y = 16

  const ensure = (h = 8) => {
    if (y + h > doc.internal.pageSize.getHeight() - 14) {
      doc.addPage()
      y = 16
    }
  }
  const subtitle = (t: string) => { ensure(8); doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.text(t, margin, y); y += 5.5; }
  const line = (t: string, bold = false) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal'); doc.setFontSize(9);
    const split = doc.splitTextToSize(t, maxW);
    ensure(split.length * 4.5 + 1);
    doc.text(split, margin, y); y += split.length * 4.5 + 1;
  }
  const bullet = (t: string) => {
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9);
    const split = doc.splitTextToSize(t, maxW - 4);
    ensure(split.length * 4.5 + 1);
    doc.text('-', margin, y); doc.text(split, margin + 4, y); y += split.length * 4.5 + 1;
  }

  doc.setFillColor(14, 68, 49)
  doc.rect(0, 0, pageW, 22, 'F')
  doc.setTextColor(255, 255, 255)
  doc.setFont('helvetica', 'bold'); doc.setFontSize(14)
  doc.text('Brief para folleto de venta', margin, 10)
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9)
  doc.text(`${config.clubName} - ${config.title}`, margin, 16)
  doc.setTextColor(15, 23, 42)
  y = 30

  subtitle('Datos de la rifa')
  bullet(`Entidad/Club: ${config.clubName}`)
  bullet(`Rifa: ${config.title}`)
  bullet(`Sorteo: ${formatDateLong(config.drawDate)} (Quiniela Nacional)`)
  bullet(`Horarios: Vespertina 18:00 / Nocturna 21:00 (lunes a s?bados)`)
  bullet(`Precio por boleta: ${formatARS(config.ticketPrice)}`)
  bullet(`N?meros por boleta: ${config.numbersPerTicket} (de ${config.totalDigits} cifras)`)
  bullet(`Total de boletas: ${config.totalTickets}`)
  y += 2

  subtitle('Formas de pago')
  bullet(`Contado: ${formatARS(config.ticketPrice)}`)
  bullet(`Cuotas: ${config.installmentsCount} cuotas de ${formatARS(config.installmentValue)} (cada ${config.installmentIntervalDays} d?as)`)
  bullet(`L?mite pago contado (bono): ${formatDateLong(config.cashPaymentDeadline)}`)
  y += 2

  subtitle(`Premios (total ${formatARS(totalPrizeValue)})`)
  prizes.forEach((pr) => bullet(`${pr.rankLabel}: ${pr.description || 'Premio'} - ${formatARS(pr.marketValue)}`))
  y += 2

  if (bonus?.enabled) {
    subtitle('Bono Contado (premio est?mulo)')
    bullet(`Premio: ${bonus.prizeDescription || 'Bono Contado'} (${formatARS(bonus.targetPrizeValue)})`)
    bullet('Aplica a pagos de contado antes de la fecha l?mite.')
    bullet('Se juega en 2 etapas (Vespertina y Nocturna) con n?meros elegidos por el comprador.')
    y += 2
  }

  subtitle('Texto base sugerido (para adaptar)')
  line(`"${config.clubName} lanza ${config.title}. Particip? por: ${prizes.map(p => p.description || p.rankLabel).join(', ')}. Boleta: ${formatARS(config.ticketPrice)} (${config.installmentsCount} cuotas de ${formatARS(config.installmentValue)} o contado). Sortea el ${formatDateLong(config.drawDate)} por Quiniela Nacional. Ped? tu n?mero."`)
  y += 2

  subtitle('Qu? pedirle a una IA')
  bullet('1. Texto corto para WhatsApp (con emojis moderados).')
  bullet('2. Texto para flyer/Instagram (t?tulo, subt?tulo, premios, precio, CTA).')
  bullet('3. Texto para historia de Instagram (muy breve).')
  bullet('4. CTA con placeholders: [NOMBRE VENDEDOR] / [TEL?FONO] / [ALIAS].')
  bullet('No inventar premios ni precios. Mantener fecha y precio exactos.')

  const pages = doc.getNumberOfPages()
  for (let i = 1; i <= pages; i += 1) {
    doc.setPage(i)
    doc.setFontSize(8); doc.setTextColor(100,116,139)
    doc.text(`RifaBlindada Club - Brief de folleto - P?gina ${i} de ${pages}`, pageW / 2, doc.internal.pageSize.getHeight() - 8, { align: 'center' })
  }
  doc.save(`${slug(config.title)}-brief-folleto.pdf`)
}
