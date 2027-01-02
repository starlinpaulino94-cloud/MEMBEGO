import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Tabla, type Columna } from '@/components/ui/tabla'
import { Ir, Tarjeta } from '@/components/admin/inicio-nuevo/piezas'
import type { Paginacion } from '@/lib/paginacion'
import { direccion } from '@/modules/admin/diario/nucleo'
import { diasDesde, waLink, type Cola, type FilaSeguimiento } from '@/modules/pagos/colasMezcla'
import type { Lista, PagoDecidido, PagoPorValidar, PagosPorValidar } from '@/modules/pagos/validar-nuevo'
import { Avatar, Cabecera, CampoOpciones, CampoTexto, Cifras, FilaDeLista, Filtros, Opciones, Paginas, SinNada } from '../piezas'

export const RUTA_PAGOS = '/admin/pagos'

const COLAS_NUEVAS: readonly (readonly [Cola, string])[] = [
  ['transferencias', 'Transferencias'],
  ['sucursal', 'En sucursal'],
  ['cambios', 'Cambios de plan'],
  ['compras', 'Compras de promociones'],
  ['seguimiento', 'En seguimiento'],
]
const VER = [
  { clave: '', texto: 'Todo' },
  { clave: 'por-validar', texto: 'Por validar' },
  { clave: 'aprobado', texto: 'Aprobado' },
] as const
export type VerPagos = (typeof VER)[number]['clave']
export const leerVer = (v: string | undefined): VerPagos => VER.find((x) => x.clave === v)?.clave ?? ''

/** «Plan mensual, transferencia Banreservas». */
export const detalleDelPago = (p: PagoPorValidar) => `${p.concepto}${p.situacion === 'compra' || p.metodo ? `, ${p.metodo ?? 'transferencia'}` : ''}${p.situacion === 'cambio' && !p.comprobante ? ', falta el comprobante' : ''}`

export interface PermisosDePagos {
  /** Qué puede aprobar y rechazar esta persona, según lo que sea el pago. */
  aprobar: Record<PagoPorValidar['situacion'] | 'sucursal-c', boolean>
  rechazar: Record<PagoPorValidar['situacion'] | 'sucursal-c', boolean>
  evidencia: boolean
  nota: boolean
}
export const puedeCon = (tabla: PermisosDePagos['aprobar'], p: PagoPorValidar) => tabla[p.situacion === 'sucursal' && p.clase === 'c' ? 'sucursal-c' : p.situacion]

