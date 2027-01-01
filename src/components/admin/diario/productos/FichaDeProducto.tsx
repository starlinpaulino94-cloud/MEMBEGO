import { Ir, Tarjeta } from '@/components/admin/inicio-nuevo/piezas'
import { FotoProducto } from '@/components/cliente/inicio-nuevo/FotoProducto'
import { Badge } from '@/components/ui/badge'
import { SelectNativo } from '@/components/ui/select-nativo'
import { Textarea } from '@/components/ui/textarea'
import { ETIQUETA_ESTADO_VARIANTE, ETIQUETA_TIPO } from '@/modules/catalog/formato'
import type { CapacidadesItem } from '@/modules/catalog/domain'
import { atributosEnTexto, nombresJuntos, precioUnico, quienLoVe, type EstadoDeItem, type Pestana } from '@/modules/catalog/producto-nuevo'
import { crearCategoriaDelProducto, guardarMasDatos, guardarProducto, guardarVariante } from '@/modules/comercio/producto-acciones'
import type { PanoramaDelItem } from '@/modules/comercio/panorama-item'
import { contarCambio } from '@/modules/comercio/productos-nuevo'
import { ETIQUETA_ESTADO_OFERTA } from '@/modules/deals/domain'
import { BADGE_ESTADO_OFERTA } from '@/modules/deals/formato'
import { BADGE_ESTADO_STOCK, ETIQUETA_ESTADO_STOCK } from '@/modules/inventory/formato'
import { cuandoCorto } from '@/modules/orders/formato'
import { Tabla } from '@/components/ui/tabla'
import { FormAccion } from '../FormAccion'
import { Cabecera, Cifras, SinNada } from '../piezas'
import { BotonDestacar, CambiarEstado } from './CambiarEstado'
import { Campo, CampoDinero, CLASES, Opciones, simboloDe } from './campos'
import { AccionDeCategoria, QuitarVariante } from './Categorias'
import { ListaDeFotos, SubirFoto, type FotoDelProducto } from './Fotos'
import { PestanasDeFicha } from './PestanasDeFicha'

export interface VarianteDeFicha {
  id: string
  name: string
  sku: string
  barcode: string | null
  price: string
  cost: string | null
  compareAtPrice: string | null
  attributes: Record<string, string>
  isDefault: boolean
  status: 'ACTIVE' | 'OUT_OF_STOCK' | 'DISCONTINUED'
}

export interface DatosDeFicha {
  id: string
  slug: string
  nombre: string
  descripcion: string | null
  tipo: string
  estado: EstadoDeItem
  siguientes: readonly EstadoDeItem[]
  moneda: string
  deSupply: boolean
  capacidades: CapacidadesItem
  variantes: VarianteDeFicha[]
  fotos: FotoDelProducto[]
  /** Todas las de la empresa, en su orden; `puesta` las de este producto. */
  categorias: { id: string; nombre: string; puesta: boolean; cuantos: number }[]
  /** «Cuántos tienes»: se escribe aquí solo cuando hay un único sitio donde contarlo. */
  existencias: { total: number; editable: { habia: number; sucursalId: string } | null; motivo: string | null } | null
  panorama: PanoramaDelItem
  usadas: ReadonlyMap<string, number>
}

export interface PermisosDeFicha {
  editar: boolean
  publicar: boolean
  archivar: boolean
  variante: boolean
  inventario: boolean
  ofertas: boolean
  pedidos: boolean
}

interface Props {
  p: DatosDeFicha
  puede: PermisosDeFicha
  pestana: Pestana
  dinero: (monto: string) => string
  ahora: Date
}

const LISTA = '/admin/catalogo'
const nombreDeVariante = (v: { name: string; isDefault: boolean }) => (v.isDefault ? 'Única' : v.name)

