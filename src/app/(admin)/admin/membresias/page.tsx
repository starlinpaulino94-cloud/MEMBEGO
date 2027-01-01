import Form from 'next/form'
import { conEmpresa } from '@/lib/tenant'
import Link from 'next/link'
import { Search } from 'lucide-react'
import { ADMIN_ROLES } from '@/types'
import { requireRole } from '@/lib/auth/guards'
import { requireCompanyContext } from '@/lib/auth/company-context'
import {
  ESTADOS_MEMBRESIA,
  USOS_OPCIONES,
  hayFiltrosMembresias,
  leerFiltrosMembresias,
  whereMembresias,
} from '@/modules/admin/membresiasFiltro'
import {
  DIAS_PARA_VENCER,
  DIAS_SIN_VISITAS,
  urlConFiltros,
} from '@/modules/admin/filtrosComunes'
import { FiltrosChips, type GrupoFiltro } from '@/components/admin/FiltrosChips'
import { MembresíasTable, type MembershipRow } from '@/components/admin/MembresíasTable'
import type { PlanOption } from '@/components/admin/CambiarPlanDialog'
import { formatPrice } from '@/lib/format'
import { PageHeader } from '@/components/ui/page-header'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { leerPaginacion } from '@/lib/paginacion'
import { TablaPaginacion } from '@/components/tablas/TablaPaginacion'
import { BotonExportar } from '@/components/ui/boton-exportar'
import { TARIFAS_DEL_PLAN, VEHICULOS_PROTEGIDOS, precioDelPlan } from '@/modules/membresia/precio'

import { notFound, redirect } from 'next/navigation'
import { Activar, Ajustar, CambiarDePlan, Cancelar, Renovar } from '@/components/admin/clientela/FormulariosDeMembresia'
import { FichaDeMiembro, MiembrosNuevos, PASOS_DE_MIEMBRO } from '@/components/admin/clientela/Miembros'
import { VenderMembresia } from '@/components/admin/clientela/VenderMembresia'
import { RUTA_MIEMBROS } from '@/components/admin/clientela/rutas'
import { VistaPrevia } from '@/components/admin/diario/comprobantes/VistaPrevia'
import { Exportar, POR_PAGINA as FILAS_NUEVAS } from '@/components/admin/diario/piezas'
import { puedeFuncion, puedeSeccion } from '@/lib/auth/guards'
import { formatDate, formatMoneyExacto } from '@/lib/format'
import { clientesSinMembresia, getCifrasDeMiembros, getMiembro, getMiembros, getPlanesParaElegir, permisosDeMembresia } from '@/modules/admin/clientela/miembros'
import { direccion, texto } from '@/modules/admin/diario/nucleo'
import { getRegionalPrefs } from '@/modules/empresas/regional'
import { redisenoEncendido } from '@/modules/rediseno/interruptor'

export const dynamic = 'force-dynamic'

const POR_PAGINA = 50

/**
 * Membresías — CON TOTAL REAL, PAGINADA Y BUSCADA EN EL SERVIDOR
 * (auditoría 2026-08 · A-5 y B-10).
 *
 * QUÉ ESTABA MAL. `take: 200` sin `skip` y sin `count`, y el encabezado
 * imprimía `memberships.length`. Con 51 membresías coincidía por casualidad;
 * a partir de la 201 la pantalla habría dicho «200 membresías compradas» para
 * siempre, y las demás habrían sido inalcanzables — esta pantalla no tenía
 * paginación. El buscador, además, filtraba en el navegador sobre esas 200
 * filas: buscar a un cliente antiguo no lo encontraba nunca.
 *
 * Es exactamente el mismo fallo (M-07) que `/admin/clientes` ya había
 * corregido, y que aquí seguía vivo. La corrección es la misma: contar,
 * paginar y buscar en el servidor.
 *
 * ADEMÁS: el chip «Activas» ahora significa VIGENTE (activa y sin vencer). Nada
 * vencía las membresías solas —ver `modules/membresia/vigencia.ts`— así que
 * este filtro enseñaba como activas membresías que el escáner ya rechazaba.
 * Y entran los dos estados que faltaban: una membresía con el pago rechazado no
 * aparecía bajo NINGUNA pestaña.
 */