export function PagosNuevos({
  datos,
  porValidar,
  aprobados,
  rechazados,
  cola,
  ver,
  q,
  paginacion,
  permisos,
  dinero,
  cuando,
}: {
  /** `null`: no se pudo leer. */
  datos: PagosPorValidar | null
  porValidar: number
  aprobados: PagoDecidido[]
  rechazados: number
  cola: Cola | ''
  ver: VerPagos
  q?: string
  paginacion: Paginacion
  permisos: PermisosDePagos
  dinero: (n: number) => string
  cuando: (d: Date) => string
}) {
  const parametros = { q, cola, ver }
  const validar = datos?.validar
  // Lo ya aprobado va después de todo lo pendiente: en la última página, no repetido en cada una.
  const ultima = !validar || paginacion.saltar + validar.filas.length >= validar.total
  const buenos = aprobados.filter((a) => !q || a.cliente.toLowerCase().includes(q.toLowerCase()))
  const conBuenos = ver === 'aprobado' || (ver === '' && !cola && ultima)
  const pendientes = ver === 'aprobado' ? [] : (validar?.filas ?? [])
  const nada = pendientes.length === 0 && !(conBuenos && buenos.length > 0)
  return (
    <div className="emp-pantalla">
      <Cabecera titulo="Pagos por validar" texto="Transferencias y comprobantes que envían tus clientes. Al aprobar, su membresía o beneficio se activa solo." />
      <Cifras
        etiqueta="Los pagos en cifras"
        datos={[
          ['Por validar', porValidar],
          ['Aprobados hoy', aprobados.length],
          ['Rechazados hoy', rechazados],
        ]}
      />
      <Filtros ruta={RUTA_PAGOS} etiqueta="Buscar pagos" hay={!!(q || cola)} guardar={{ ver }}>
        <CampoTexto nombre="q" etiqueta="Buscar" valor={q} pista="Cliente o referencia" />
        <CampoOpciones nombre="cola" etiqueta="Cola" valor={cola} todas="Todas" opciones={COLAS_NUEVAS} />
      </Filtros>
      {!datos ? (
        <Tarjeta>
          <SinNada>No se pudieron cargar los pagos. Intenta de nuevo en un momento.</SinNada>
        </Tarjeta>
      ) : null}
      {validar ? (
        <Tarjeta>
          <Opciones etiqueta="Qué pagos ver" opciones={VER.map((v) => ({ texto: v.texto, activa: v.clave === ver, href: direccion(RUTA_PAGOS, { q, cola, ver: v.clave }) }))} />
          {nada ? <SinNada>{q || cola || ver ? 'No hay nada con ese filtro.' : 'No hay transferencias ni comprobantes esperando.'}</SinNada> : null}
          <ul>
            {pendientes.map((p) => (
              <FilaDeLista
                key={p.clave}
                delante={<Avatar nombre={p.cliente} />}
                titulo={p.cliente}
                href={direccion(RUTA_PAGOS, { pago: p.clave })}
                detalle={detalleDelPago(p)}
                dato={dinero(p.monto)}
                sello={{ texto: 'Por validar', tono: 'warning' }}
                acciones={
                  puedeCon(permisos.aprobar, p) ? (
                    <Ir href={direccion(RUTA_PAGOS, { pago: p.clave, decidir: 'aprobar' })} etiqueta={`Aprobar el pago de ${p.cliente}`}>
                      Aprobar
                    </Ir>
                  ) : null
                }
              />
            ))}
            {conBuenos ? buenos.map((a) => <FilaDeLista key={a.clave} delante={<Avatar nombre={a.cliente} />} titulo={a.cliente} detalle={a.concepto} dato={a.monto == null ? undefined : dinero(a.monto)} sello={{ texto: 'Aprobado', tono: 'success' }} />) : null}
          </ul>
        </Tarjeta>
      ) : null}
      {validar && ver !== 'aprobado' ? <Paginas ruta={RUTA_PAGOS} parametros={parametros} paginacion={paginacion} total={validar.total} que="pagos" /> : null}
      {datos?.sucursal && (datos.sucursal.total > 0 || cola === 'sucursal') ? (
        <Seccion id="pagos-sucursal" titulo="Pagos en sucursal" lista={datos.sucursal} elegida={cola === 'sucursal'} cola="sucursal" q={q} paginacion={paginacion}>
          <Tabla caption="Pagos en sucursal" filas={datos.sucursal.filas} columnas={enSucursal({ permisos, dinero, cuando })} claveDe={(p) => p.clave} />
        </Seccion>
      ) : null}
      {datos?.seguimiento && (datos.seguimiento.total > 0 || cola === 'seguimiento') ? (
        <Seccion id="pagos-seguimiento" titulo="En seguimiento" lista={datos.seguimiento} elegida={cola === 'seguimiento'} cola="seguimiento" q={q} paginacion={paginacion}>
          <Tabla caption="Empezaron un pago y no lo terminaron" filas={datos.seguimiento.filas} columnas={EN_SEGUIMIENTO} claveDe={(s) => s.key} />
        </Seccion>
      ) : null}
    </div>
  )
}

