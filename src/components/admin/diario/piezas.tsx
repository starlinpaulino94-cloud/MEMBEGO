import Link from 'next/link'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { SelectNativo } from '@/components/ui/select-nativo'
import { Ir, Tarjeta } from '@/components/admin/inicio-nuevo/piezas'
import { resumirPaginas, urlDePagina, type Paginacion } from '@/lib/paginacion'
import { colorDePersona, direccion, iniciales, type Parametros } from '@/modules/admin/diario/nucleo'
import { FormFiltros } from './FormFiltros'

/** Las piezas que comparten las pantallas del día a día: cabecera, cifras, filtros, botones de grupo, fila de persona y páginas. */

export type Tono = 'warning' | 'info' | 'success' | 'destructive' | 'secondary'

export function Cabecera({ titulo, texto, volver, children }: { titulo: string; texto?: string; volver?: string; children?: React.ReactNode }) {
  return (
    <>
      {volver ? (
        <Link href={volver} className="emp-lnk emp-volver">
          Volver
        </Link>
      ) : null}
      <div className="emp-cab">
        <div>
          <h1>{titulo}</h1>
          {texto ? <p className="emp-mut">{texto}</p> : null}
        </div>
        {children ? <div className="emp-acciones">{children}</div> : null}
      </div>
    </>
  )
}