export default async function MembresiasPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>
}) {
  const user = await requireRole(ADMIN_ROLES)
  const sp = await searchParams
  const companyId = await requireCompanyContext(user)
  if (await redisenoEncendido(user.email)) return <DisenoNuevo companyId={companyId} sp={sp} />
  const pag = leerPaginacion(sp, POR_PAGINA)
  const busqueda = (sp.q ?? '').trim()

  const f = leerFiltrosMembresias(sp)

  // El filtro vive en `modules/admin/membresiasFiltro`: la exportación usa el
  // MISMO, para que el CSV no pueda separarse de lo que se ve.
  const where = whereMembresias(companyId, sp)

  let memberships: MembershipRow[] = []
  let planes: PlanOption[] = []
  let categorias: { id: string; nombre: string }[] = []
  let total = 0
  let fallo = false
  try {
    const [data, planesData, cuenta, tipos] = await conEmpresa(companyId,
      (tx) => Promise.all([
        tx.membership.findMany({
          where,
          include: { plan: true, cliente: true, vehiculos: VEHICULOS_PROTEGIDOS },
          // Lo que vence antes, primero: con el filtro de vencimiento puesto,
          // el orden por fecha de creación enterraba lo urgente.
          orderBy: f.vence
            ? [{ fechaVencimiento: 'asc' }]
            : [{ createdAt: 'desc' }],
          skip: pag.saltar,
          take: pag.tomar,
        }),
        // Planes activos de la empresa para el cambio de plan directo por el
        // admin (política: el cliente no puede cambiar su plan desde la app).
        tx.plan.findMany({
          where: { ...(companyId ? { companyId } : {}), activo: true },
          orderBy: [{ orden: 'asc' }, { precio: 'asc' }],
          select: { id: true, nombre: true, precio: true, preciosPorCategoria: TARIFAS_DEL_PLAN },
        }),
        tx.membership.count({ where }),
        // Categorías de vehículo: solo se ofrece el filtro si el negocio las usa.
        tx.tipoVehiculo
          .findMany({
            where: { ...(companyId ? { companyId } : {}), activo: true },
            orderBy: { nivelTarifario: 'asc' },
            select: { id: true, nombre: true },
          })
          .catch(() => []),
      ])
    )
    // Cada fila lleva lo que costaría cada plan para SU vehículo: es lo que cobra el cambio de plan.
    memberships = data.map(({ vehiculos, ...m }) => ({
      ...m,
      precios: Object.fromEntries(planesData.map((p) => [p.id, formatPrice(precioDelPlan(p, vehiculos))])),
    })) as unknown as MembershipRow[]
    total = cuenta
    categorias = tipos
    planes = planesData.map((p) => ({
      id: p.id,
      nombre: p.nombre,
      precioLabel: formatPrice(Number(p.precio)),
    }))
  } catch (e) {
    fallo = true
    console.error('[admin-membresias]', e)
  }

  const desde = total === 0 ? 0 : pag.saltar + 1
  const hasta = Math.min(pag.saltar + pag.tomar, total)

  const grupos: GrupoFiltro[] = [
    {
      clave: 'estado',
      titulo: 'Estado',
      activo: f.estado,
      opciones: ESTADOS_MEMBRESIA.map((e) => ({ valor: e.clave, label: e.label })),
    },
    {
      clave: 'vence',
      titulo: 'Vence en',
      activo: f.vence ? String(f.vence) : undefined,
      opciones: DIAS_PARA_VENCER.map((d) => ({ valor: String(d), label: `${d} días` })),
    },
    {
      clave: 'usos',
      titulo: 'Usos',
      activo: f.usos,
      opciones: USOS_OPCIONES.map((u) => ({ valor: u.clave, label: u.label })),
    },
    {
      clave: 'sinVisitas',
      titulo: 'Sin venir',
      activo: f.sinVisitas ? String(f.sinVisitas) : undefined,
      opciones: DIAS_SIN_VISITAS.map((d) => ({ valor: String(d), label: `+${d} días` })),
    },
    ...(planes.length > 1
      ? [
          {
            clave: 'plan',
            titulo: 'Plan',
            activo: f.plan,
            opciones: planes.map((p) => ({ valor: p.id, label: p.nombre })),
          },
        ]
      : []),
    ...(categorias.length > 0
      ? [
          {
            clave: 'vehiculo',
            titulo: 'Categoría',
            activo: f.vehiculo,
            opciones: categorias.map((c) => ({ valor: c.id, label: c.nombre })),
          },
        ]
      : []),
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Clientes"
        title="Membresías"
        description={
          fallo
            ? 'No se pudieron cargar las membresías.'
            : total === 0
              ? 'Ninguna membresía coincide con lo que buscas.'
              : `Quién tiene qué. ${desde}–${hasta} de ${total}`
        }
        action={
          <Button asChild variant="outline">
            <Link href="/admin/planes">Ver planes</Link>
          </Button>
        }
      />

      <FiltrosChips
        base="/admin/membresias"
        params={sp}
        grupos={grupos}
        hayFiltros={hayFiltrosMembresias(f)}
      />

      {/* `next/form` navega sin JavaScript: el buscador sigue funcionando con
          mala conexión o antes de que cargue el bundle. Los filtros activos
          viajan ocultos para que buscar no los borre. */}
      <Form action="/admin/membresias" className="flex max-w-2xl gap-2">
        {(['estado', 'vence', 'usos', 'sinVisitas', 'plan', 'vehiculo'] as const).map((k) =>
          sp[k] ? <input key={k} type="hidden" name={k} value={sp[k]} /> : null
        )}
        <Input
          name="q"
          aria-label="Buscar membresías"
          defaultValue={busqueda}
          placeholder="Buscar por cliente, correo, teléfono o plan…"
          className="min-h-10"
          autoComplete="off"
        />
        <Button type="submit" variant="outline" className="shrink-0">
          <Search className="h-4 w-4" />
        </Button>
        {/* Enlace al servidor: se lleva TODO el filtro, no la página visible. */}
        <BotonExportar
          href={urlConFiltros('/admin/membresias/export', sp, {})}
          variant="outline"
          className="shrink-0"
        />
      </Form>

      <MembresíasTable data={memberships} planes={planes} />

      <TablaPaginacion
        paginacion={pag}
        total={total}
        params={sp}
        etiqueta="membresías"
      />
    </div>
  )
}