export function FichaDeProducto({ p, puede, pestana, dinero, ahora }: Props) {
  const ruta = `${LISTA}/${p.id}`
  const archivado = p.estado === 'ARCHIVED'
  const editable = !p.deSupply && !archivado && puede.editar
  const S = simboloDe(p.moneda)
  const puestas = p.categorias.filter((c) => c.puesta)
  const precio = precioUnico(p.variantes)
  const tallas = nombresJuntos(p.variantes)
  const portada = p.fotos[0]
  return (
    <div className="emp-pantalla">
      <Cabecera titulo={p.deSupply ? p.nombre : 'Editar producto'} volver={LISTA} />
      {p.deSupply ? <p className="emp-aviso">Este producto viene de Membego Supply y no se edita aquí.</p> : archivado ? <p className="emp-aviso">Está archivado. Restáuralo como borrador para volver a editarlo.</p> : null}
      <div className="emp-cols">
        <FormSiSePuede editable={editable} accion={guardarProducto.bind(null, p.id)} exito="Cambios guardados." boton="Guardar cambios">
          <div className="emp-ops">
            {CLASES.map(([valor, nombre, detalle]) => (
              <span key={valor} className="emp-op" data-elegida={p.tipo === valor || undefined}>
                <b>
                  {nombre}
                  {p.tipo === valor ? <span className="sr-only"> (es lo que elegiste)</span> : null}
                </b>
                <span>{detalle}</span>
              </span>
            ))}
          </div>
          <Campo etiqueta="Nombre" nombre="nombre" defaultValue={p.nombre} required maxLength={160} />
          <div className="emp-dos">
            {precio !== null ? (
              <CampoDinero key={precio} etiqueta={`Precio en ${S}`} nombre="precio" defaultValue={precio} required disabled={!puede.variante} nota={p.variantes.length > 1 ? 'Cambia el de todas sus variantes.' : undefined} />
            ) : (
              <Campo etiqueta={`Precio en ${S}`} nombre="precioVarios" disabled value="Según la variante" readOnly nota="Cambia cada uno en Variantes." />
            )}
            {p.existencias ? (
              p.existencias.editable && puede.inventario ? (
                <span key={p.existencias.editable.habia}>
                  <Campo etiqueta="Cuántos tienes" nombre="cantidad" type="number" inputMode="numeric" min="0" step="1" defaultValue={p.existencias.editable.habia} />
                  <input type="hidden" name="habia" value={p.existencias.editable.habia} />
                  <input type="hidden" name="sucursal" value={p.existencias.editable.sucursalId} />
                </span>
              ) : (
                <Campo etiqueta="Cuántos tienes" nombre="cantidadVista" disabled value={p.existencias.total} readOnly nota={p.existencias.motivo ?? undefined} />
              )
            ) : null}
          </div>
          {p.tipo === 'SERVICE' && p.variantes.every((v) => v.isDefault) ? null : tallas === null ? (
            <Campo etiqueta="Tallas, colores o tamaños" nombre="tallasVistas" disabled value={p.variantes.map((v) => v.name).join('; ')} readOnly nota="Se cambian en Variantes." />
          ) : (
            <Campo key={tallas} etiqueta="Tallas, colores o tamaños" nombre="variantes" defaultValue={tallas} placeholder="Separados por coma" disabled={!puede.variante} />
          )}
          {p.categorias.length > 0 ? (
            <label className="emp-fl" key={puestas[0]?.id ?? ''}>
              Categoría
              <SelectNativo name="categoria" defaultValue={puestas[0]?.id ?? ''}>
                <option value="">Sin categoría</option>
                {p.categorias.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nombre}
                  </option>
                ))}
              </SelectNativo>
              <input type="hidden" name="categoriaDeAntes" value={puestas[0]?.id ?? ''} />
            </label>
          ) : null}
          <label className="emp-fl">
            Descripción
            <Textarea name="descripcion" rows={3} defaultValue={p.descripcion ?? ''} />
          </label>
        </FormSiSePuede>
        <Tarjeta id="foto" titulo="Foto">
          {portada ? <FotoProducto src={portada.url} nombre={p.nombre} sizes="(max-width: 640px) 90vw, 480px" className="emp-foto" /> : <SinNada>Todavía no tiene foto.</SinNada>}
          {editable ? <SubirFoto itemId={p.id} texto="Subir mi foto" /> : null}
        </Tarjeta>
      </div>
      <PestanasDeFicha ruta={ruta} activa={pestana} />
      {pestana === '' ? <MasDatos p={p} puede={puede} editable={editable} ruta={ruta} /> : null}
      {pestana === 'fotos' ? (
        <>
          <Tarjeta id="fotos" titulo="Fotos">
            {p.fotos.length > 0 ? <ListaDeFotos nombre={p.nombre} fotos={p.fotos} editable={editable} /> : <SinNada>Todavía no tiene fotos.</SinNada>}
          </Tarjeta>
          {editable ? (
            <Tarjeta>
              <SubirFoto itemId={p.id} texto="Subir foto" />
            </Tarjeta>
          ) : null}
        </>
      ) : null}
      {pestana === 'variantes' ? <Variantes p={p} editable={editable && puede.variante} ruta={ruta} dinero={dinero} /> : null}
      {pestana === 'inventario' ? <Inventario p={p} puede={puede} ruta={ruta} /> : null}
      {pestana === 'ofertas' ? <Ofertas p={p} puede={puede} /> : null}
      {pestana === 'ventas' ? <Ventas p={p} puede={puede} dinero={dinero} /> : null}
      {pestana === 'historial' ? (
        <Tarjeta id="cambios" titulo="Cambios">
          {p.panorama.historial.length === 0 ? (
            <SinNada>Sin cambios registrados.</SinNada>
          ) : (
            <ol>
              {p.panorama.historial.map((h) => (
                <li key={h.id} className="emp-li">
                  <span>
                    <b>{contarCambio(h, dinero, p.variantes.length > 1 ? p.variantes.find((v) => v.id === h.entidadId)?.name : undefined)}</b>
                    <small>{[h.usuario, cuandoCorto(h.fecha, ahora)].filter(Boolean).join(', ')}</small>
                  </span>
                </li>
              ))}
            </ol>
          )}
        </Tarjeta>
      ) : null}
    </div>
  )
}

