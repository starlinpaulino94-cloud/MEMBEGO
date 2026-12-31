import 'server-only'
import { conEmpresa, sinEmpresa } from '@/lib/tenant'
import type { RegaloPorAceptar } from '@/components/cliente/ganado/RegalosPorAceptar'
import type { DatosDeRegalar } from '@/components/cliente/ganado/RegalarNuevo'
import type { CuentaDeNegocio } from '@/components/cliente/ganado/PuntosNuevos'
import { tieneCapacidad } from '@/modules/capacidades/resolver'
import { urlPublicaCatalogo } from '@/modules/catalog/formato'
import { getAgendaConfig } from '@/modules/citas/queries'
import { getGamificacion } from '@/modules/engagement/gamificacion'
import { PUNTOS } from '@/lib/gamificacion'
import { precioCorto, type ProductoDelInicio } from '@/modules/home/inicio-nuevo'
import { cargarProductos } from '@/modules/home/inicio-nuevo-datos'
import { misCampanasDisponibles } from '@/modules/invitaciones/queries'
import { fechaCorta } from '@/modules/membresia/pantalla-nueva'
import { getRegalosConfig } from '@/modules/regalos/config'
import { getFuentesTransferencia, getOpcionesRegalo, type RegaloItem } from '@/modules/regalos/queries'
import { cosaRegalada, plazoDelRegalo } from './ganado-nucleo'

export interface OfertaDondeSirve {
  readonly slug: string
  readonly titulo: string
  readonly negocio: string
  readonly precio: string
  readonly moneda: string
  /** El enlace que ya lleva puesto el bono o el cupón. */
  readonly href: string
}

/** Las ofertas donde sirve un bono o un cupón, como tarjetas con su foto. Una sola vez cada una. */
export async function ofertasDondeSirve(ofertas: readonly OfertaDondeSirve[], tope = 10): Promise<ProductoDelInicio[]> {
  const unicas = [...new Map(ofertas.map((o) => [o.slug, o])).values()].slice(0, tope)
  if (unicas.length === 0) return []
  const filas = await sinEmpresa('cliente: fotos de las ofertas donde sirven mis bonos y cupones', (tx) =>
    tx.supplyV2Offer.findMany({ where: { slug: { in: unicas.map((o) => o.slug) } }, select: { slug: true, imagePath: true, catalogItem: { select: { imagePath: true } } } })
  ).catch(() => [])
  const foto = new Map(filas.map((f) => [f.slug, f.imagePath ?? f.catalogItem.imagePath]))
  return unicas.map((o) => {
    const ruta = foto.get(o.slug)
    return {
      id: o.slug,
      nombre: o.titulo,
      negocio: o.negocio,
      empresaSlug: '',
      categorias: [],
      imagen: ruta ? urlPublicaCatalogo(ruta) : null,
      href: o.href,
      precio: precioCorto(o.precio, o.moneda),
      monto: null,
      antes: null,
      etiqueta: null,
      servicio: false,
      varianteId: null,
    }
  })
}

/** Los regalos de otra persona que esperan algo: su respuesta, o el pago de quien los envía. */
export const regalosPorAceptar = (recibidos: readonly RegaloItem[]): RegaloPorAceptar[] =>
  recibidos
    .filter((r) => r.estado === 'PENDIENTE' && r.espera !== null)
    .map((r) => ({ id: r.id, de: r.contraparte, cosa: cosaRegalada(r), negocio: r.negocio, vence: fechaCorta(r.expiraAt), mensaje: r.mensaje, esperaPago: r.espera === 'PAGO' }))

/** La agenda del negocio para un beneficio: la cita que ya tiene o, si no hay ninguna, si puede pedirla. */
export async function citaDelBeneficio(compra: { id: string; companyId: string }): Promise<{ inicio: Date | null; puede: boolean }> {
  try {
    const cita = await conEmpresa(compra.companyId, (tx) =>
      tx.cita.findFirst({ where: { compraId: compra.id, estado: { notIn: ['CANCELADA', 'NO_ASISTIO'] } }, orderBy: { inicio: 'desc' }, select: { inicio: true } })
    )
    if (cita) return { inicio: cita.inicio, puede: false }
    if (!(await tieneCapacidad(compra.companyId, 'CITAS'))) return { inicio: null, puede: false }
    return { inicio: null, puede: Boolean((await getAgendaConfig(compra.companyId))?.activa) }
  } catch (e) {
    console.error('[ganado] cita del beneficio:', e)
    return { inicio: null, puede: false }
  }
}

