import { FotoProducto } from '@/components/cliente/inicio-nuevo/FotoProducto'
import { Ir, Tarjeta } from '@/components/admin/inicio-nuevo/piezas'
import { Badge } from '@/components/ui/badge'
import { Tabla, type Columna } from '@/components/ui/tabla'
import { formatMoneyExacto } from '@/lib/format'
import type { Paginacion } from '@/lib/paginacion'
import type { Parametros } from '@/modules/admin/diario/nucleo'
import { ETIQUETA_ESTADO, ETIQUETA_TIPO } from '@/modules/catalog/formato'
import type { FilaDeProducto, FiltrosDeProductos, ProductosDeLaEmpresa } from '@/modules/comercio/productos-nuevo'
import { BADGE_ESTADO_STOCK, ETIQUETA_ESTADO_STOCK } from '@/modules/inventory/formato'
import { Cabecera, CampoOpciones, CampoTexto, Filtros, Paginas, SinNada, type Tono } from '../piezas'
import { CambiarEstado, EnLaTienda } from './CambiarEstado'

const RUTA = '/admin/catalogo'
const TONO_DE_ESTADO: Record<FilaDeProducto['estado'], Tono> = { DRAFT: 'warning', ACTIVE: 'success', PAUSED: 'secondary', ARCHIVED: 'secondary' }

