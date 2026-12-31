import { NextResponse } from 'next/server'
import { appUrl } from '@/lib/site'
import { RUTA_CARRITO, rutaDeCarritoCompartido } from '@/modules/comercio/rutas'
import { esCodigoDeCarrito } from '@/modules/checkout/carrito-nuevo'

/**
 * GET /c/[codigo] — el enlace corto de un carrito compartido. Solo lleva a la app: no lee la base ni dice si el código existe. Sin sesión,
 * la app pide entrar o crear una cuenta y vuelve al mismo carrito.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ codigo: string }> }) {
  const codigo = (await params).codigo.toUpperCase()
  return NextResponse.redirect(`${appUrl()}${esCodigoDeCarrito(codigo) ? rutaDeCarritoCompartido(codigo) : RUTA_CARRITO}`)
}
