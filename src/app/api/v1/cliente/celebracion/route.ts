import { NextResponse } from 'next/server'
import { getApiClientUser, corsHeaders, handleCorsPreflight } from '@/lib/auth/api-guard'
import { conEmpresaOTodas } from '@/lib/tenant'
import { consumirCelebracionRegistro } from '@/modules/bienvenida-registro/servicio'

export const dynamic = 'force-dynamic'

export async function OPTIONS(request: Request) {
  return handleCorsPreflight(request)
}

/**
 * BFF · Celebración (paridad con /cliente/celebracion).
 *
 * - Sin parámetros: la del REGISTRO. Devuelve el beneficio de bienvenida y lo
 *   CONSUME en esta misma lectura (una sola vez: una segunda llamada, otro
 *   dispositivo o recargar devuelven `mostrar: false`). Sin nada pendiente no
 *   hay nada que festejar.
 * - `?origen=regalo`: la de aceptar un regalo. Devuelve el beneficio recién
 *   otorgado: la compra ACTIVA más reciente del cliente con usos.
 *
 * `beneficio` y `compraId` se conservan tal cual para las versiones de la app
 * que aún no leen `mostrar`.
 */
export async function GET(request: Request) {
  const user = await getApiClientUser(request)
  if (!user) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401, headers: corsHeaders(request) })
  }

  try {
    const clienteId = user.metadata.clienteId
    if (!clienteId) {
      return NextResponse.json(
        { mostrar: false, beneficio: null, compraId: null },
        { headers: corsHeaders(request) }
      )
    }

    const origen = new URL(request.url).searchParams.get('origen')
    if (origen !== 'regalo') {
      const decision = await consumirCelebracionRegistro(clienteId, user.metadata.companyId)
      return NextResponse.json(
        decision.mostrar
          ? { mostrar: true, beneficio: decision.titulo, compraId: decision.compraId }
          : { mostrar: false, beneficio: null, compraId: null },
        { headers: corsHeaders(request) }
      )
    }

    const compra = await conEmpresaOTodas(
      user.metadata.companyId,
      'celebración: el beneficio recién otorgado es del cliente que acaba de entrar',
      (tx) =>
        tx.productoCompra.findFirst({
          where: { clienteId, estado: 'ACTIVA', usosRestantes: { gt: 0 } },
          orderBy: { createdAt: 'desc' },
          select: { id: true, promocion: { select: { titulo: true } } },
        })
    ).catch(() => null)

    return NextResponse.json(
      {
        mostrar: Boolean(compra),
        beneficio: compra?.promocion?.titulo ?? null,
        compraId: compra?.id ?? null,
      },
      { headers: corsHeaders(request) }
    )
  } catch (error) {
    console.error('[api/v1/cliente/celebracion] Error cargando celebración:', error)
    return NextResponse.json(
      { error: 'Error interno al cargar la celebración' },
      { status: 500, headers: corsHeaders(request) }
    )
  }
}