function Seccion({ id, titulo, lista, elegida, cola, q, paginacion, children }: { id: string; titulo: string; lista: Lista<unknown>; elegida: boolean; cola: Cola; q?: string; paginacion: Paginacion; children: React.ReactNode }) {
  return (
    <>
      <Tarjeta id={id} titulo={titulo} accion={!elegida && lista.total > lista.filas.length ? <Ir href={direccion(RUTA_PAGOS, { cola, q })} variante="link">{`Ver los ${lista.total}`}</Ir> : undefined}>
        {lista.filas.length ? children : <SinNada>{q ? 'No hay nada con ese filtro.' : 'No hay nadie aquí.'}</SinNada>}
      </Tarjeta>
      {elegida ? <Paginas ruta={RUTA_PAGOS} parametros={{ q, cola }} paginacion={paginacion} total={lista.total} que="pagos" /> : null}
    </>
  )
}

const Nombre = ({ href, children }: { href: string; children: string }) => (
  <Link href={href} prefetch={false} className="emp-lnk">
    {children}
  </Link>
)

function enSucursal({ permisos, dinero, cuando }: { permisos: PermisosDePagos; dinero: (n: number) => string; cuando: (d: Date) => string }): Columna<PagoPorValidar>[] {
  return [
    { clave: 'cliente', encabezado: 'Cliente', celda: (p) => <Nombre href={direccion(RUTA_PAGOS, { pago: p.clave })}>{p.cliente}</Nombre> },
    { clave: 'referencia', encabezado: 'Referencia (caja)', celda: (p) => p.referencia ?? 'Sin referencia' },
    { clave: 'solicitado', encabezado: 'Solicitado', celda: (p) => cuando(p.solicitado) },
    { clave: 'sucursal', encabezado: 'Sucursal elegida', celda: (p) => p.sucursal?.nombre ?? 'Sin elegir' },
    { clave: 'monto', encabezado: 'Monto a cobrar', alineacion: 'derecha', celda: (p) => <b>{dinero(p.monto)}</b> },
    {
      clave: 'cobrar',
      encabezado: 'Acción',
      soloLector: true,
      alineacion: 'derecha',
      celda: (p) =>
        puedeCon(permisos.aprobar, p) ? (
          <Ir href={direccion(RUTA_PAGOS, { pago: p.clave, decidir: 'aprobar' })} etiqueta={`Cobrar a ${p.cliente}`}>
            Cobrar
          </Ir>
        ) : null,
    },
  ]
}

const EN_SEGUIMIENTO: Columna<FilaSeguimiento>[] = [
  { clave: 'cliente', encabezado: 'Cliente', celda: (s) => <Nombre href={`/admin/clientes/${s.clienteId}`}>{s.cliente.nombre}</Nombre> },
  // «Plan Plan mensual»: la palabra de delante la pone la cola de siempre, y casi todos los planes ya la llevan en el nombre.
  { clave: 'concepto', encabezado: 'Quería', celda: (s) => s.concepto.replace(/^(Plan|Promoción) /, '') },
  { clave: 'situacion', encabezado: 'Situación' },
  {
    clave: 'fecha',
    encabezado: 'Desde hace',
    celda: (s) => {
      const d = diasDesde(s.fecha)
      return d === 0 ? 'hoy' : `${d} día${d === 1 ? '' : 's'}`
    },
  },
  {
    clave: 'contactar',
    encabezado: 'Acción',
    soloLector: true,
    alineacion: 'derecha',
    celda: (s) => {
      const wa = waLink(s.cliente.telefono)
      return (
        <span className="emp-acciones">
          {wa ? (
            <Button asChild variant="secondary">
              <a href={wa} target="_blank" rel="noopener noreferrer" aria-label={`Contactar por WhatsApp a ${s.cliente.nombre}`}>
                Contactar
              </a>
            </Button>
          ) : null}
          <Button asChild variant="secondary">
            <a href={`mailto:${s.cliente.email}`} aria-label={`Enviar un correo a ${s.cliente.nombre}`}>
              Enviar correo
            </a>
          </Button>
        </span>
      )
    },
  },
]