async function DisenoNuevo({ companyId, sp }: { companyId: string; sp: Record<string, string | undefined> }) {
  const ahora = new Date()
  const [prefs, puede] = await Promise.all([getRegionalPrefs(companyId), permisosDeMembresia()])
  const formato = { dinero: (n: number) => formatMoneyExacto(n, prefs), fecha: (d: Date) => formatDate(d, prefs) }
  const f = leerFiltrosMembresias(sp)
  const filtros = { q: f.q || undefined, estado: f.estado, plan: f.plan, vence: f.vence ? String(f.vence) : undefined, sinVisitas: f.sinVisitas ? String(f.sinVisitas) : undefined, usos: f.usos, vehiculo: f.vehiculo }

  if (sp.ver === 'exportar') return <div className="emp-pantalla"><Exportar volver={direccion(RUTA_MIEMBROS, filtros)} destino={`${RUTA_MIEMBROS}/export`} filtros={filtros} /></div>

  if (sp.ver === 'vender' && puede.crear) {
    const id = texto(sp.cliente)
    const [encontrados, cliente, planes] = await Promise.all([
      id ? [] : clientesSinMembresia(companyId, f.q),
      id ? conEmpresa(companyId, (tx) => tx.cliente.findFirst({ where: { id, companyId }, select: { id: true, nombre: true, memberships: { select: { id: true }, take: 1 } } })) : null,
      getPlanesParaElegir(companyId),
    ])
    if (id && !cliente) notFound()
    // Ya tiene una: la que se le acaba de vender, o la que tenía. Se enseña esa.
    if (cliente?.memberships[0]) redirect(direccion(RUTA_MIEMBROS, { miembro: cliente.memberships[0].id }))
    return <VenderMembresia companyId={companyId} cliente={cliente} encontrados={encontrados} q={f.q} planes={planes} puedeConfirmar={puede.confirmar} volver={RUTA_MIEMBROS} dinero={formato.dinero} />
  }

  const id = texto(sp.miembro)
  if (id) {
    const datos = await getMiembro(companyId, id)
    if (!datos) notFound()
    const volver = direccion(RUTA_MIEMBROS, { miembro: id })
    const paso = PASOS_DE_MIEMBRO.find((x) => x === sp.ver)
    const { m } = datos
    // Cada acción vuelve a comprobar su permiso: aquí solo se evita enseñar un formulario que iba a fallar.
    if (paso === 'ajuste' && puede.ajustar && !m.plan.esIlimitado) return <Ajustar m={m} volver={volver} />
    if (paso === 'plan' && puede.plan) return <CambiarDePlan m={m} volver={volver} planes={await getPlanesParaElegir(companyId, m.vehiculos)} dinero={formato.dinero} />
    if (paso === 'renovar' && puede.renovar) return <Renovar m={m} volver={volver} ahora={ahora} {...formato} />
    if (paso === 'cancelar' && puede.cancelar && m.estado === 'ACTIVA') return <Cancelar m={m} volver={volver} />
    if (paso === 'activar' && puede.confirmar && m.estado === 'PENDIENTE') return <Activar m={m} volver={volver} dinero={formato.dinero} />
    if (paso === 'comprobante' && datos.comprobante) return <div className="emp-pantalla"><VistaPrevia id={datos.comprobante.id} impresiones={datos.comprobante.impresiones} volver={volver} dinero={formato.dinero} /></div>
    return <FichaDeMiembro datos={datos} puede={puede} verCliente={await puedeSeccion('clientes')} ahora={ahora} {...formato} />
  }

  const paginacion = leerPaginacion(sp, FILAS_NUEVAS)
  const fallo = (que: string) => (e: unknown) => {
    console.error(`[admin-membresias] diseño nuevo: ${que}`, e)
    return null
  }
  const [datos, cifras, planes, categorias, verPlanes] = await Promise.all([
    getMiembros(companyId, filtros, paginacion, ahora).catch(fallo('lista')),
    getCifrasDeMiembros(companyId, await puedeFuncion('reportes', 'ver_financieros'), prefs?.zonaHoraria || 'America/Santo_Domingo', ahora).catch(fallo('cifras')),
    conEmpresa(companyId, (tx) => tx.plan.findMany({ where: { companyId }, orderBy: [{ orden: 'asc' }, { nombre: 'asc' }], select: { id: true, nombre: true } })).catch(() => []),
    conEmpresa(companyId, (tx) => tx.tipoVehiculo.findMany({ where: { companyId, activo: true }, orderBy: { nivelTarifario: 'asc' }, select: { id: true, nombre: true } })).catch(() => []),
    puedeSeccion('planes'),
  ])
  return <MiembrosNuevos datos={datos} cifras={cifras} filtros={filtros} planes={planes} categorias={categorias} paginacion={paginacion} puede={puede} verPlanes={verPlanes} ahora={ahora} {...formato} />
}