/** Quien no puede editar ve los mismos datos, sin botón y sin poder escribir. */
function FormSiSePuede({ editable, children, ...form }: { editable: boolean } & React.ComponentProps<typeof FormAccion>) {
  return editable ? (
    <FormAccion {...form}>{children}</FormAccion>
  ) : (
    <fieldset disabled className={form.className ?? 'emp-k emp-form'}>
      {children}
    </fieldset>
  )
}

function MasDatos({ p, puede, editable, ruta }: { p: DatosDeFicha; puede: PermisosDeFicha; editable: boolean; ruta: string }) {
  const S = simboloDe(p.moneda)
  const unica = p.variantes.length === 1 ? p.variantes[0] : undefined
  const bloqueada = !puede.variante
  const puestas = p.categorias.filter((c) => c.puesta)
  const publicado = p.estado === 'ACTIVE' && p.capacidades.availableMarketplace
  const botones = p.siguientes.filter((e) => (e === 'ARCHIVED' ? puede.archivar : e === 'DRAFT' ? puede.editar : puede.publicar))
  const texto = { ACTIVE: p.estado === 'PAUSED' ? 'Reanudar' : 'Publicar', PAUSED: 'Pausar', ARCHIVED: 'Archivar', DRAFT: 'Restaurar como borrador' } as const
  return (
    <>
      <FormSiSePuede editable={editable} accion={guardarMasDatos.bind(null, p.id)} exito="Cambios guardados." boton="Guardar cambios" className="emp-lista">
        <div className="emp-cols">
          <div className="emp-lista">
            <Tarjeta id="que-es" titulo="Qué es y cómo se comporta">
              <div className="emp-dos">
                <Campo etiqueta="Tipo" nombre="tipoVisto" value={ETIQUETA_TIPO[p.tipo] ?? p.tipo} readOnly disabled nota="Se elige al crearlo." />
                {unica ? (
                  <>
                    <CampoDinero key={`a${unica.compareAtPrice}`} etiqueta={`Precio anterior en ${S}`} nombre="anterior" defaultValue={unica.compareAtPrice ?? ''} placeholder="Para mostrar el descuento" disabled={bloqueada} />
                    <CampoDinero key={`c${unica.cost}`} etiqueta={`Costo en ${S}`} nombre="costo" defaultValue={unica.cost ?? ''} placeholder="Solo lo ves tú" disabled={bloqueada} />
                  </>
                ) : null}
              </div>
              {unica ? null : <SinNada>El precio anterior, el costo y los códigos van en cada variante.</SinNada>}
            </Tarjeta>
            <Tarjeta id="opciones" titulo="Opciones">
              <Opciones valores={{ ...p.capacidades }} />
            </Tarjeta>
          </div>
          {unica ? (
            <Tarjeta id="codigos" titulo="Códigos">
              <div className="emp-dos">
                <Campo key={unica.sku} etiqueta="SKU" nombre="sku" defaultValue={unica.sku} placeholder="Automático si lo dejas vacío" disabled={bloqueada} />
                <Campo key={`b${unica.barcode}`} etiqueta="Código de barras" nombre="barras" defaultValue={unica.barcode ?? ''} disabled={bloqueada} />
              </div>
            </Tarjeta>
          ) : null}
        </div>
      </FormSiSePuede>
      <div className="emp-cols">
        <Tarjeta id="categorias" titulo="Categorías">
          {puestas.length > 0 ? (
            <ul>
              {puestas.map((c) => (
                <li key={c.id} className="emp-li">
                  <span>{c.nombre}</span>
                  {editable ? <AccionDeCategoria itemId={p.id} categoria={c} hacer="quitar" /> : null}
                </li>
              ))}
            </ul>
          ) : (
            <SinNada>Este producto no tiene categoría.</SinNada>
          )}
          {editable ? (
            <div className="emp-acciones">
              <Ir href={`${ruta}?ver=categoria`}>Nueva categoría</Ir>
            </div>
          ) : null}
        </Tarjeta>
        {p.deSupply || botones.length === 0 ? null : (
          <Tarjeta id="estado" titulo="Estado">
            <div className="emp-acciones">
              {botones.map((e) => (
                <CambiarEstado key={e} id={p.id} nombre={p.nombre} estado={e} texto={texto[e]} principal={e === 'ACTIVE'} archivar={e === 'ARCHIVED'} />
              ))}
            </div>
          </Tarjeta>
        )}
        <Tarjeta id="quien" titulo="Quién lo ve">
          <SinNada>{quienLoVe(p.estado, p.capacidades.availableMarketplace, p.capacidades.availablePOS)}</SinNada>
          {publicado ? (
            <div className="emp-acciones">
              <Ir href={`/empresas/${p.panorama.empresaSlug}/catalogo/${p.slug}`}>Ver como cliente</Ir>
              {puede.publicar && !p.deSupply ? <BotonDestacar id={p.id} /> : null}
            </div>
          ) : null}
        </Tarjeta>
      </div>
    </>
  )
}

