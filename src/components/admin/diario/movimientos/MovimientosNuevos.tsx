import { Badge } from '@/components/ui/badge'
import { BotonImprimir } from '@/components/ui/boton-imprimir'
import { Dato, Ir, Tarjeta } from '@/components/admin/inicio-nuevo/piezas'
import type { Paginacion } from '@/lib/paginacion'
import { direccion } from '@/modules/admin/diario/nucleo'
import { GRUPOS_DE_MOVIMIENTOS, importeDe, quienYDonde, selloDeMovimiento } from '@/modules/registros/panel-nuevo'
import { ESTADO_LABEL, METODO_LABEL, TIPO_LABEL, type getRegistro, type RegistrosResultado } from '@/modules/registros/queries'
import { anularTransaccion } from '@/modules/transacciones/actions'
import { FormAccion, type Accion } from '../FormAccion'
import { Motivo } from '../pedidos/FormulariosDelPedido'
import { Peligro } from '../pedidos/PedidoNuevo'
import { Avatar, Cabecera, CampoDia, CampoOpciones, CampoTexto, Cifras, FilaDeLista, Filtros, Opciones, Paginas, SinNada, verExportar } from '../piezas'

export const RUTA_MOVIMIENTOS = '/admin/registros'

interface Comun {
  dinero: (n: number) => string
  cuando: (d: Date) => string
}
const ficha = (id: string, paso?: string) => direccion(RUTA_MOVIMIENTOS, { movimiento: id, ver: paso })

export function MovimientosNuevos({
  datos,
  filtros,
  paginacion,
  dinero,
  cuando,
  children,
}: Comun & {
  /** `null`: no se pudo leer. */
  datos: RegistrosResultado | null
  filtros: { q?: string; tipo?: string; metodo?: string; estado?: string; desde?: string; hasta?: string; grupo: string }
  paginacion: Paginacion
  /** La hoja que sale al imprimir: en pantalla no se ve. */
  children?: React.ReactNode
}) {
  const { grupo, ...campos } = filtros
  const hay = Object.values(campos).some(Boolean)
  const r = datos?.resumen
  return (
    <div className="emp-pantalla">
      <Cabecera titulo="Movimientos" texto="Cada visita, canje y ajuste, con la persona que lo hizo.">
        {datos && datos.items.length > 0 ? <BotonImprimir label="Imprimir reporte" /> : null}
        <Ir href={verExportar(RUTA_MOVIMIENTOS, filtros)}>Exportar Excel</Ir>
      </Cabecera>
      {r ? (
        <Cifras
          etiqueta="Los movimientos en cifras"
          datos={[
            ['Operaciones con monto', r.cantidad.toLocaleString('en-US')],
            ['Ingresos aplicados', dinero(r.total)],
            ['Efectivo', dinero(r.porMetodo.efectivo)],
            ['Transferencia', dinero(r.porMetodo.transferencia)],
            // Con tarjeta solo si la hubo: sin esa cifra, las demás no sumarían los ingresos.
            ...(r.porMetodo.tarjeta > 0 ? ([['Tarjeta', dinero(r.porMetodo.tarjeta)]] as const) : []),
            ['Otro', dinero(r.porMetodo.otro)],
          ]}
        />
      ) : null}
      <Filtros ruta={RUTA_MOVIMIENTOS} etiqueta="Buscar movimientos" hay={hay} guardar={{ grupo }}>
        <CampoTexto nombre="q" etiqueta="Buscar" valor={filtros.q} pista="Nº, código TX o cliente" />
        <CampoOpciones nombre="tipo" etiqueta="Tipo" valor={filtros.tipo} todas="Todos los tipos" opciones={Object.entries(TIPO_LABEL)} />
        <CampoOpciones nombre="metodo" etiqueta="Método de pago" valor={filtros.metodo} todas="Todos los métodos" opciones={Object.entries(METODO_LABEL)} />
        <CampoOpciones nombre="estado" etiqueta="Estado" valor={filtros.estado} todas="Todos" opciones={Object.entries(ESTADO_LABEL)} />
        <CampoDia nombre="desde" etiqueta="Desde" valor={filtros.desde} />
        <CampoDia nombre="hasta" etiqueta="Hasta" valor={filtros.hasta} />
      </Filtros>
      <Tarjeta>
        <Opciones etiqueta="Qué movimientos ver" opciones={GRUPOS_DE_MOVIMIENTOS.map((g) => ({ texto: g.texto, activa: g.clave === grupo, href: direccion(RUTA_MOVIMIENTOS, { ...campos, grupo: g.clave }) }))} />
        {!datos ? (
          <SinNada>No se pudieron cargar los movimientos. Intenta de nuevo en un momento.</SinNada>
        ) : datos.items.length === 0 ? (
          <SinNada>{hay || grupo ? 'No hay nada con ese filtro.' : 'Todavía no hay movimientos. Cada cobro, visita o canje aparece aquí.'}</SinNada>
        ) : (
          <ul>
            {datos.items.map((m) => (
              <FilaDeLista
                key={m.id}
                delante={<Avatar nombre={m.cliente ?? 'Cliente'} />}
                titulo={m.que}
                href={ficha(m.id)}
                detalle={quienYDonde(m)}
                dato={m.monto != null && m.monto > 0 ? dinero(m.monto) : cuando(new Date(m.fecha))}
                sello={selloDeMovimiento(m)}
                acciones={
                  m.estado === 'APPLIED' ? (
                    <Ir href={ficha(m.id, 'anular')} etiqueta={`Anular ${m.ticketNumero}, ${m.que}`}>
                      Anular
                    </Ir>
                  ) : null
                }
              />
            ))}
          </ul>
        )}
      </Tarjeta>
      {datos ? <Paginas ruta={RUTA_MOVIMIENTOS} parametros={filtros} paginacion={paginacion} total={datos.total} que="movimientos" /> : null}
      {children}
    </div>
  )
}

