'use client'

import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { buildDocFromPayload } from '@/components/scanner/ReceiptTicket'
import { ANCHO_IMPRIMIBLE_MM, type PapelRollo } from '@/components/impresion/AreaDeImpresion'
import { PAPER_COLS, type ReceiptLine } from '@/lib/receipts'
import type { TicketPayload } from '@/modules/transacciones/ticket'

/**
 * Render del ticket térmico (misma fuente de verdad que ReceiptTicket).
 * `papel`: en pantalla, el rollo con sus márgenes; al imprimir, solo el ancho útil (lo pone el área).
 */
export function TicketPreview({ ticket, widthMm, esCopia, papel = true }: { ticket: TicketPayload; widthMm: PapelRollo; esCopia: boolean; papel?: boolean }) {
  const doc = buildDocFromPayload(
    { ...ticket, template: { ...ticket.template, paperWidthMm: widthMm } },
    { esCopia }
  )
  const cols = PAPER_COLS[doc.paperWidthMm]
  const [qrUrls, setQrUrls] = useState<Record<number, string>>({})

  useEffect(() => {
    let cancelled = false
    const jobs = doc.lines
      .map((l, i) => ({ l, i }))
      .filter((x): x is { l: Extract<ReceiptLine, { kind: 'qr' }>; i: number } => x.l.kind === 'qr')
    Promise.all(
      jobs.map(async ({ l, i }) => [i, await QRCode.toDataURL(l.data, { margin: 1, width: 160 })] as const)
    ).then((pairs) => {
      if (!cancelled) setQrUrls(Object.fromEntries(pairs))
    })
    return () => {
      cancelled = true
    }
    // Las líneas QR dependen solo del código y del ancho de papel.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ticket.transaccion.codigo, widthMm, esCopia])

  const ALIGN = { left: 'text-left', center: 'text-center', right: 'text-right' } as const
  const margen = (widthMm - ANCHO_IMPRIMIBLE_MM[widthMm]) / 2

  return (
    <div
      className={papel ? 'mx-auto bg-white font-mono text-black shadow' : 'font-mono text-black'}
      style={papel
        ? { width: `${widthMm}mm`, fontSize: doc.paperWidthMm === 58 ? '10px' : '12px', lineHeight: 1.45, padding: `2mm ${margen}mm` }
        : { fontSize: doc.paperWidthMm === 58 ? '10px' : '12px', lineHeight: 1.45, padding: '2mm 0' }}
    >
      {doc.lines.map((line, i) => {
        switch (line.kind) {
          case 'text':
            return (
              <div key={i} className={`${ALIGN[line.align ?? 'left']} ${line.bold ? 'font-bold' : ''} break-words`} style={line.size === 'double' ? { fontSize: '1.45em' } : undefined}>
                {line.text}
              </div>
            )
          case 'pair':
            return (
              <div key={i} className="flex justify-between gap-2">
                <span className="shrink-0">{line.label}:</span>
                <span className={`text-right break-all ${line.boldValue ? 'font-bold' : ''}`}>{line.value}</span>
              </div>
            )
          case 'separator':
            return (
              <div key={i} className="overflow-hidden whitespace-nowrap" style={{ letterSpacing: '0.5px' }}>
                {(line.char ?? '-').repeat(cols)}
              </div>
            )
          case 'qr':
            return (
              <div key={i} className="my-1 text-center">
                {qrUrls[i] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={qrUrls[i]} alt={`QR ${line.data}`} className="mx-auto" style={{ width: doc.paperWidthMm === 58 ? '26mm' : '32mm' }} />
                ) : (
                  <div className="font-bold">{line.data}</div>
                )}
                {line.caption && <div className="text-[0.85em]">{line.caption}</div>}
              </div>
            )
          case 'logo':
            return ticket.empresa.logoUrl ? (
              <div key={i} className="mb-1 text-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={ticket.empresa.logoUrl} alt="" className="mx-auto max-h-14 object-contain grayscale" />
              </div>
            ) : null
          case 'feed':
            return <div key={i} style={{ height: `${(line.lines ?? 1) * 0.9}em` }} />
          default:
            return null
        }
      })}
    </div>
  )
}