/** Todo lo que se puede regalar en el negocio activo. Lo que el negocio tiene apagado no sale. */
export async function datosDeRegalar(clienteId: string, companyId: string): Promise<DatosDeRegalar> {
  const [config, opciones, fuentes, empresa] = await Promise.all([
    getRegalosConfig(companyId),
    getOpcionesRegalo(companyId).catch(() => []),
    getFuentesTransferencia(clienteId).catch(() => []),
    conEmpresa(companyId, (tx) => tx.company.findUnique({ where: { id: companyId }, select: { name: true } })),
  ])
  const pagables = config.permitirRegalos ? opciones : []
  return {
    negocio: empresa?.name ?? 'tu negocio',
    montos: config.permitirGiftCards ? { min: config.giftCardMontoMin, max: config.giftCardMontoMax } : null,
    planes: pagables.filter((o) => o.tipo === 'PLAN'),
    promociones: pagables.filter((o) => o.tipo === 'PROMOCION'),
    usos: config.permitirTransferencias ? fuentes.filter((f) => f.disponibles > 0).map((f) => ({ id: f.id, origen: f.origen, titulo: f.titulo, quedan: f.disponibles })) : [],
    plazo: plazoDelRegalo(config.vigenciaHoras),
  }
}

/** «Con descuento hoy», debajo de los puntos: solo lo que a esta persona le sale rebajado de verdad. */
export const conDescuentoHoy = async (tope = 10): Promise<ProductoDelInicio[]> =>
  (await cargarProductos().catch(() => [])).filter((p) => p.antes && !p.agotado).slice(0, tope)

/** Un negocio de la persona, con lo justo para nombrarlo y buscar después sus puntos. */
export interface NegocioConPuntos {
  readonly id: string
  readonly nombre: string
  readonly clienteId: string
  readonly companyId: string
}

/** Los negocios de la persona, con el activo delante. Sus puntos se leen solo cuando se elige uno: son varias lecturas cada uno. */
export async function negociosConPuntos(supabaseId: string, activo: string | null | undefined): Promise<NegocioConPuntos[]> {
  const fichas = await sinEmpresa('cliente: mis negocios activos, para sus puntos', (tx) =>
    tx.cliente.findMany({
      where: { supabaseId, company: { isActive: true } },
      orderBy: { createdAt: 'desc' },
      take: 30,
      select: { id: true, company: { select: { id: true, name: true, slug: true } } },
    })
  )
  const todos = fichas.map((f) => ({ id: f.company.slug, nombre: f.company.name, clienteId: f.id, companyId: f.company.id }))
  return [...todos.filter((n) => n.companyId === activo), ...todos.filter((n) => n.companyId !== activo)]
}

/** Los puntos que da un negocio por usarlo, con su nivel. `null` = no se pudieron leer. */
export async function puntosDelNegocio(n: NegocioConPuntos, user: { supabaseId: string; activo: string | null | undefined }): Promise<CuentaDeNegocio | null> {
  const [g, campanas] = await Promise.all([getGamificacion(n.clienteId, n.companyId), misCampanasDisponibles(user.supabaseId).catch(() => [])])
  if (!g) return null
  return {
    tipo: 'negocio',
    id: n.id,
    nombre: n.nombre,
    puntos: g.saldo,
    nivel: g.nivel.nombre,
    avance: g.progreso,
    falta: g.siguiente ? `Te faltan ${g.faltan.toLocaleString('en-US')} para ser ${g.siguiente.nombre}` : null,
    gastados: g.gastados,
    logros: g.logros.filter((l) => l.desbloqueado).map((l) => l.nombre),
    enlaces: [
      ...(campanas.some((c) => c.company.id === n.companyId) ? [{ href: `/cliente/invita-y-gana?empresa=${n.id}`, titulo: `Gana ${PUNTOS.referido} puntos por cada amigo`, nota: null }] : []),
      // La ruleta es la del negocio activo: desde otro se abriría la que no es.
      ...(g.hayRuleta && n.companyId === user.activo ? [{ href: '/cliente/ruleta', titulo: 'Gira la ruleta', nota: null }] : []),
    ],
  }
}