export function Cifras({ etiqueta, datos }: { etiqueta: string; datos: readonly (readonly [string, React.ReactNode])[] }) {
  return (
    <section className="emp-k" aria-label={etiqueta}>
      <dl className="emp-nums">
        {datos.map(([nombre, valor]) => (
          <div key={nombre}>
            <dt>{nombre}</dt>
            <dd>{valor}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

/** La tarjeta de filtros de la demo. `guardar`: lo que ya estaba elegido fuera del formulario y no se debe perder. */
export function Filtros({ ruta, etiqueta, hay, guardar = {}, children }: { ruta: string; etiqueta: string; hay: boolean; guardar?: Record<string, string | undefined>; children: React.ReactNode }) {
  return (
    <FormFiltros ruta={ruta} etiqueta={etiqueta} hay={hay}>
      {children}
      {Object.entries(guardar).map(([clave, valor]) => (valor ? <input key={clave} type="hidden" name={clave} value={valor} /> : null))}
    </FormFiltros>
  )
}

export function CampoTexto({ nombre, etiqueta, valor, pista }: { nombre: string; etiqueta: string; valor?: string; pista?: string }) {
  return (
    <label className="emp-fl" data-ancho>
      {etiqueta}
      <Input type="search" name={nombre} defaultValue={valor ?? ''} placeholder={pista} autoComplete="off" />
    </label>
  )
}

export function CampoOpciones({ nombre, etiqueta, valor, todas, opciones }: { nombre: string; etiqueta: string; valor?: string; todas?: string; opciones: readonly (readonly [string, string])[] }) {
  return (
    <label className="emp-fl">
      {etiqueta}
      <SelectNativo name={nombre} defaultValue={valor ?? ''} key={valor ?? ''}>
        {todas ? <option value="">{todas}</option> : null}
        {opciones.map(([v, t]) => (
          <option key={v} value={v}>
            {t}
          </option>
        ))}
      </SelectNativo>
    </label>
  )
}

export function CampoDia({ nombre, etiqueta, valor }: { nombre: string; etiqueta: string; valor?: string }) {
  return (
    <label className="emp-fl">
      {etiqueta}
      <Input type="date" name={nombre} defaultValue={valor ?? ''} />
    </label>
  )
}

export interface Opcion {
  texto: string
  href: string
  activa: boolean
}

export function Opciones({ etiqueta, opciones }: { etiqueta: string; opciones: readonly Opcion[] }) {
  return (
    <nav className="emp-chips" aria-label={etiqueta}>
      {opciones.map((o) => (
        <Link key={o.texto} href={o.href} prefetch={false} scroll={false} aria-current={o.activa ? 'page' : undefined}>
          {o.texto}
        </Link>
      ))}
    </nav>
  )
}

export function Avatar({ nombre }: { nombre: string }) {
  return (
    <span className="emp-av" data-color={colorDePersona(nombre)} aria-hidden>
      {iniciales(nombre)}
    </span>
  )
}

/** Una fila: quién o qué, el dato a la derecha, su sello y sus botones. */
export function FilaDeLista({
  delante,
  titulo,
  href,
  detalle,
  dato,
  sello,
  acciones,
}: {
  delante?: React.ReactNode
  titulo: string
  /** La ficha: sin ella, el nombre no es un enlace. */
  href?: string
  detalle?: React.ReactNode
  dato?: React.ReactNode
  sello?: { texto: string; tono: Tono }
  acciones?: React.ReactNode
}) {
  return (
    <li className="emp-li emp-persona">
      {delante}
      <span>
        {href ? (
          <Link href={href} prefetch={false} className="emp-nombre">
            {titulo}
          </Link>
        ) : (
          <b>{titulo}</b>
        )}
        {detalle ? <small>{detalle}</small> : null}
      </span>
      <span className="emp-acciones">
        {dato ? <b>{dato}</b> : null}
        {sello ? <Badge variant={sello.tono}>{sello.texto}</Badge> : null}
        {acciones}
      </span>
    </li>
  )
}

export const TAMANOS = [20, 50, 100] as const
export const POR_PAGINA = TAMANOS[0]

/** «1 a 20 de 482», cuántas por página y los dos botones. */
export function Paginas({ ruta, parametros, paginacion, total, que }: { ruta: string; parametros: Parametros; paginacion: Paginacion; total: number; que: string }) {
  const r = resumirPaginas(paginacion, total)
  if (total === 0) return null
  const ir = (page: number) => `${ruta}${urlDePagina(parametros, { page, pageSize: paginacion.tamano === POR_PAGINA ? undefined : paginacion.tamano })}`
  const resto = Object.entries(parametros).filter(([clave]) => clave !== 'page' && clave !== 'pageSize')
  return (
    <nav className="emp-paginas" aria-label={`Páginas de ${que}`}>
      <span className="emp-mut" aria-live="polite">
        {r.desde} a {r.hasta} de {total.toLocaleString('en-US')}
      </span>
      <span className="emp-acciones">
        {total > POR_PAGINA ? (
          <FormFiltros ruta={ruta} etiqueta={`Cuántos ${que} ver`} className="emp-por-pagina">
            <label>
              Por página
              <SelectNativo name="pageSize" defaultValue={String(paginacion.tamano)}>
                {TAMANOS.map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </SelectNativo>
            </label>
            {resto.map(([clave, valor]) => (valor ? <input key={clave} type="hidden" name={clave} value={Array.isArray(valor) ? valor[0] : valor} /> : null))}
          </FormFiltros>
        ) : null}
        <Paso href={r.hayAnterior ? ir(r.pagina - 1) : null}>Anterior</Paso>
        <Paso href={r.haySiguiente ? ir(r.pagina + 1) : null}>Siguiente</Paso>
      </span>
    </nav>
  )
}
function Paso({ href, children }: { href: string | null; children: React.ReactNode }) {
  return href ? (
    <Ir href={href}>{children}</Ir>
  ) : (
    <Button type="button" variant="secondary" disabled>
      {children}
    </Button>
  )
}

/** «Exportar» de la demo: se elige el tramo y qué entra, y baja el archivo que abre Excel. */
export function Exportar({ volver, destino, filtros, elegir = true }: { volver: string; destino: string; filtros: Record<string, string | undefined>; /** Sin filtros puestos, «Lo que estoy viendo» y «Todo» son lo mismo: no se pregunta. */ elegir?: boolean }) {
  const { desde, hasta, ...resto } = filtros
  return (
    <>
      <Cabecera titulo="Exportar" volver={volver} />
      {/* Sin JavaScript a propósito: es una descarga, y el nombre del archivo lo pone el servidor. */}
      <form action={destino} className="emp-form-suelto">
        <Tarjeta id="exportar" titulo="Archivo de Excel">
          <div className="emp-dos">
            <CampoDia nombre="desde" etiqueta="Desde" valor={desde} />
            <CampoDia nombre="hasta" etiqueta="Hasta" valor={hasta} />
          </div>
          {elegir ? (
            <label className="emp-fl">
              Qué incluye
              <SelectNativo name="incluye" defaultValue="">
                <option value="">Lo que estoy viendo</option>
                <option value="todo">Todo</option>
              </SelectNativo>
            </label>
          ) : null}
          {Object.entries(resto).map(([clave, valor]) => (valor ? <input key={clave} type="hidden" name={clave} value={valor} /> : null))}
        </Tarjeta>
        <Button type="submit" className="emp-cta">
          Descargar Excel
        </Button>
      </form>
    </>
  )
}

export const verExportar = (ruta: string, parametros: Parametros) => direccion(ruta, { ...parametros, page: undefined, pageSize: undefined, ver: 'exportar' })

export function SinNada({ children }: { children: React.ReactNode }) {
  return <p className="emp-mut">{children}</p>
}