export function ProductosNuevos({
  datos,
  filtros,
  paginacion,
  idioma,
  puede,
}: {
  /** `null`: no se pudo leer. */
  datos: ProductosDeLaEmpresa | null
  filtros: FiltrosDeProductos
  paginacion: Paginacion
  idioma: string
  puede: { crear: boolean; publicar: boolean; editar: boolean }
}) {
  const hay = Object.values(filtros).some(Boolean)
  const dinero = (monto: string, moneda: string) => formatMoneyExacto(monto, { moneda, idioma })

  const publicados: Columna<FilaDeProducto>[] = [
    {
      clave: 'producto',
      encabezado: 'Producto',
      celda: (p) => (
        <span className="emp-con-foto">
          <FotoProducto src={p.foto} nombre={p.nombre} sizes="49px" className="emp-mini" />
          <b>{p.nombre}</b>
        </span>
      ),
    },
    {
      clave: 'precio',
      encabezado: 'Precio',
      alineacion: 'derecha',
      celda: (p) =>
        p.precio === null ? null : (
          <>
            <b>
              {p.desde ? 'Desde ' : ''}
              {dinero(p.precio, p.moneda)}
            </b>
            {p.precioAnterior ? (
              <small>
                <span className="sr-only">Antes </span>
                <s>{dinero(p.precioAnterior, p.moneda)}</s>
              </small>
            ) : null}
          </>
        ),
    },
    {
      clave: 'quedan',
      encabezado: 'Quedan',
      alineacion: 'derecha',
      celda: (p) => {
        if (!p.stock) return p.tipo === 'SERVICE' ? 'Servicio' : 'No aplica'
        const poco = p.stock.estado !== 'OK'
        return (
          <span className={poco ? 'emp-peligro' : undefined}>
            {p.stock.disponible}
            {poco ? <span className="sr-only">, {ETIQUETA_ESTADO_STOCK[p.stock.estado].toLowerCase()}</span> : null}
          </span>
        )
      },
    },
    {
      clave: 'tienda',
      encabezado: 'En la tienda',
      celda: (p) => (p.enMarketplace ? <EnLaTienda id={p.id} nombre={p.nombre} puede={puede.publicar && !p.deSupply} /> : 'No, oculto'),
    },
    { clave: 'editar', encabezado: 'Editar', soloLector: true, alineacion: 'derecha', celda: (p) => <Editar p={p} /> },
  ]

  const otros: Columna<FilaDeProducto>[] = [
    { clave: 'producto', encabezado: 'Producto', celda: (p) => <Editar p={p} nombre /> },
    { clave: 'tipo', encabezado: 'Tipo', celda: (p) => ETIQUETA_TIPO[p.tipo] },
    {
      clave: 'existencias',
      encabezado: 'Existencias',
      celda: (p) => (p.stock ? <Badge variant={BADGE_ESTADO_STOCK[p.stock.estado]}>{ETIQUETA_ESTADO_STOCK[p.stock.estado]}</Badge> : 'No aplica'),
    },
    { clave: 'estado', encabezado: 'Estado', celda: (p) => <Badge variant={TONO_DE_ESTADO[p.estado]}>{ETIQUETA_ESTADO[p.estado]}</Badge> },
    {
      clave: 'accion',
      encabezado: 'Acción',
      soloLector: true,
      alineacion: 'derecha',
      celda: (p) => {
        if (p.deSupply) return null
        if (p.estado === 'ARCHIVED') return puede.editar ? <CambiarEstado id={p.id} nombre={p.nombre} estado="DRAFT" texto="Restaurar como borrador" /> : null
        return puede.publicar ? <CambiarEstado id={p.id} nombre={p.nombre} estado="ACTIVE" texto={p.estado === 'PAUSED' ? 'Reanudar' : 'Publicar'} /> : null
      },
    },
  ]

  return (
    <div className="emp-pantalla">
      <Cabecera titulo="Productos">
        {puede.crear ? (
          <Ir href={`${RUTA}/nuevo`} variante="default">
            Agregar
          </Ir>
        ) : null}
      </Cabecera>
      <Filtros ruta={RUTA} etiqueta="Buscar productos" hay={hay}>
        <CampoTexto nombre="q" etiqueta="Buscar por nombre" valor={filtros.q} pista="Nombre, SKU o código" />
        <CampoOpciones nombre="tipo" etiqueta="Tipo" valor={filtros.tipo} todas="Todos los tipos" opciones={Object.entries(ETIQUETA_TIPO)} />
        <CampoOpciones nombre="estado" etiqueta="Estado" valor={filtros.estado} todas="Todos" opciones={Object.entries(ETIQUETA_ESTADO)} />
        <CampoOpciones nombre="existencias" etiqueta="Existencias" valor={filtros.existencias} todas="Todas" opciones={Object.entries(ETIQUETA_ESTADO_STOCK).toReversed()} />
      </Filtros>
      {!datos ? (
        <Tarjeta>
          <SinNada>No se pudieron cargar los productos. Intenta de nuevo en un momento.</SinNada>
        </Tarjeta>
      ) : (
        <>
          {!filtros.estado || filtros.estado === 'ACTIVE' ? (
            <Tarjeta>
              {datos.publicados.length > 0 ? (
                <Tabla caption="Productos a la venta" filas={datos.publicados} columnas={publicados} claveDe={(p) => p.id} />
              ) : (
                <SinNada>{hay ? 'No hay nada con ese filtro.' : 'Todavía no tienes nada a la venta. Agrega tu primer producto o servicio.'}</SinNada>
              )}
            </Tarjeta>
          ) : null}
          <Paginas ruta={RUTA} parametros={filtros as Parametros} paginacion={paginacion} total={datos.totalPublicados} que="productos" />
          {datos.otros.length > 0 ? (
            <Tarjeta id="pausados" titulo="Pausados y borradores">
              <Tabla caption="Pausados, borradores y archivados" filas={datos.otros} columnas={otros} claveDe={(p) => p.id} />
              {datos.totalOtros > datos.otros.length ? (
                <SinNada>
                  Estás viendo {datos.otros.length} de {datos.totalOtros}. Busca por nombre o elige un estado arriba.
                </SinNada>
              ) : null}
            </Tarjeta>
          ) : filtros.estado && filtros.estado !== 'ACTIVE' ? (
            <Tarjeta>
              <SinNada>No hay nada con ese filtro.</SinNada>
            </Tarjeta>
          ) : null}
        </>
      )}
    </div>
  )
}

function Editar({ p, nombre }: { p: FilaDeProducto; nombre?: boolean }) {
  return (
    <Ir href={`${RUTA}/${p.id}`} variante="link" etiqueta={`${p.deSupply ? 'Ver' : 'Editar'} ${p.nombre}`}>
      {nombre ? p.nombre : p.deSupply ? 'Ver' : 'Editar'}
    </Ir>
  )
}
