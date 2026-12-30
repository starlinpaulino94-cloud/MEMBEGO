import { NextResponse, type NextRequest } from 'next/server'
import { getUser } from '@/lib/auth'
import { paymentLimiter, getClientIdentifier } from '@/lib/rate-limit'
import {
  activarPerfilCardnet,
  consultarClienteCardnet,
  cardnetTokensConfigurado,
} from '@/lib/payments/cardnet-tokens'
import {
  MENSAJE_ACTIVACION_PENDIENTE,
  mismoPerfilCardnet,
  normalizarCodigoActivacion,
  perfilPendienteDeActivar,
  type PerfilPagoCardnet,
} from '@/lib/payments/cardnet-tokens-core'
import { customerIdGuardadoUtilizable } from '@/lib/payments/cardnet-customer-guardado'
import { tarjetaCardnetVencida } from '@/modules/pagos/cardnet-expiracion'
import { guardarTarjeta, eliminarTarjeta } from '@/modules/pagos/cardnetTokenGuardado'
import { puedeCobrarToken } from '@/modules/pagos/cardnetToken'
import { logErrorBd } from '@/lib/prisma-errors'
import { conEmpresa } from '@/lib/tenant'
import { TEXTO_VERSION_GUARDAR_WEB } from '@/modules/pagos/consentimientosCore'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

/**
 * Guardar, activar o quitar una tarjeta CardNET por solicitud del cliente.
 *
 * POST: requiere `consentimiento: true`.
 *   - Modo A (`codigoActivacion`): activa la tarjeta pendiente del cliente y la guarda.
 *   - Modo B (`paymentProfileId`, `token`, o `conteoAntes`): guarda un perfil ya
 *     capturado en la cuenta CardNET vinculada al cliente.
 * DELETE: el cliente quita su tarjeta.
 *
 * El guardado requiere consentimiento separado y nunca activa autoRenovar.
 */
