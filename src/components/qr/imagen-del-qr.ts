import { toQrDataUrl } from '@/lib/qr'

/** Texto explícito de vigencia para mostrar y para incrustar en la imagen. */
export function vigenciaLabel(dias: number | null): { texto: string; urgente: boolean } {
  if (dias === null) return { texto: 'Sin vencimiento', urgente: false }
  if (dias < 0) return { texto: 'Membresía vencida', urgente: true }
  if (dias === 0) return { texto: 'Vence hoy', urgente: true }
  if (dias === 1) return { texto: 'Te queda 1 día', urgente: true }
  return { texto: `Te quedan ${dias} días`, urgente: dias <= 7 }
}

/** La imagen que se comparte: el QR con el negocio, los días que quedan y los usos. La usan el diseño de siempre y el nuevo. */
export async function dibujarQrParaCompartir({
  token,
  companyName,
  vigencia,
  esIlimitado,
  lavadosRestantes,
}: {
  token: string
  companyName: string
  vigencia: { texto: string; urgente: boolean }
  esIlimitado: boolean
  lavadosRestantes: number
}): Promise<Blob | null> {
  try {
    const W = 640
    const canvas = document.createElement('canvas')
    canvas.width = W
    canvas.height = 820
    const ctx = canvas.getContext('2d')
    if (!ctx) return null

    // Fondo
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, W, canvas.height)

    // Empresa
    ctx.fillStyle = '#0f172a'
    ctx.textAlign = 'center'
    ctx.font = 'bold 40px system-ui, -apple-system, Segoe UI, sans-serif'
    ctx.fillText(companyName.slice(0, 26), W / 2, 90)

    ctx.fillStyle = '#64748b'
    ctx.font = '26px system-ui, -apple-system, Segoe UI, sans-serif'
    ctx.fillText('Membresía digital', W / 2, 132)

    // QR
    const qrSize = 420
    const qrUrl = await toQrDataUrl(token, qrSize)
    const img = new Image()
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve()
      img.onerror = reject
      img.src = qrUrl
    })
    const qrX = (W - qrSize) / 2
    ctx.drawImage(img, qrX, 176, qrSize, qrSize)

    // Badge de días restantes (bien explícito)
    const badgeY = 176 + qrSize + 44
    ctx.fillStyle = vigencia.urgente ? '#b91c1c' : '#1d4ed8'
    ctx.font = 'bold 46px system-ui, -apple-system, Segoe UI, sans-serif'
    ctx.fillText(vigencia.texto, W / 2, badgeY)

    // Usos restantes
    ctx.fillStyle = '#334155'
    ctx.font = '28px system-ui, -apple-system, Segoe UI, sans-serif'
    const usos = esIlimitado
      ? 'Usos ilimitados'
      : `${lavadosRestantes} uso${lavadosRestantes !== 1 ? 's' : ''} restante${lavadosRestantes !== 1 ? 's' : ''}`
    ctx.fillText(usos, W / 2, badgeY + 46)

    // Pie
    ctx.fillStyle = '#94a3b8'
    ctx.font = '24px system-ui, -apple-system, Segoe UI, sans-serif'
    ctx.fillText('Preséntalo en el negocio para canjear · MembeGo', W / 2, badgeY + 96)

    return await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/png', 0.95)
    )
  } catch {
    return null
  }
}