function Variantes({ p, editable, ruta, dinero }: { p: DatosDeFicha; editable: boolean; ruta: string; dinero: (m: string) => string }) {
  const stock = new Map(p.panorama.stock.map((s) => [s.varianteId, s.totalDisponible]))
  return (
    <>
      <Tarjeta id="variantes" titulo="Variantes y precios">
        <Tabla
          caption="Variantes y precios"
          filas={p.variantes}
          claveDe={(v) => v.id}
          columnas={[
            { clave: 'variante', encabezado: 'Variante', celda: nombreDeVariante },
            { clave: 'sku', encabezado: 'SKU', celda: (v) => v.sku },
            { clave: 'precio', encabezado: 'Precio', alineacion: 'derecha', celda: (v) => <b>{dinero(v.price)}</b> },
            { clave: 'anterior', encabezado: 'Precio anterior', alineacion: 'derecha', celda: (v) => (v.compareAtPrice ? <b>{dinero(v.compareAtPrice)}</b> : null) },
            { clave: 'existencias', encabezado: 'Existencias', alineacion: 'derecha', celda: (v) => <b>{p.panorama.controlaInventario ? (stock.get(v.id) ?? 0) : 'No aplica'}</b> },
            { clave: 'estado', encabezado: 'Estado', celda: (v) => <Badge variant={v.status === 'ACTIVE' ? 'success' : v.status === 'OUT_OF_STOCK' ? 'warning' : 'destructive'}>{ETIQUETA_ESTADO_VARIANTE[v.status]}</Badge> },
            {
              clave: 'editar',
              encabezado: 'Editar',
              soloLector: true,
              alineacion: 'derecha',
              celda: (v) =>
                editable ? (
                  <Ir href={`${ruta}?ver=variante&variante=${v.id}`} etiqueta={`Editar la variante ${nombreDeVariante(v)}`}>
                    Editar
                  </Ir>
                ) : null,
            },
          ]}
        />
      </Tarjeta>
      {editable ? (
        <Tarjeta>
          <div className="emp-acciones">
            <Ir href={`${ruta}?ver=variante`} variante="default">
              Agregar variante
            </Ir>
          </div>
        </Tarjeta>
      ) : null}
    </>
  )
}

