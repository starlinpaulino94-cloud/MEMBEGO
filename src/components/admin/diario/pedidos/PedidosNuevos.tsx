import { Tabla } from '@/components/ui/tabla'
import { columnasDePedidos } from '@/components/admin/inicio-nuevo/PedidosPorAtender'
import { Dato, Ir, Tarjeta } from '@/components/admin/inicio-nuevo/piezas'
import type { Paginacion } from '@/lib/paginacion'
import { direccion, GRUPOS_DE_PEDIDOS, type Parametros } from '@/modules/admin/diario/nucleo'
import { ESTADOS } from '@/modules/orders/domain'
import { ETIQUETA_ESTADO, ETIQUETA_ORIGEN } from '@/modules/orders/formato'
import type { PedidosDeLaEmpresa } from '@/modules/orders/lista-empresa'
import { Cabecera, CampoDia, CampoOpciones, CampoTexto, Filtros, Opciones, Paginas, SinNada, verExportar } from '../piezas'

const RUTA = '/admin/pedidos-membego'

export function PedidosNuevos({
  datos,
  filtros,
  grupo,
  paginacion,
  ...mirada
}: {
  /** `null`: no se pudo leer. No es lo mismo que no tener pedidos. */
  datos: PedidosDeLaEmpresa | null
  filtros: { q?: string; estado?: string; origen?: string; desde?: string; hasta?: string }
  grupo: string
  paginacion: Paginacion
  idioma: string
  ahora: Date
  puedeGestionar: boolean
  puedeEscanear: boolean
}) {
  const parametros: Parametros = { ...filtros, grupo }
  const hay = Object.values(filtros).some(Boolean)
  const mayor = Math.max(1, ...(datos?.porOrigen ?? []).map((o) => o.cuantos))
  return (
    <div className="emp-pantalla">
      <Cabecera titulo="Pedidos">
        <Ir href={verExportar(RUTA, parametros)}>Exportar Excel</Ir>
      </Cabecera>
      <Filtros ruta={RUTA} etiqueta="Buscar pedidos" hay={hay} guardar={{ grupo }}>
        <CampoTexto nombre="q" etiqueta="Buscar" valor={filtros.q} pista="Código, cliente o producto" />
        <CampoOpciones nombre="estado" etiqueta="Estado del pedido" valor={filtros.estado} todas="Todos" opciones={ESTADOS.map((e) => [e, ETIQUETA_ESTADO[e]])} />
        <CampoOpciones nombre="origen" etiqueta="Origen" valor={filtros.origen} todas="Todos" opciones={Object.entries(ETIQUETA_ORIGEN)} />
        <CampoDia nombre="desde" etiqueta="Desde" valor={filtros.desde} />
        <CampoDia nombre="hasta" etiqueta="Hasta" valor={filtros.hasta} />
      </Filtros>
      {/* Un grupo y un estado a la vez se contradirían: al tocar un grupo, el estado se suelta. */}
      <Opciones
        etiqueta="Qué pedidos ver"
        opciones={GRUPOS_DE_PEDIDOS.map((g) => ({ texto: g.texto, activa: !filtros.estado && g.clave === grupo, href: direccion(RUTA, { ...filtros, estado: undefined, grupo: g.clave }) }))}
      />
      <Tarjeta>
        {!datos ? (
          <SinNada>No se pudieron cargar los pedidos. Intenta de nuevo en un momento.</SinNada>
        ) : datos.filas.length === 0 ? (
          <SinNada>{hay || grupo ? 'No hay nada con ese filtro.' : 'No hay pedidos aquí.'}</SinNada>
        ) : (
          <Tabla caption="Pedidos" filas={datos.filas} columnas={columnasDePedidos(mirada)} claveDe={(p) => p.id} />
        )}
      </Tarjeta>
      {datos ? <Paginas ruta={RUTA} parametros={parametros} paginacion={paginacion} total={datos.total} que="pedidos" /> : null}
      {datos && datos.porOrigen.length > 0 ? (
        <Tarjeta id="pedidos-origen" titulo="Pedidos por origen">
          <div className="emp-tramos" aria-hidden>
            {datos.porOrigen.map((o) => (
              <div key={o.origen}>
                <span>
                  {ETIQUETA_ORIGEN[o.origen]} <b>{o.cuantos}</b>
                </span>
                <i style={{ '--parte': `${Math.round((o.cuantos / mayor) * 100)}%` } as React.CSSProperties} />
              </div>
            ))}
          </div>
          <details className="emp-datos">
            <summary>Ver los datos</summary>
            <dl>
              {datos.porOrigen.map((o) => (
                <Dato key={o.origen} etiqueta={ETIQUETA_ORIGEN[o.origen]}>
                  {o.cuantos}
                </Dato>
              ))}
            </dl>
          </details>
        </Tarjeta>
      ) : null}
    </div>
  )
}
