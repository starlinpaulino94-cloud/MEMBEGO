import Link from 'next/link'
import { Suspense } from 'react'
import { PublicarEmpresaButton } from '@/components/admin/PublicarEmpresaButton'
import { FotoProducto } from '@/components/cliente/inicio-nuevo/FotoProducto'
import { formatMoney } from '@/lib/format'
import type { DatosResumen } from '@/modules/admin/resumen/consultas'
import type { ExtrasDelInicio } from '@/modules/admin/resumen/inicio-nuevo'
import { detalleDePagos, fraseDeExistencias, pasosAMostrar, trazoDeVentas } from '@/modules/admin/resumen/inicio-nuevo-nucleo'
import type { OnboardingEmpresa } from '@/modules/empresas/onboarding'
import { ComercioNuevo, InventarioNuevo } from './ComercioEInventario'
import { PedidosPorAtender } from './PedidosPorAtender'
import { Fila, Ir, Tarjeta } from './piezas'
import { Serie14 } from './Serie14'

/**
 * EL INICIO DE LA EMPRESA EN EL DISEÑO NUEVO (docs/rediseno, `empresa.js` › inicio; fase 6).
 *
 * Solo pinta lo que dibuja la demo, con datos reales. Cada bloque sale de un permiso: `datos` y `extras` ya llegan sin lo que esta
 * persona no puede ver, y todo enlace pasa por `ve`.
 */

const fmt = (n: number) => new Intl.NumberFormat('es-DO').format(n)
const cuantos = (n: number, uno: string, varios: string) => `${fmt(n)} ${n === 1 ? uno : varios}`

