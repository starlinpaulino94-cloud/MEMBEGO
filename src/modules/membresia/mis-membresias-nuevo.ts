/** Lo que leen «Mi QR» y «Membresías» en el diseño nuevo: todas las membresías de la persona y sus códigos vigentes. */
import type { SessionUser } from '@/types'
import { sinEmpresa } from '@/lib/tenant'
import { toQrDataUrl } from '@/lib/qr'
import { capacidadesDeEmpresa } from '@/modules/capacidades/catalogo'
import { ofertaExclusivaPara } from '@/modules/deals/exclusiva'
import { condicionDeOfertaVisible } from '@/modules/deals/domain'
import { FUENTE_DE_RECLAMO } from '@/modules/deals/service'
import { cargarProductos } from '@/modules/home/inicio-nuevo-datos'
import type { ProductoDelInicio } from '@/modules/home/inicio-nuevo'
import { nuevoTokenQr, vencimientoQr } from '@/modules/qr/token'
import { cuentaDeUsos, grupoDeMembresia, type CuentaDeUsos, type Grupo } from './pantalla-nueva'

export interface MembresiaMia {
  readonly id: string
  readonly clienteId: string
  readonly planId: string
  readonly plan: string
  readonly foto: string | null
  readonly negocio: { readonly nombre: string; readonly slug: string; readonly logo: string | null; readonly color: string | null }
  readonly estado: string
  readonly grupo: Grupo
  readonly vence: Date | null
  /** Pidió cancelarla: sigue hasta que venza y no se renueva. */
  readonly noSeRenueva: boolean
  readonly usos: CuentaDeUsos
}

/** Las fichas de esta persona: las de su cuenta y la activa, igual que en el diseño de siempre. */
const fichas = (user: SessionUser) => ({ OR: [{ supabaseId: user.supabaseId }, ...(user.metadata.clienteId ? [{ id: user.metadata.clienteId }] : [])] })

export async function cargarMisMembresias(user: SessionUser): Promise<MembresiaMia[]> {
  const ahora = new Date()
  const filas = await sinEmpresa('cliente: mis membresías (todas las empresas)', (tx) =>
    tx.membership.findMany({
      where: { cliente: fichas(user) },
      orderBy: [{ fechaVencimiento: 'asc' }, { createdAt: 'desc' }, { id: 'asc' }],
      select: {
        id: true,
        clienteId: true,
        planId: true,
        estado: true,
        fechaVencimiento: true,
        canceladaAlVencimiento: true,
        lavadosRestantes: true,
        lavadosBonoRestantes: true,
        plan: { select: { nombre: true, esIlimitado: true, lavadosIncluidos: true, imagenUrl: true } },
        company: { select: { name: true, slug: true, logoUrl: true, bannerUrl: true, colorPrimario: true, type: true, tipoNegocioCodigo: true, capacidades: true } },
      },
    })
  )
  return filas.map((m) => ({
    id: m.id,
    clienteId: m.clienteId,
    planId: m.planId,
    plan: m.plan.nombre,
    foto: m.plan.imagenUrl ?? m.company.bannerUrl ?? m.company.logoUrl,
    negocio: { nombre: m.company.name, slug: m.company.slug, logo: m.company.logoUrl, color: m.company.colorPrimario },
    estado: m.estado,
    grupo: grupoDeMembresia({ estado: m.estado, vence: m.fechaVencimiento }, ahora),
    vence: m.fechaVencimiento,
    noSeRenueva: m.canceladaAlVencimiento != null,
    usos: cuentaDeUsos({
      ilimitada: m.plan.esIlimitado,
      incluidos: m.plan.lavadosIncluidos,
      restantes: m.lavadosRestantes + m.lavadosBonoRestantes,
      unidad: capacidadesDeEmpresa(m.company).categoria === 'CAR_WASH' ? 'lavado' : 'uso',
    }),
  }))
}

export interface CodigoQr {
  readonly id: string
  readonly token: string
  readonly imagen: string
}

/**
 * El código vigente de cada membresía activa. La que no tenga uno (nunca se emitió o ya venció) recibe uno nuevo, como hace la
 * pantalla de siempre. Si algo falla con una, las demás salen igual.
 */
