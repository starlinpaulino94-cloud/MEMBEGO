import { Children } from 'react'
import Link from 'next/link'
import { CLASE_IMPRIMIBLE, ESTILOS_DE_IMPRESION } from '@/components/ui/reporte-imprimible'
import { Dato, Ir, Tarjeta } from '@/components/admin/inicio-nuevo/piezas'
import { Columnas, Tramos } from '@/components/admin/marketing/piezas'
import type { Kpi } from '@/modules/reportes/queries'
import { direccion, type Parametros } from '@/modules/admin/diario/nucleo'
import type { ContextoDeReporte } from '@/modules/admin/reportes/contexto'
import { AGRUPAR, cambio, columnasDeSerie, COMPARAR, cuantos, PERIODOS, sinParentesis } from '@/modules/admin/reportes/nucleo'
import { fichaDeCliente } from '../clientela/rutas'
import { Cabecera, CampoOpciones, Exportar, Filtros, SinNada } from '../diario/piezas'
import { CamposDelPeriodo } from './CamposDelPeriodo'
import { BotonImprimir } from '@/components/ui/boton-imprimir'

/** Las piezas que comparten los reportes: el marco que también se imprime, las cifras con su comparación, los dibujos y los avisos. */

/** Cabecera, botones y todo lo de dentro. Al imprimir salen el negocio, el periodo y las cifras; no salen los filtros ni los botones. */
export function MarcoDeReporte({
  ctx,
  titulo,
  texto,
  exportar,
  antes,
  despues,
  children,
}: {
  ctx: ContextoDeReporte
  titulo: string
  texto?: string
  /** La dirección de «Exportar Excel», o nada si la persona no puede descargar. */
  exportar?: string | null
  antes?: React.ReactNode
  despues?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <div className={`emp-pantalla ${CLASE_IMPRIMIBLE}`}>
      <style>{ESTILOS_DE_IMPRESION}</style>
      <Cabecera titulo={titulo} texto={texto}>
        {antes}
        {exportar ? <Ir href={exportar}>Exportar Excel</Ir> : null}
        <BotonImprimir label="Imprimir" icono={false} />
        {despues}
      </Cabecera>
      <p className="emp-mut hidden print:block">
        {ctx.empresa}. {ctx.rango.desdeDia} a {ctx.rango.hastaDia}. Generado el {ctx.generado}.
      </p>
      {children}
    </div>
  )
}

/** «Exportar» de un reporte: el mismo periodo y el mismo filtro que se están viendo, en un libro de Excel. */
export function ExportarReporte({ ctx, ruta, destino, filtro = {} }: { ctx: ContextoDeReporte; ruta: string; destino: string; filtro?: Record<string, string | undefined> }) {
  const { comparar, g } = ctx.periodo
  return (
    <div className="emp-pantalla">
      <Exportar
        volver={direccion(ruta, { ...ctx.periodo, ...filtro })}
        destino={destino}
        filtros={{ desde: ctx.rango.desdeDia, hasta: ctx.rango.hastaDia, formato: 'xlsx', comparar: comparar === 'no' ? undefined : comparar, g, ...filtro }}
        elegir={Object.values(filtro).some(Boolean)}
      />
    </div>
  )
}

/** Las cifras de arriba. Con `Kpi`, debajo va cuánto cambió contra el periodo con el que se compara. */
export function CifrasConCambio({ ctx, etiqueta, datos }: { ctx: ContextoDeReporte; etiqueta: string; datos: readonly (readonly [string, React.ReactNode, Kpi?] | null)[] }) {
  return (
    <section className="emp-k" aria-label={etiqueta}>
      <dl className="emp-nums">
        {datos.map((d) =>
          d ? (
            <div key={d[0]}>
              <dt>{d[0]}</dt>
              <dd>
                {d[1]}
                {ctx.comparar && d[2] ? <small>{cambio(d[2])}</small> : null}
              </dd>
            </div>
          ) : null
        )}
      </dl>
    </section>
  )
}