function Inventario({ p, puede, ruta }: { p: DatosDeFicha; puede: PermisosDeFicha; ruta: string }) {
  if (!p.panorama.controlaInventario) {
    return (
      <Tarjeta id="existencias" titulo="Existencias por sucursal">
        <SinNada>Este producto se vende sin contar existencias. Para contarlas, enciende «Controla inventario» en Más datos.</SinNada>
        <div className="emp-acciones">
          <Ir href={ruta}>Ir a Más datos</Ir>
        </div>
      </Tarjeta>
    )
  }
  const varias = p.panorama.stock.length > 1
  const filas = p.panorama.stock.flatMap((v) => v.sucursales.map((s) => ({ ...s, clave: `${v.varianteId}-${s.sucursalId}`, variante: v.esDefault ? 'Única' : v.nombre })))
  const primera = p.panorama.stock[0]?.varianteId
  return (
    <>
      <Tarjeta id="existencias" titulo="Existencias por sucursal">
        {filas.length === 0 ? (
          <SinNada>Las existencias se cuentan por sucursal, y todavía no tienes ninguna activa.</SinNada>
        ) : (
          <Tabla
            caption="Existencias por sucursal"
            filas={filas}
            claveDe={(f) => f.clave}
            columnas={[
              { clave: 'sucursal', encabezado: 'Sucursal', celda: (f) => `${f.nombre}${f.activa ? '' : ' (inactiva)'}` },
              ...(varias ? [{ clave: 'variante', encabezado: 'Variante' }] : []),
              { clave: 'hay', encabezado: 'En existencia', alineacion: 'derecha' as const, celda: (f) => <b>{f.onHand}</b> },
              { clave: 'apartado', encabezado: 'Apartado en pedidos', alineacion: 'derecha' as const, celda: (f) => <b>{f.reserved}</b> },
              { clave: 'disponible', encabezado: 'Disponible', alineacion: 'derecha' as const, celda: (f) => <b>{f.disponible}</b> },
              { clave: 'estado', encabezado: 'Estado', celda: (f) => <Badge variant={BADGE_ESTADO_STOCK[f.estado]}>{ETIQUETA_ESTADO_STOCK[f.estado]}</Badge> },
            ]}
          />
        )}
      </Tarjeta>
      {puede.inventario ? (
        <Tarjeta>
          <div className="emp-acciones">
            <Ir variante="default" href={varias ? `/admin/inventario?q=${encodeURIComponent(p.nombre)}` : `/admin/inventario/${primera}`}>
              Administrar inventario
            </Ir>
            <Ir href={`/admin/inventario/movimientos?q=${encodeURIComponent(varias ? p.nombre : (p.variantes[0]?.sku ?? p.nombre))}`}>Movimientos</Ir>
            <Ir href="/admin/sucursales">Crear una sucursal</Ir>
          </div>
        </Tarjeta>
      ) : null}
    </>
  )
}