export function InicioEmpresa({
  nombre,
  companyId,
  company,
  ve,
  puede,
  datos,
  extras,
  onboarding,
  ahora,
}: {
  nombre: string
  companyId: string
  company: { moneda: string; idioma: string; zonaHoraria: string }
  /** ¿Puede abrir esta pantalla? */
  ve: (href: string) => boolean
  puede: { finanzas: boolean; crearProducto: boolean; crearOferta: boolean; gestionarPedidos: boolean }
  datos: DatosResumen
  extras: ExtrasDelInicio
  onboarding: OnboardingEmpresa | null
  ahora: Date
}) {
  const miembros = datos.mes.membresias?.vigentes ?? null
  const hora = (d: Date) => new Intl.DateTimeFormat(company.idioma, { hour: 'numeric', minute: '2-digit', timeZone: company.zonaHoraria }).format(d)
  const vendido = extras.dinero
  const pedidos = extras.pedidos
  const hayVenta = vendido || pedidos || miembros !== null
  const pie = [pedidos ? cuantos(pedidos.abiertos, 'pedido abierto', 'pedidos abiertos') : null, miembros !== null ? cuantos(miembros, 'miembro activo', 'miembros activos') : null].filter(Boolean).join(', ')
  const oferta = extras.paraOfertar

  const pendientes = filasDeHoy({ datos, extras, ve, hora })
  const verConfigurar = onboarding && !(onboarding.publicado && onboarding.completados === onboarding.total)
  const cifras = cifrasDelMes({ datos, extras, company })

  return (
    <div className="emp-pantalla">
      <div className="emp-cab">
        <h1>Hola, {nombre}</h1>
        <span className="emp-acciones">
          {ve('/admin/scanner') ? <Ir href="/admin/scanner">Escanear QR</Ir> : null}
          {puede.crearProducto ? (
            <Ir href="/admin/catalogo/nuevo" variante="default">
              Agregar producto
            </Ir>
          ) : null}
        </span>
      </div>

      {hayVenta || puede.crearOferta ? (
        <div className="emp-dia" data-uno={!hayVenta || !puede.crearOferta || undefined}>
          {hayVenta ? (
            <section className="emp-venta" aria-labelledby="inicio-vendido">
              {/* Quien no puede ver dinero tiene los pedidos en su lugar, no un cero. */}
              <h2 id="inicio-vendido">{vendido ? 'Vendido hoy' : pedidos ? 'Pedidos abiertos' : 'Miembros activos'}</h2>
              <b>{vendido ? formatMoney(vendido.hoy, company, 0) : fmt(pedidos?.abiertos ?? miembros ?? 0)}</b>
              <span>{vendido ? pie : pedidos && miembros !== null ? cuantos(miembros, 'miembro activo', 'miembros activos') : ''}</span>
              {vendido ? (
                <svg viewBox="0 0 600 120" preserveAspectRatio="none" aria-hidden>
                  <path d={trazoDeVentas(vendido.horas)} />
                </svg>
              ) : null}
            </section>
          ) : null}
          {puede.crearOferta ? (
            <Link href={oferta ? `/admin/deals/nueva?item=${oferta.itemId}` : '/admin/deals/nueva'} prefetch={false} className="emp-promo">
              {oferta ? <FotoProducto src={oferta.imagen} nombre={oferta.nombre} sizes="(max-width: 860px) 100vw, 400px" className="emp-promo-foto" /> : null}
              <h2>{oferta ? `Haz que ${oferta.nombre.split(',')[0]!.trim()} salga en la portada` : 'Crea tu primera oferta'}</h2>
              <span>Crear oferta</span>
            </Link>
          ) : null}
        </div>
      ) : null}

      {pedidos ? (
        <PedidosPorAtender filas={pedidos.filas} idioma={company.idioma} ahora={ahora} puedeGestionar={puede.gestionarPedidos} puedeEscanear={ve('/admin/scanner')} />
      ) : null}

      {extras.existencias ? (
        <Link href="/admin/inventario?estado=BAJO" prefetch={false} className="emp-k">
          <h2>{extras.existencias.total > 0 ? `${cuantos(extras.existencias.total, 'producto', 'productos')} por agotarse` : 'Todo con existencias'}</h2>
          <span className="emp-mut">{fraseDeExistencias(extras.existencias.primeros, extras.existencias.total) || 'No tienes que reponer nada hoy'}</span>
        </Link>
      ) : null}

      <div className="emp-cols">
        {pendientes ? (
          <Tarjeta id="inicio-hoy" titulo="Hoy requiere acción">
            {pendientes.length > 0 ? <ul>{pendientes}</ul> : <p className="emp-mut">No tienes nada pendiente.</p>}
          </Tarjeta>
        ) : null}
        {verConfigurar ? <Configurar onboarding={onboarding} ve={ve} /> : null}
      </div>

      {cifras.length > 0 ? (
        <Tarjeta>
          <dl className="emp-nums">
            {cifras.map(([etiqueta, valor]) => (
              <div key={etiqueta}>
                <dt>{etiqueta}</dt>
                <dd>{valor}</dd>
              </div>
            ))}
          </dl>
          <p className="emp-mut">
            {datos.ventanaMes}.{datos.mes.seguidores !== undefined ? ' Seguidores, de los últimos 30 días.' : ''}
          </p>
        </Tarjeta>
      ) : null}

      <div className="emp-cols">
        {(datos.series ?? []).map((s) => (
          <Serie14 key={s.tipo} serie={s} idioma={company.idioma}>
            {s.tipo === 'registros' ? (
              <span className="emp-acciones">
                {ve('/admin/adquisicion') ? <Ir href="/admin/adquisicion">Ver origen de los registros</Ir> : null}
                {ve('/admin/reportes') ? <Ir href="/admin/reportes">Ver reportes</Ir> : null}
              </span>
            ) : null}
          </Serie14>
        ))}
      </div>

      <div className="emp-cols">
        <Suspense fallback={null}>
          <ComercioNuevo companyId={companyId} company={company} ve={ve} conFinanzas={puede.finanzas} lider={datos.mes.beneficioLider?.titulo} />
        </Suspense>
        {ve('/admin/inventario') ? (
          <Suspense fallback={null}>
            <InventarioNuevo companyId={companyId} company={company} porReponer={extras.existencias?.total ?? null} />
          </Suspense>
        ) : null}
      </div>
    </div>
  )
}

