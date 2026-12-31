import { NextResponse, type NextRequest } from 'next/server'
import { getUser } from '@/lib/auth'
import { paymentLimiter, getClientIdentifier } from '@/lib/rate-limit'
import { cobrarObjetivoConToken } from '@/modules/pagos/cardnetToken'
import { deviceDataNavegadorSchema } from '@/modules/pagos/cardnet3dsToken'
import { logErrorBd } from '@/lib/prisma-errors'
import { TEXTO_VERSION_GUARDAR_WEB } from '@/modules/pagos/consentimientosCore'

export const dynamic = 'force-dynamic'

/**
 * TIEMPO DE FUNCIÓN. Sin esto, Vercel corta la función a los ~15s por defecto.
 *
 * Este camino encadena VARIAS llamadas a CardNET, cada una con su propio
 * límite de 20s: consultar el cliente, leer sus perfiles, activar, y —si
 * activó— cobrar. Con el corte por defecto la función muere a media secuencia
 * y el navegador se queda girando sin respuesta ni error: la peor forma de
 * fallar, porque el cliente no sabe si se le cobró.
 */
export const maxDuration = 60

/**
 * COBRA UN OBJETIVO CON EL TOKEN DE LA PÁGINA HOSPEDADA (CardNET Tokenización).
 *
 * El navegador manda SOLO el token que devolvió el iframe de CardNET (nunca la
 * tarjeta) y QUÉ se paga (membershipId/compraId). El monto y la empresa salen
 * de la sesión y de la base — el navegador no decide cuánto se cobra.
 */
export async function POST(req: NextRequest) {
  // Un intento de cobro es caro de abusar (llama a CardNET) y un bucle sería
  // una forma de probar tokens. Mismo límite que el flujo directo.
  const id = getClientIdentifier(req)
  if (!(await paymentLimiter(id))) {
    return NextResponse.json(
      { estado: 'error', motivo: 'Demasiados intentos. Espera un momento.' },
      { status: 429 }
    )
  }

  const user = await getUser()
  if (
    !user ||
    user.metadata.role !== 'CLIENTE' ||
    !user.metadata.clienteId ||
    !user.metadata.companyId
  ) {
    return NextResponse.json({ estado: 'error', motivo: 'No autorizado.' }, { status: 401 })
  }

  let cuerpo: Record<string, unknown>
  try {
    cuerpo = (await req.json()) as Record<string, unknown>
  } catch {
    return NextResponse.json({ estado: 'error', motivo: 'Solicitud ilegible.' }, { status: 400 })
  }

  const membershipId = typeof cuerpo.membershipId === 'string' ? cuerpo.membershipId : null
  const compraId = typeof cuerpo.compraId === 'string' ? cuerpo.compraId : null
  const trxToken = typeof cuerpo.trxToken === 'string' ? cuerpo.trxToken : ''
  const guardar = cuerpo.guardar === true
  const customerId = typeof cuerpo.customerId === 'string' ? cuerpo.customerId : null
  if (!membershipId && !compraId) {
    return NextResponse.json({ estado: 'error', motivo: 'Falta indicar qué se paga.' }, { status: 400 })
  }
  if (!trxToken) {
    return NextResponse.json({ estado: 'error', motivo: 'No se recibió la tarjeta.' }, { status: 400 })
  }

  const parsedDevice = deviceDataNavegadorSchema.safeParse(cuerpo.deviceData)
  try {
    const res = await cobrarObjetivoConToken({
      objetivo: {
        companyId: user.metadata.companyId,
        clienteId: user.metadata.clienteId,
        membershipId,
        compraId,
      },
      trxToken,
      clienteIp: id,
      userAgent: req.headers.get('user-agent'),
      acceptHeader: req.headers.get('accept'),
      deviceData: parsedDevice.success ? parsedDevice.data : null,
      customerId,
      emailCliente: user.email || `${user.metadata.clienteId}@membego.local`,
      guardarTarjeta: guardar,
    })

    if (res.estado === 'aprobado') {
      if (guardar && res.perfil?.paymentProfileId && res.perfil.token) {
        const { guardarTarjeta } = await import('@/modules/pagos/cardnetTokenGuardado')
        await guardarTarjeta({
          companyId: user.metadata.companyId,
          clienteId: user.metadata.clienteId,
          customerId: res.perfil.customerId,
          paymentProfileId: res.perfil.paymentProfileId,
          token: res.perfil.token,
          marca: res.perfil.marca,
          ultimos4: res.perfil.ultimos4,
          vencMes: res.perfil.vencMes ?? null,
          vencAnio: res.perfil.vencAnio ?? null,
          consentimiento: {
            textoVersion: TEXTO_VERSION_GUARDAR_WEB,
            ip: id,
            userAgent: req.headers.get('user-agent'),
          },
        }).catch((e) => logErrorBd('pagos:cobrar:guardarTarjeta', e, { membershipId, compraId }))
      }
      // El perfil (con token) es de uso interno: nunca se expone al navegador.
      return NextResponse.json({
        estado: res.estado,
        compraId: res.compraId,
        membershipId: res.membershipId,
      })
    }
    if (res.estado === 'reto_3ds') {
      return NextResponse.json({
        estado: res.estado,
        challengeUrl: res.challengeUrl,
        challengeToken: res.challengeToken,
        intentoId: res.intentoId,
      })
    }
    if (res.estado === 'pendiente_activacion') {
      return NextResponse.json({
        estado: res.estado,
        motivo: res.motivo,
        ultimos4: res.ultimos4,
      })
    }
    return NextResponse.json({ estado: res.estado, motivo: res.motivo })
  } catch (e) {
    logErrorBd('pagos:cardnet-token:cobrar', e, { clienteId: user.metadata.clienteId })
    return NextResponse.json(
      { estado: 'error', motivo: 'No se pudo procesar el pago. Intenta de nuevo.' },
      { status: 500 }
    )
  }
}