/** La tarjeta de filtros de todo reporte. `children`: los filtros propios (sucursal, empleado, servicio). */
export function FiltroDelPeriodo({ ctx, ruta, sp, children }: { ctx: ContextoDeReporte; ruta: string; sp: Parametros; children?: React.ReactNode }) {
  return (
    <Filtros ruta={ruta} etiqueta="Periodo del reporte" hay={Object.values(sp).some(Boolean)}>
      <CamposDelPeriodo periodos={PERIODOS} periodo={ctx.rango.preset} desde={ctx.rango.desdeDia} hasta={ctx.rango.hastaDia} />
      {children}
      <CampoOpciones nombre="comparar" etiqueta="Comparar contra" valor={ctx.comparar ? ctx.rango.comparacion : 'no'} opciones={COMPARAR} />
      <CampoOpciones nombre="g" etiqueta="Agrupar por" valor={ctx.rango.granularidad} opciones={AGRUPAR} />
    </Filtros>
  )
}

export const CampoSucursal = ({ sucursales, valor }: { sucursales: readonly { id: string; nombre: string }[]; valor?: string }) => (
  <CampoOpciones nombre="sucursal" etiqueta="Sucursal" valor={valor} todas="Todas las sucursales" opciones={sucursales.map((s) => [s.id, s.nombre] as const)} />
)
export const CampoEmpleado = ({ equipo, valor }: { equipo: readonly { id: string; name: string }[]; valor?: string }) => (
  <CampoOpciones nombre="empleado" etiqueta="Empleado" valor={valor} todas="Todos los empleados" opciones={equipo.map((e) => [e.id, e.name] as const)} />
)

/** Algo que hay que saber antes de creerse las cifras. */
export function Ojo({ titulo, children, href, ver }: { titulo: string; children?: React.ReactNode; href?: string; ver?: string }) {
  return (
    <div className="emp-aviso" data-tono="ojo" role="status">
      <b>{titulo}</b>
      {children ? <p>{children}</p> : null}
      {href ? (
        <Link href={href} prefetch={false} className="underline print:hidden">
          {ver}
        </Link>
      ) : null}
    </div>
  )
}

/** Los avisos comunes: una consulta que falló, un periodo más largo de lo que cabe en el dibujo y el filtro puesto (que se imprime). */
export function AvisosDelReporte({ ctx, incompleto, filtro }: { ctx: ContextoDeReporte; incompleto: boolean; filtro?: readonly (string | undefined)[] }) {
  const puesto = filtro?.filter(Boolean)
  return (
    <>
      {incompleto ? <Ojo titulo="El reporte está incompleto">Alguna consulta no respondió, así que hay cifras que pueden salir en cero sin serlo. Recarga en unos segundos antes de decidir con estos números.</Ojo> : null}
      {puesto?.length ? <p className="emp-mut">Estás viendo solo: {puesto.join(', ')}.</p> : null}
      {ctx.rango.serieRecortada ? <Ojo titulo="El periodo es muy largo para el día a día">Las columnas enseñan el primer año. Las cifras de arriba sí cubren todo lo que elegiste.</Ojo> : null}
    </>
  )
}

/** Una tarjeta con barras acostadas y, si hay, el botón que lleva a su reporte. Sin datos, lo dice. */
/**
 * Las tarjetas chicas van de tres en tres; si quedan cuatro, de dos en dos, y una sola ocupa todo el ancho: la misma cuenta que
 * hace la demo. Lo que no sale hoy (un permiso, un dato que falta) no deja hueco.
 */
export function Grupos({ children }: { children: React.ReactNode }) {
  const quedan = Children.toArray(children)
  const filas: React.ReactNode[][] = []
  while (quedan.length) filas.push(quedan.splice(0, quedan.length === 4 ? 2 : 3))
  return filas.map((fila, i) =>
    fila.length === 1 ? (
      fila[0]
    ) : (
      <div key={i} className="emp-cols">
        {fila}
      </div>
    )
  )
}