function Ofertas({ p, puede }: { p: DatosDeFicha; puede: PermisosDeFicha }) {
  const primera = p.variantes[0]?.id
  return (
    <>
      <Tarjeta id="ofertas" titulo="Ofertas sobre este producto">
        {p.panorama.ofertas.length === 0 ? (
          <SinNada>Todavía no tiene ofertas.{p.estado === 'ACTIVE' ? '' : ' Publícalo primero: solo se ofertan los productos publicados.'}</SinNada>
        ) : (
          <Tabla
            caption="Ofertas sobre este producto"
            filas={p.panorama.ofertas}
            claveDe={(o) => o.id}
            columnas={[
              { clave: 'oferta', encabezado: 'Oferta', celda: (o) => o.title },
              { clave: 'estado', encabezado: 'Estado', celda: (o) => <Badge variant={BADGE_ESTADO_OFERTA[o.status]}>{ETIQUETA_ESTADO_OFERTA[o.status]}</Badge> },
              { clave: 'obtenidas', encabezado: 'Obtenidas', alineacion: 'derecha', celda: (o) => <b>{o.claimsActive}</b> },
              { clave: 'usadas', encabezado: 'Usadas', alineacion: 'derecha', celda: (o) => <b>{p.usadas.get(o.id) ?? 0}</b> },
              { clave: 'ver', encabezado: 'Ver', soloLector: true, alineacion: 'derecha', celda: (o) => <Ir href={`/admin/deals/${o.id}`} etiqueta={`Ver la oferta ${o.title}`}>Ver</Ir> },
            ]}
          />
        )}
      </Tarjeta>
      {puede.ofertas && primera && p.estado === 'ACTIVE' ? (
        <Tarjeta>
          <div className="emp-acciones">
            <Ir variante="default" href={`/admin/deals/nueva?variante=${encodeURIComponent(primera)}`}>
              Crear promoción
            </Ir>
          </div>
        </Tarjeta>
      ) : null}
    </>
  )
}

function Ventas({ p, puede, dinero }: { p: DatosDeFicha; puede: PermisosDeFicha; dinero: (m: string) => string }) {
  const v = p.panorama.ventas
  const publicado = p.estado === 'ACTIVE'
  const canales = [
    ['Marketplace', 'Visible para todos', publicado && p.capacidades.availableMarketplace],
    ['Perfil público', 'Visible en tu tienda', publicado && p.capacidades.availableMarketplace],
    ['Caja (POS)', 'Se puede cobrar en el mostrador', publicado && p.capacidades.availablePOS],
  ] as const
  return (
    <>
      {v.pedidosEsperando > 0 ? <p className="emp-aviso" data-tono="ojo">{v.pedidosEsperando === 1 ? 'Un pedido con este producto espera tu respuesta.' : `${v.pedidosEsperando} pedidos con este producto esperan tu respuesta.`}</p> : null}
      <Cifras
        etiqueta="Ventas de este producto"
        datos={[
          ['Pedidos (90 días)', v.pedidos90d],
          ['Unidades vendidas', v.unidadesVendidas90d],
          ['Ventas completadas', dinero(v.ventas90d)],
          ['Descuento concedido', dinero(v.descuentos90d)],
        ]}
      />
      <div className="emp-cols">
        {puede.pedidos ? (
          <Tarjeta>
            <div className="emp-acciones">
              <Ir variante="default" href={`/admin/pedidos-membego?q=${encodeURIComponent(p.nombre)}`}>
                Ver pedidos
              </Ir>
            </div>
          </Tarjeta>
        ) : null}
        <Tarjeta id="canales" titulo="Canales">
          <ul>
            {canales.map(([nombre, detalle, activo]) => (
              <li key={nombre} className="emp-li">
                <span>
                  <b>{nombre}</b>
                  <small>{activo ? detalle : 'No se ve ahí'}</small>
                </span>
                <Badge variant={activo ? 'success' : 'secondary'}>{activo ? 'Activa' : 'Apagada'}</Badge>
              </li>
            ))}
          </ul>
        </Tarjeta>
      </div>
    </>
  )
}