/** «Hoy requiere acción»: solo lo que de verdad espera a alguien. `null` si esta persona no tiene ninguno de estos bloques. */
function filasDeHoy({ datos, extras, ve, hora }: { datos: DatosResumen; extras: ExtrasDelInicio; ve: (href: string) => boolean; hora: (d: Date) => string }) {
  const { pagos, riesgo, promosVencen, mostrador } = datos
  const citas = mostrador?.citasHoy ?? null
  if (!pagos && !riesgo && !promosVencen && citas === null) return null
  const ir = (href: string, texto: string, etiqueta?: string) =>
    ve(href) ? [
      <Ir key={href} href={href} etiqueta={etiqueta}>
        {texto}
      </Ir>,
    ] : []
  const filas: React.ReactNode[] = []
  if (pagos && pagos.total > 0) {
    filas.push(<Fila key="pagos" titulo="Pagos por validar" detalle={detalleDePagos(pagos)} sello={{ texto: 'Por validar', tono: 'warning' }} acciones={ir('/admin/pagos', 'Ir a pagos')} />)
  }
  if (riesgo && riesgo.vencen7 > 0) {
    filas.push(
      <Fila
        key="vencen"
        titulo="Vencen en 7 días"
        detalle={cuantos(riesgo.vencen7, 'membresía', 'membresías')}
        sello={{ texto: 'Por vencer', tono: 'warning' }}
        acciones={ir('/admin/riesgo?vence=7&sinVisitas=0', 'Ver', 'Ver las membresías que vencen en 7 días')}
      />
    )
  }
  if (riesgo && riesgo.sinVisitas30 > 0) {
    filas.push(
      <Fila
        key="riesgo"
        titulo="Clientes en riesgo"
        detalle={`${fmt(riesgo.sinVisitas30)} sin visitas en 30 días`}
        sello={{ texto: 'En riesgo', tono: 'warning' }}
        acciones={[...ir('/admin/riesgo?sinVisitas=30&vence=0', 'Ver en riesgo'), ...ir('/admin/audiencia', 'Dirigir una campaña')]}
      />
    )
  }
  if (promosVencen && promosVencen.total > 0) {
    filas.push(
      <Fila
        key="promos"
        titulo="Beneficios por vencer"
        detalle={promosVencen.total === 1 ? '1 termina en 7 días' : `${fmt(promosVencen.total)} terminan en 7 días`}
        sello={{ texto: 'Vence pronto', tono: 'warning' }}
        acciones={ir('/admin/promociones', 'Ver beneficios')}
      />
    )
  }
  if (citas !== null && citas > 0) {
    filas.push(<Fila key="citas" titulo="Citas de hoy" detalle={extras.proximaCita ? `${fmt(citas)}, la próxima a las ${hora(extras.proximaCita)}` : fmt(citas)} acciones={ir('/admin/citas', 'Ver agenda')} />)
  }
  return filas
}

/** Los pasos del asistente de hoy: lo último que se completó y lo que sigue. Al completar uno, aparece el siguiente. */
function Configurar({ onboarding, ve }: { onboarding: OnboardingEmpresa; ve: (href: string) => boolean }) {
  return (
    <Tarjeta id="inicio-configurar" titulo="Termina de configurar tu negocio">
      <ul>
        {pasosAMostrar(onboarding.items).map((i) => (
          <Fila
            key={i.key}
            titulo={i.label}
            sello={i.done ? { texto: 'Completado', tono: 'success' } : { texto: 'Pendiente', tono: 'warning' }}
            acciones={!i.done && ve(i.href) ? [<Ir key="abrir" href={i.href} etiqueta={`Abrir: ${i.cta}`}>Abrir</Ir>] : undefined}
          />
        ))}
      </ul>
      {onboarding.publicado ? null : <PublicarEmpresaButton habilitado={onboarding.listoParaPublicar} />}
    </Tarjeta>
  )
}

function cifrasDelMes({ datos, extras, company }: { datos: DatosResumen; extras: ExtrasDelInicio; company: { moneda: string; idioma: string } }): [string, string][] {
  const { mes } = datos
  const cifras: [string, string | null][] = [
    ['Ingresos', extras.dinero ? formatMoney(extras.dinero.mes, company, 0) : null],
    ['Membresías activas', mes.membresias ? fmt(mes.membresias.vigentes) : null],
    ['Canjes', mes.canjes ? fmt(mes.canjes.mes) : null],
    ['Clientes nuevos', mes.clientesNuevos !== undefined ? fmt(mes.clientesNuevos) : null],
    ['Seguidores nuevos', mes.seguidores !== undefined ? fmt(mes.seguidores) : null],
    ['Canjes de hoy', mes.canjes ? fmt(mes.canjes.hoy) : null],
  ]
  return cifras.filter((c): c is [string, string] => c[1] !== null)
}