type Registro = NonNullable<Awaited<ReturnType<typeof getRegistro>>>

export function FichaDeMovimiento({ m, dinero, cuando }: Comun & { m: Registro }) {
  const sello = selloDeMovimiento(m)
  const titulo = m.que
  return (
    <div className="emp-pantalla">
      <Cabecera titulo={titulo} volver={RUTA_MOVIMIENTOS}>
        <Badge variant={sello.tono}>{sello.texto}</Badge>
      </Cabecera>
      <div className="emp-cols">
        <Tarjeta id="movimiento-datos" titulo="Datos">
          <p>{quienYDonde(m)}</p>
          <p>
            <b>{cuando(new Date(m.fecha))}</b>
          </p>
        </Tarjeta>
        {m.cambio ? (
          <Tarjeta id="movimiento-cambio" titulo={m.estado === 'REVERTED' ? 'Por qué se revirtió' : 'Por qué se anuló'}>
            <dl className="emp-lineas">
              <Dato etiqueta="Motivo">{m.cambio.motivo ?? 'Sin motivo'}</Dato>
              {m.cambio.quien ? <Dato etiqueta="Lo hizo">{m.cambio.quien}</Dato> : null}
              <Dato etiqueta="Cuándo">{cuando(m.cambio.cuando)}</Dato>
            </dl>
          </Tarjeta>
        ) : m.estado === 'APPLIED' ? (
          <Tarjeta id="movimiento-acciones" titulo="Acciones">
            <div className="emp-acciones">
              <Ir href={ficha(m.id, 'anular')} variante="default">
                Anular
              </Ir>
            </div>
          </Tarjeta>
        ) : null}
      </div>
      <Tarjeta id="movimiento-transaccion" titulo="Transacción">
        <dl className="emp-lineas">
          <Dato etiqueta="Comprobante">{m.ticketNumero}</Dato>
          <Dato etiqueta="Código">{m.codigo}</Dato>
          <Dato etiqueta="Tipo">{m.tipoLabel}</Dato>
          <Dato etiqueta="Monto">{importeDe(m, dinero)}</Dato>
          {m.metodoCobro ? <Dato etiqueta="Método">{METODO_LABEL[m.metodoCobro] ?? m.metodoCobro}</Dato> : null}
          {m.empleado ? <Dato etiqueta="Empleado">{m.empleado}</Dato> : null}
        </dl>
        <div className="emp-acciones">
          <Ir href={ficha(m.id, 'imprimir')}>Ver comprobante</Ir>
          {m.estado === 'APPLIED' ? <Peligro href={ficha(m.id, 'anular')}>Anular transacción</Peligro> : null}
        </div>
      </Tarjeta>
    </div>
  )
}

export function AnularMovimiento({ m, dinero }: { m: Registro; dinero: (n: number) => string }) {
  const id = m.id
  const anular: Accion = async (_, datos) => {
    'use server'
    return anularTransaccion(id, String(datos.get('motivo') ?? ''))
  }
  return (
    <div className="emp-pantalla">
      <Cabecera titulo={m.que} volver={ficha(id)} />
      <FormAccion accion={anular} exito="Transacción anulada." volver={RUTA_MOVIMIENTOS} boton="Sí, anular" cancelar="No, volver" peligro>
        <h2>¿Anular esta transacción?</h2>
        <p>
          {m.ticketNumero}, {importeDe(m, dinero).toLowerCase().startsWith('sin') ? importeDe(m, dinero).toLowerCase() : importeDe(m, dinero)}. Deja de contar en los cierres y los reportes, y queda guardado quién la anuló y por qué.
        </p>
        {/* Anular es contable: no toca lo que el cliente ya recibió. Callarlo haría creer que el uso volvió. */}
        <p className="emp-aviso" data-tono="ojo">
          {m.tipo === 'MEMBERSHIP_REDEMPTION'
            ? 'No le devuelve el uso al cliente. Si la visita es de hoy, usa «Revertir» en Visitas de hoy; si no, «Ajustar usos».'
            : m.tipo === 'SALE'
              ? 'No le devuelve el dinero al cliente ni le quita lo que compró: eso se hace aparte.'
              : 'No le devuelve el canje al cliente.'}
        </p>
        <Motivo />
      </FormAccion>
    </div>
  )
}