/** «Variante»: la pantalla aparte para crear una o cambiar la que hay. */
export function PantallaDeVariante({ p, variante }: { p: DatosDeFicha; variante: VarianteDeFicha | null }) {
  const S = simboloDe(p.moneda)
  const volver = `${LISTA}/${p.id}?ver=variantes`
  return (
    <div className="emp-pantalla">
      <Cabecera titulo="Variante" volver={volver} />
      <FormAccion accion={guardarVariante.bind(null, p.id, variante?.id ?? null)} exito="Variante guardada." boton="Guardar variante" volver={volver} className="emp-form-suelto">
        <Tarjeta>
          <div className="emp-dos">
            {/* La única variante de un producto sin tallas no tiene nombre que enseñar. */}
            {variante?.isDefault ? null : <Campo etiqueta="Nombre de la variante" nombre="nombre" defaultValue={variante?.name} placeholder="Ej: M / Rojo" required maxLength={120} />}
            <Campo etiqueta="SKU" nombre="sku" defaultValue={variante?.sku} placeholder="Automático si lo dejas vacío" />
            <CampoDinero etiqueta={`Precio en ${S}`} nombre="precio" defaultValue={variante?.price} required />
            <CampoDinero etiqueta={`Precio anterior en ${S}`} nombre="anterior" defaultValue={variante?.compareAtPrice ?? ''} />
            <CampoDinero etiqueta={`Costo en ${S}`} nombre="costo" defaultValue={variante?.cost ?? ''} />
            <Campo etiqueta="Código de barras" nombre="barras" defaultValue={variante?.barcode ?? ''} />
          </div>
          <label className="emp-fl">
            Estado
            <SelectNativo name="estado" defaultValue={variante?.status ?? 'ACTIVE'}>
              {Object.entries(ETIQUETA_ESTADO_VARIANTE).map(([valor, nombre]) => (
                <option key={valor} value={valor}>
                  {nombre}
                </option>
              ))}
            </SelectNativo>
          </label>
          <label className="emp-fl">
            Atributos
            <Textarea name="atributos" rows={3} placeholder="talla: M, color: Rojo" defaultValue={atributosEnTexto(variante?.attributes ?? {})} />
          </label>
        </Tarjeta>
      </FormAccion>
      {variante && p.variantes.length > 1 ? <QuitarVariante id={variante.id} nombre={variante.name} volver={volver} /> : null}
    </div>
  )
}

/** «Nueva categoría», y debajo las que la empresa ya tiene: ponérselas a este producto o borrarlas del todo. */
export function PantallaDeCategoria({ p }: { p: DatosDeFicha }) {
  const volver = `${LISTA}/${p.id}`
  const otras = p.categorias.filter((c) => !c.puesta)
  return (
    <div className="emp-pantalla">
      <Cabecera titulo="Nueva categoría" volver={volver} />
      <FormAccion accion={crearCategoriaDelProducto.bind(null, p.id)} exito="Categoría creada." boton="Crear" volver={volver} className="emp-form-suelto">
        <Tarjeta>
          <Campo etiqueta="Nombre de la nueva categoría" nombre="nombre" required maxLength={80} />
        </Tarjeta>
      </FormAccion>
      {otras.length > 0 ? (
        <div className="emp-form-suelto">
          <Tarjeta id="otras" titulo="Las que ya tienes">
            <ul>
              {otras.map((c) => (
                <li key={c.id} className="emp-li">
                  <span>
                    <b>{c.nombre}</b>
                    <small>{c.cuantos === 1 ? 'En 1 producto' : `En ${c.cuantos} productos`}</small>
                  </span>
                  <span className="emp-acciones">
                    <AccionDeCategoria itemId={p.id} categoria={c} hacer="poner" />
                    <AccionDeCategoria itemId={p.id} categoria={c} hacer="borrar" />
                  </span>
                </li>
              ))}
            </ul>
          </Tarjeta>
        </div>
      ) : null}
    </div>
  )
}