export async function codigosDeMembresias(membresias: readonly Pick<MembresiaMia, 'id' | 'clienteId'>[]): Promise<Map<string, CodigoQr>> {
  if (membresias.length === 0) return new Map()
  const vivos = await sinEmpresa('cliente: los QR vigentes de mis membresías', (tx) =>
    tx.qrToken.findMany({
      where: { membresiaId: { in: membresias.map((m) => m.id) }, activo: true, OR: [{ expiraAt: null }, { expiraAt: { gt: new Date() } }] },
      orderBy: { createdAt: 'desc' },
      select: { id: true, token: true, membresiaId: true },
    })
  )
  const pares = await Promise.all(
    membresias.map(async (m) => {
      try {
        const qr =
          vivos.find((q) => q.membresiaId === m.id) ??
          (await sinEmpresa('cliente: auto-emitir qr para membresía activa', (tx) =>
            tx.qrToken.create({ data: { clienteId: m.clienteId, membresiaId: m.id, token: nuevoTokenQr(), expiraAt: vencimientoQr() }, select: { id: true, token: true } })
          ))
        return [m.id, { id: qr.id, token: qr.token, imagen: await toQrDataUrl(qr.token, 350) }] as const
      } catch (error) {
        console.error('[cliente/qr] No se pudo preparar el QR de la membresía:', error)
        return null
      }
    })
  )
  return new Map(pares.filter((p) => p != null))
}

/** La membresía de un código (su id o su texto): a esta pantalla se llega también con el QR en la dirección. */
export async function membresiaDeCodigo(pedida: string): Promise<string | null> {
  const qr = await sinEmpresa('cliente: buscar qr pedido por id o token', (tx) =>
    tx.qrToken.findFirst({ where: { OR: [{ id: pedida }, { token: pedida }], activo: true }, select: { membresiaId: true } })
  ).catch(() => null)
  return qr?.membresiaId ?? null
}

export interface CuponPorUsar {
  readonly pedidoId: string
  readonly code: string
  readonly imagen: string | null
  readonly titulo: string
  readonly negocio: string
  readonly sucursal: string
  readonly pagas: string
  readonly moneda: string
  readonly vence: Date
}

/** Las ofertas obtenidas y sin usar, en todos los negocios: son los cupones que se muestran en el local. */
export async function cuponesPorUsar(user: SessionUser): Promise<CuponPorUsar[]> {
  const filas = await sinEmpresa('cliente: mis ofertas obtenidas y sin usar (todas mis fichas)', (tx) =>
    tx.dealClaim.findMany({
      where: { status: 'CLAIMED', expiresAt: { gt: new Date() }, customer: { supabaseId: user.supabaseId }, order: { sourceType: FUENTE_DE_RECLAMO, status: 'READY' } },
      orderBy: [{ expiresAt: 'asc' }, { id: 'asc' }],
      take: 20,
      select: {
        expiresAt: true,
        deal: { select: { title: true } },
        order: { select: { id: true, code: true, qrToken: true, qrExpiresAt: true, total: true, currency: true, company: { select: { name: true } }, location: { select: { nombre: true } } } },
      },
    })
  )
  return Promise.all(filas.map(async (c) => ({
    pedidoId: c.order.id,
    code: c.order.code,
    imagen: c.order.qrToken && c.order.qrExpiresAt && c.order.qrExpiresAt > new Date() ? await toQrDataUrl(c.order.qrToken, 350) : null,
    titulo: c.deal.title,
    negocio: c.order.company.name,
    sucursal: c.order.location.nombre,
    pagas: c.order.total.toFixed(2),
    moneda: c.order.currency,
    vence: c.expiresAt,
  })))
}

/** «Pagas menos por ser miembro»: productos con una oferta reservada a los miembros de un negocio donde la persona lo es. */
export async function productosParaMiembros(user: SessionUser): Promise<ProductoDelInicio[]> {
  const ahora = new Date()
  const quien = { supabaseId: user.supabaseId }
  const ofertas = await sinEmpresa('cliente: ofertas reservadas a los miembros de mis negocios', (tx) =>
    tx.deal.findMany({
      where: { AND: [condicionDeOfertaVisible(ahora, quien), ofertaExclusivaPara(quien, ahora), { audiencia: { some: { tipo: { in: ['PLAN', 'MIEMBROS'] } } } }] },
      take: 12,
      select: { variant: { select: { catalogItemId: true } } },
    })
  ).catch(() => [])
  const ids = [...new Set(ofertas.map((o) => o.variant.catalogItemId))]
  if (ids.length < 2) return []
  // Solo los que de verdad salen rebajados a esta persona: el título lo promete.
  return (await cargarProductos({ ids })).filter((p) => p.antes)
}