export async function POST(req: NextRequest) {
  const id = getClientIdentifier(req)
  if (!(await paymentLimiter(id))) {
    return NextResponse.json({ ok: false, error: 'Demasiados intentos.' }, { status: 429 })
  }

  const user = await getUser()
  if (!user || user.metadata.role !== 'CLIENTE' || !user.metadata.clienteId || !user.metadata.companyId) {
    return NextResponse.json({ ok: false, error: 'No autorizado.' }, { status: 401 })
  }
  const companyId = user.metadata.companyId
  const clienteId = user.metadata.clienteId
  if (!companyId || !clienteId) {
    return NextResponse.json({ ok: false, error: 'No autorizado.' }, { status: 401 })
  }
  if (!cardnetTokensConfigurado() || !(await puedeCobrarToken(companyId))) {
    return NextResponse.json({ ok: false, error: 'La tarjeta no está disponible.' }, { status: 400 })
  }

  let cuerpo: Record<string, unknown>
  try {
    cuerpo = (await req.json()) as Record<string, unknown>
  } catch {
    return NextResponse.json({ ok: false, error: 'Solicitud ilegible.' }, { status: 400 })
  }

  if (cuerpo.consentimiento !== true) {
    return NextResponse.json({ ok: false, error: 'Confirma que deseas guardar esta tarjeta.' }, { status: 400 })
  }

  const codigoCrudo = typeof cuerpo.codigoActivacion === 'string' ? cuerpo.codigoActivacion : null
  const paymentProfileId = typeof cuerpo.paymentProfileId === 'string' ? cuerpo.paymentProfileId.trim() : ''
  const tokenCrudo = typeof cuerpo.token === 'string' ? cuerpo.token.trim() : ''
  const conteoAntes =
    typeof cuerpo.conteoAntes === 'number' && Number.isInteger(cuerpo.conteoAntes) && cuerpo.conteoAntes >= 0
      ? cuerpo.conteoAntes
      : null

  const esModoActivacion = codigoCrudo !== null
  const paymentProfileIdValido = /^\d{1,18}$/.test(paymentProfileId)
  const tokenValido = tokenCrudo.length > 0 && tokenCrudo.length <= 512

  if (!esModoActivacion && !paymentProfileIdValido && !tokenValido && conteoAntes === null) {
    return NextResponse.json({ ok: false, error: 'Confirma que deseas guardar esta tarjeta.' }, { status: 400 })
  }

  try {
    const cliente = await conEmpresa(companyId, (tx) => tx.cliente.findFirst({
      where: { id: clienteId, companyId, supabaseId: user.supabaseId, esLocal: false },
      select: { email: true, cardnetCustomerId: true },
    }))
    // La columna guarda el id con la etiqueta de su cuenta; a CardNET y a la
    // tarjeta guardada va el id pelado (ver `customerIdGuardadoUtilizable`).
    const customerId = customerIdGuardadoUtilizable(cliente?.cardnetCustomerId)
    if (!cliente || !customerId) {
      return NextResponse.json({ ok: false, error: 'No hay una tarjeta nueva vinculada a tu cuenta.' }, { status: 404 })
    }
    const customer = await consultarClienteCardnet(customerId)
    if (!cliente.email || !customer.email || customer.email.trim().toLowerCase() !== cliente.email.trim().toLowerCase()) {
      return NextResponse.json({ ok: false, error: 'No se pudo verificar la cuenta de la tarjeta.' }, { status: 409 })
    }

    let profile: PerfilPagoCardnet | undefined

    if (esModoActivacion) {
      const codigo = normalizarCodigoActivacion(codigoCrudo)
      if (!codigo) {
        return NextResponse.json(
          {
            ok: false,
            estado: 'codigo_rechazado',
            error:
              'El código debe tener 6 letras o números (aparece como «Cardnet:XXXXXX» en el cargo de RD$1.00 de tu banco).',
          },
          { status: 400 }
        )
      }
      const pendiente = perfilPendienteDeActivar(customer.perfiles)
      if (!pendiente || !pendiente.token) {
        return NextResponse.json(
          {
            ok: false,
            estado: 'sin_perfil',
            error: 'No encontramos una tarjeta pendiente de activación.',
          },
          { status: 404 }
        )
      }
      const act = await activarPerfilCardnet({ customerId, token: pendiente.token, codigo })
      if (!act.ok) {
        return NextResponse.json(
          {
            ok: false,
            estado: 'codigo_rechazado',
            error:
              act.errores[0]?.mensaje ||
              'El código no fue aceptado. Recuerda que al tercer fallo el banco elimina la tarjeta.',
          },
          { status: 409 }
        )
      }
      const actualizado = await consultarClienteCardnet(customerId)
      profile = actualizado.perfiles.find((candidate) => mismoPerfilCardnet(candidate, pendiente))
    } else if (paymentProfileIdValido) {
      profile = customer.perfiles.find((candidate) => candidate.paymentProfileId === paymentProfileId)
    } else if (tokenValido) {
      profile = customer.perfiles.find((candidate) => candidate.token === tokenCrudo)
    } else if (conteoAntes !== null) {
      const guardadas = await conEmpresa(companyId, (tx) =>
        tx.tarjetaTokenizada.findMany({
          where: { clienteId, companyId, activa: true },
          select: { paymentProfileId: true },
        })
      )
      const guardadosSet = new Set(
        guardadas.map((g) => g.paymentProfileId).filter((v): v is string => Boolean(v))
      )
      const nuevos = customer.perfiles.filter(
        (candidate) => !candidate.paymentProfileId || !guardadosSet.has(candidate.paymentProfileId)
      )
      if (customer.perfiles.length > conteoAntes && nuevos.length > 0) {
        profile = nuevos[nuevos.length - 1]
      }
    }

    if (!profile) {
      return NextResponse.json(
        {
          ok: false,
          estado: 'sin_tarjeta',
          error: 'No detectamos una tarjeta nueva.',
        },
        { status: 404 }
      )
    }
    if (!profile.habilitado) {
      return NextResponse.json(
        {
          ok: false,
          estado: 'pendiente_activacion',
          marca: profile.marca ?? null,
          ultimos4: profile.ultimos4 ?? null,
          error: MENSAJE_ACTIVACION_PENDIENTE,
        },
        { status: 409 }
      )
    }
    if (!profile.token || !profile.paymentProfileId) {
      return NextResponse.json({ ok: false, error: 'La tarjeta no está lista para guardarse.' }, { status: 409 })
    }
    if (tarjetaCardnetVencida(profile.vencMes, profile.vencAnio)) {
      return NextResponse.json({ ok: false, error: 'La tarjeta está vencida.' }, { status: 409 })
    }

    const tarjeta = await guardarTarjeta({
      companyId,
      clienteId,
      customerId,
      paymentProfileId: profile.paymentProfileId,
      token: profile.token,
      marca: profile.marca,
      ultimos4: profile.ultimos4,
      vencMes: profile.vencMes,
      vencAnio: profile.vencAnio,
      // El cuerpo exige `consentimiento: true` (arriba): es la casilla de la pantalla
      // web. Se registra el texto que esa pantalla muestra, y de dónde llegó.
      consentimiento: {
        textoVersion: TEXTO_VERSION_GUARDAR_WEB,
        ip: id,
        userAgent: req.headers.get('user-agent'),
      },
    })
    return NextResponse.json({ ok: true, tarjetaId: tarjeta.id })
  } catch (e) {
    logErrorBd('pagos:cardnet-token:guardar', e, { clienteId: user.metadata.clienteId })
    return NextResponse.json({ ok: false, error: 'No se pudo guardar la tarjeta.' }, { status: 500 })
  }
}

export async function DELETE(req: NextRequest) {
  const user = await getUser()
  if (!user || user.metadata.role !== 'CLIENTE' || !user.metadata.clienteId) {
    return NextResponse.json({ ok: false, error: 'No autorizado.' }, { status: 401 })
  }
  let cuerpo: Record<string, unknown>
  try {
    cuerpo = (await req.json()) as Record<string, unknown>
  } catch {
    return NextResponse.json({ ok: false, error: 'Solicitud ilegible.' }, { status: 400 })
  }
  const tarjetaId = typeof cuerpo.tarjetaId === 'string' ? cuerpo.tarjetaId : ''
  if (!tarjetaId) {
    return NextResponse.json({ ok: false, error: 'Falta la tarjeta.' }, { status: 400 })
  }
  if (!user.metadata.companyId) {
    return NextResponse.json({ ok: false, error: 'No autorizado.' }, { status: 401 })
  }
  const result = await eliminarTarjeta(tarjetaId, user.metadata.clienteId, user.metadata.companyId).catch(() => 'no_encontrada' as const)
  return NextResponse.json({ estado: result }, { status: result === 'no_encontrada' ? 404 : result === 'pendiente' ? 202 : 200 })
}