export function Barras({
  id,
  titulo,
  datos,
  escrito,
  vacio = 'Nada en este periodo.',
  children,
}: {
  id: string
  titulo: string
  datos: readonly (readonly [string, number])[]
  escrito?: (n: number) => string
  vacio?: string
  children?: React.ReactNode
}) {
  return (
    <Tarjeta id={id} titulo={titulo}>
      {datos.some(([, n]) => n > 0) ? <Tramos datos={datos.map(([nombre, n]) => [sinParentesis(nombre), n] as const)} escrito={escrito} /> : <SinNada>{vacio}</SinNada>}
      {children}
    </Tarjeta>
  )
}

/** Una tarjeta con columnas ya armadas (`mes`, `día de la semana`). */
export function EnColumnas({ id, titulo, datos, nota }: { id: string; titulo: string; datos: readonly { texto: string; n: number }[]; nota?: string }) {
  return (
    <Tarjeta id={id} titulo={titulo}>
      {datos.some((d) => d.n > 0) ? <Columnas datos={datos.map((d) => ({ ...d, pie: d.texto }))} /> : <SinNada>Nada en este periodo.</SinNada>}
      {nota ? <p className="emp-mut">{nota}</p> : null}
    </Tarjeta>
  )
}

/** «…, día a día». Agrupa por lo que se eligió arriba. */
export function DiaADia<T extends { dia: string }>({
  ctx,
  id,
  titulo,
  serie,
  valor,
  escrito = cuantos,
  detalle,
  nota,
  children,
}: {
  ctx: ContextoDeReporte
  id: string
  titulo: string
  serie: readonly T[]
  valor: (p: T) => number
  escrito?: (n: number) => string
  detalle?: (p: T) => string
  nota?: string
  children?: React.ReactNode
}) {
  const g = ctx.rango.granularidad
  const datos = columnasDeSerie(serie, g, valor, escrito, detalle)
  return (
    <Tarjeta id={id} titulo={g === 'dia' ? titulo : titulo.replace('día a día', g === 'semana' ? 'semana a semana' : 'mes a mes')}>
      {datos.some((d) => d.n > 0) ? <Columnas datos={datos} /> : <SinNada>Nada en este periodo.</SinNada>}
      {nota ? <p className="emp-mut">{nota}</p> : null}
      {children}
    </Tarjeta>
  )
}

/** Datos sueltos: nombre a la izquierda, valor a la derecha. */
export function Datos({ id, titulo, datos, children }: { id: string; titulo: string; datos: readonly (readonly [string, React.ReactNode] | null)[]; children?: React.ReactNode }) {
  return (
    <Tarjeta id={id} titulo={titulo}>
      <dl className="emp-lineas">
        {datos.map((d) =>
          d ? (
            <Dato key={d[0]} etiqueta={d[0]}>
              {d[1]}
            </Dato>
          ) : null
        )}
      </dl>
      {children}
    </Tarjeta>
  )
}

export const QueMide = ({ datos }: { datos: readonly (readonly [string, string])[] }) => <Datos id="que-mide" titulo="Qué mide cada cifra" datos={datos} />

/** «Abre el detalle» y «Reportes disponibles»: el primero en violeta. */
export function Botones({ id, titulo, enlaces }: { id: string; titulo?: string; enlaces: readonly (readonly [string, string])[] }) {
  if (enlaces.length === 0) return null
  return (
    <Tarjeta id={id} titulo={titulo}>
      <nav className="emp-acciones print:hidden" aria-label={titulo ?? 'Más'}>
        {enlaces.map(([texto, href], i) => (
          <Ir key={texto} href={href} variante={i === 0 ? 'default' : 'secondary'}>
            {texto}
          </Ir>
        ))}
      </nav>
    </Tarjeta>
  )
}

/** Un nombre que abre su ficha, solo para quien puede verla. */
export function Persona({ persona, abre }: { persona: { id: string; nombre: string } | null; abre: boolean }) {
  if (!persona) return null
  return abre ? (
    <Link href={fichaDeCliente(persona.id)} prefetch={false} className="emp-nombre">
      {persona.nombre}
    </Link>
  ) : (
    persona.nombre
  )
}
