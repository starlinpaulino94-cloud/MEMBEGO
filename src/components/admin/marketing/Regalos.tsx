import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { SelectNativo } from '@/components/ui/select-nativo'
import { Switch } from '@/components/ui/switch'
import { Tabla } from '@/components/ui/tabla'
import { Dato, Ir, Tarjeta } from '@/components/admin/inicio-nuevo/piezas'
import type { Paginacion } from '@/lib/paginacion'
import { direccion } from '@/modules/admin/diario/nucleo'
import { ESTADOS_DE_REGALO, queSeRegalo, SELLO_DE_GIFT_CARD, selloDeRegalo, TIPOS_DE_REGALO } from '@/modules/admin/marketing/nucleo'
import { cancelarRegaloAdmin, guardarRegalosConfig } from '@/modules/regalos/actions'
import type { RegalosConfig } from '@/modules/regalos/config'
import { cancelarGiftCardAdmin, confirmarPagoGiftCard, redimirGiftCard } from '@/modules/regalos/giftcard-actions'
import type { GiftCardAdminItem } from '@/modules/regalos/giftcards'
import type { RegaloAdminItem, RegalosAdminKpis } from '@/modules/regalos/queries'
import type { Formato } from '../clientela/piezas'
import { FormAccion, type Accion } from '../diario/FormAccion'
import { Peligro } from '../diario/pedidos/PedidoNuevo'
import { Avatar, Cabecera, CampoDia, CampoOpciones, CampoTexto, Cifras, FilaDeLista, Filtros, Opciones, Paginas, SinNada } from '../diario/piezas'
import { Campo } from '../diario/productos/campos'
import { Confirmar } from './piezas'
import { regalo, RUTA_REGALOS, tarjetaDeRegalo } from './rutas'

const n = (x: number) => x.toLocaleString('en-US')
const deA = (r: RegaloAdminItem) => `${r.remitente} a ${r.destinatario}`
const Cobrar = ({ r }: { r: RegaloAdminItem }) => (r.estado === 'PENDIENTE' && r.espera === 'PAGO' ? <Ir href="/admin/pagos" etiqueta={`Cobrar el regalo de ${deA(r)}`}>{r.pago?.referencia ? `Cobrar ${r.pago.referencia}` : 'Cobrar'}</Ir> : null)

export interface FiltrosDeRegalos {
  q?: string
  tipo?: string
  estado?: string
  desde?: string
  hasta?: string
}

export function RegalosNuevos({
  datos,
  giftCards,
  filtros,
  paginacion,
  f,
  cuando,
}: {
  datos: { items: RegaloAdminItem[]; kpis: RegalosAdminKpis; totalFiltrado: number }
  giftCards: GiftCardAdminItem[] | null
  filtros: FiltrosDeRegalos
  paginacion: Paginacion
  f: Formato
  cuando: (d: Date) => string
}) {
  const { items, kpis, totalFiltrado } = datos
  return (
    <div className="emp-pantalla">
      <Cabecera titulo="Regalos entre clientes">
        <Ir href={direccion(RUTA_REGALOS, { ver: 'configuracion' })}>Configuración</Ir>
      </Cabecera>
      <Cifras
        etiqueta="Regalos en cifras"
        datos={[
          ['Regalos', n(kpis.total)],
          ['Pendientes', n(kpis.pendientes)],
          ['Aceptados', n(kpis.aceptados)],
          ['Tasa', kpis.tasaAceptacion == null ? '—' : `${kpis.tasaAceptacion} %`],
        ]}
      />
      <Filtros ruta={RUTA_REGALOS} etiqueta="Buscar regalos" hay={Object.values(filtros).some(Boolean)}>
        <CampoTexto nombre="q" etiqueta="Buscar" valor={filtros.q} pista="Cliente" />
        <CampoOpciones nombre="tipo" etiqueta="Tipo de regalo" valor={filtros.tipo} todas="Todos los tipos" opciones={TIPOS_DE_REGALO} />
        <CampoOpciones nombre="estado" etiqueta="Estado" valor={filtros.estado} todas="Todos" opciones={ESTADOS_DE_REGALO} />
        <CampoDia nombre="desde" etiqueta="Desde" valor={filtros.desde} />
        <CampoDia nombre="hasta" etiqueta="Hasta" valor={filtros.hasta} />
      </Filtros>
      <Tarjeta>
        <Opciones
          etiqueta="Regalos por estado"
          opciones={[
            ['', 'Todo'],
            ['ACEPTADO', 'Aceptado'],
            ['PENDIENTE', 'Pendiente'],
          ].map(([estado, texto]) => ({ texto: texto!, href: direccion(RUTA_REGALOS, { ...filtros, estado }), activa: (filtros.estado ?? '') === estado }))}
        />
        {items.length === 0 ? (
          <SinNada>{Object.values(filtros).some(Boolean) ? 'No hay nada con ese filtro.' : 'Todavía no hay regalos entre tus clientes.'}</SinNada>
        ) : (
          <ul>
            {items.map((r) => (
              <FilaDeLista
                key={r.id}
                delante={<Avatar nombre={r.remitente} />}
                titulo={deA(r)}
                href={regalo(r.id)}
                detalle={queSeRegalo(r)}
                dato={cuando(r.createdAt)}
                sello={selloDeRegalo(r.estado, r.espera)}
                acciones={
                  r.estado === 'PENDIENTE' ? (
                    <>
                      <Cobrar r={r} />
                      <Ir href={regalo(r.id, 'cancelar')} etiqueta={`Cancelar el regalo de ${deA(r)}`}>
                        Cancelar
                      </Ir>
                    </>
                  ) : null
                }
              />
            ))}
          </ul>
        )}
      </Tarjeta>
      <Paginas ruta={RUTA_REGALOS} parametros={{ ...filtros }} paginacion={paginacion} total={totalFiltrado} que="regalos" />
      <Tarjeta id="regalos-gift-cards" titulo="Gift cards">
        {!giftCards ? (
          <SinNada>No se pudieron cargar las gift cards. Intenta de nuevo en un momento.</SinNada>
        ) : giftCards.length === 0 ? (
          <SinNada>Todavía nadie ha comprado una.</SinNada>
        ) : (
          <Tabla
            caption="Gift cards"
            claveDe={(g) => g.id}
            filas={giftCards}
            columnas={[
              { clave: 'codigo', encabezado: 'Código', valor: (g) => g.codigo },
              { clave: 'para', encabezado: 'Para', celda: (g) => (g.sinCuenta ? `${g.destinatario}, aún sin cuenta` : g.destinatario) },
              { clave: 'creada', encabezado: 'Creada', celda: (g) => cuando(g.createdAt) },
              // La que no se ha pagado todavía no tiene saldo: se enseña lo que hay que cobrar.
              { clave: 'saldo', encabezado: 'Saldo', alineacion: 'derecha', celda: (g) => <b>{f.dinero(g.estado === 'PENDIENTE_PAGO' ? g.monto : g.saldo)}</b> },
              {
                clave: 'estado',
                encabezado: 'Estado',
                celda: (g) => {
                  const s = SELLO_DE_GIFT_CARD[g.estado] ?? { texto: g.estado, tono: 'secondary' as const }
                  return <Badge variant={s.tono}>{s.texto}</Badge>
                },
              },
              {
                clave: 'acciones',
                encabezado: 'Acciones',
                soloLector: true,
                celda: (g) =>
                  g.estado === 'ACTIVA' ? (
                    <Ir href={tarjetaDeRegalo(g.id, 'redimir')} etiqueta={`Redimir ${g.codigo}`}>
                      Redimir
                    </Ir>
                  ) : g.estado === 'PENDIENTE_PAGO' ? (
                    <span className="emp-acciones">
                      <Ir href={tarjetaDeRegalo(g.id, 'pago')} etiqueta={`Confirmar pago de ${g.codigo}`}>
                        Confirmar pago
                      </Ir>
                      <Peligro href={tarjetaDeRegalo(g.id, 'cancelar')}>
                        Cancelar gift card<span className="sr-only"> {g.codigo}</span>
                      </Peligro>
                    </span>
                  ) : null,
              },
            ]}
          />
        )}
      </Tarjeta>
    </div>
  )
}

export function FichaDeRegalo({ r, cuando }: { r: RegaloAdminItem; cuando: (d: Date) => string }) {
  const s = selloDeRegalo(r.estado, r.espera)
  return (
    <div className="emp-pantalla">
      <Cabecera titulo={deA(r)} volver={RUTA_REGALOS}>
        <Badge variant={s.tono}>{s.texto}</Badge>
      </Cabecera>
      <Tarjeta id="regalo-datos" titulo="Datos">
        <p>{queSeRegalo(r)}</p>
        {r.mensaje ? <p className="emp-aviso">{r.mensaje}</p> : null}
        <div className="emp-acciones">
          <Cobrar r={r} />
        </div>
      </Tarjeta>
      <Tarjeta id="regalo-regalo" titulo="El regalo">
        <dl className="emp-lineas">
          <Dato etiqueta="De">{r.remitente}</Dato>
          <Dato etiqueta="Para">{r.sinCuenta ? `${r.destinatario}, aún sin cuenta` : r.destinatario}</Dato>
          <Dato etiqueta="Enviado">{cuando(r.createdAt)}</Dato>
          {r.estado === 'PENDIENTE' ? <Dato etiqueta="Expira">{cuando(r.expiraAt)}</Dato> : r.resueltoAt ? <Dato etiqueta="Resuelto">{cuando(r.resueltoAt)}</Dato> : null}
        </dl>
        {r.estado === 'PENDIENTE' ? (
          <div className="emp-acciones">
            <Peligro href={regalo(r.id, 'cancelar')}>Cancelar regalo</Peligro>
          </div>
        ) : null}
      </Tarjeta>
    </div>
  )
}

const Motivo = () => (
  <label className="emp-fl">
    Motivo
    <Input name="motivo" required minLength={3} maxLength={300} autoComplete="off" />
  </label>
)

export function CancelarRegalo({ r }: { r: RegaloAdminItem }) {
  const id = r.id
  const hacer: Accion = async (_, datos) => {
    'use server'
    return cancelarRegaloAdmin(id, String(datos.get('motivo') ?? ''))
  }
  return (
    <Confirmar titulo={deA(r)} volver={regalo(id)} pregunta="¿Cancelar regalo?" dice={`${r.tipo === 'TRANSFERENCIA_USOS' ? 'Los usos vuelven a quien los envió. ' : ''}Les avisamos a los dos, y el motivo le llega a quien lo envió.`} boton="Sí, cancelar regalo" exito="Regalo cancelado." peligro accion={hacer}>
      <Motivo />
    </Confirmar>
  )
}

export type PasoDeGiftCard = 'redimir' | 'pago' | 'cancelar'
export const pasoDeGiftCard = (ver: unknown, estado: string): PasoDeGiftCard | null => ((ver === 'redimir' && estado === 'ACTIVA') || ((ver === 'pago' || ver === 'cancelar') && estado === 'PENDIENTE_PAGO') ? (ver as PasoDeGiftCard) : null)

export function PantallaDeGiftCard({ g, paso, f }: { g: GiftCardAdminItem; paso: PasoDeGiftCard; f: Formato }) {
  const id = g.id
  const hacer: Accion = async (_, datos) => {
    'use server'
    const t = (k: string) => String(datos.get(k) ?? '')
    const r = paso === 'redimir' ? await redimirGiftCard(id, Number(t('monto')), t('nota')) : paso === 'pago' ? await confirmarPagoGiftCard(id, t('metodo') as 'EFECTIVO') : await cancelarGiftCardAdmin(id, t('motivo'))
    return { success: r.success, error: r.error, mensaje: r.detalle }
  }
  if (paso === 'cancelar') {
    return (
      <Confirmar titulo={`Cancelar ${g.codigo}`} volver={RUTA_REGALOS} pregunta="¿Cancelar gift card?" dice="Solo se cancelan las que están sin pagar. El motivo le llega a quien la compró." boton="Sí, cancelar gift card" exito="Gift card cancelada." peligro accion={hacer}>
        <Motivo />
      </Confirmar>
    )
  }
  const redimir = paso === 'redimir'
  return (
    <div className="emp-pantalla">
      <Cabecera titulo={redimir ? `Redimir ${g.codigo}` : `Confirmar pago de ${g.codigo}`} volver={RUTA_REGALOS} />
      <FormAccion accion={hacer} exito={redimir ? 'Consumo aplicado.' : 'Pago confirmado.'} boton={redimir ? 'Aplicar consumo' : 'Confirmar y activar'} volver={RUTA_REGALOS} className="emp-form-suelto">
        {redimir ? (
          <Tarjeta id="gc-redimir" titulo={`Saldo disponible: ${f.dinero(g.saldo)}`}>
            <div className="emp-dos">
              <Campo etiqueta="Monto del consumo en RD$" nombre="monto" type="number" inputMode="decimal" min="0.01" step="0.01" max={g.saldo} required />
              <Campo etiqueta="Detalle" nombre="nota" maxLength={300} placeholder="Ej: Lavado premium y aromatizante" />
            </div>
          </Tarjeta>
        ) : (
          <Tarjeta id="gc-pago" titulo={`Por cobrar: ${f.dinero(g.monto)}`}>
            <p>
              {g.comprador}, para {g.destinatario}
            </p>
            <label className="emp-fl">
              ¿Cómo pagó?
              <SelectNativo name="metodo" defaultValue="EFECTIVO">
                <option value="EFECTIVO">Efectivo</option>
                <option value="TRANSFERENCIA">Transferencia</option>
                <option value="OTRO">Otro</option>
              </SelectNativo>
            </label>
          </Tarjeta>
        )}
      </FormAccion>
    </div>
  )
}

const configurar: Accion = async (_, datos) => {
  'use server'
  const r = await guardarRegalosConfig({}, datos)
  return { success: r.success, error: r.error }
}

export function ConfiguracionDeRegalos({ c }: { c: RegalosConfig }) {
  return (
    <div className="emp-pantalla">
      <Cabecera titulo="Configuración del programa de regalos" volver={RUTA_REGALOS} />
      <FormAccion accion={configurar} exito="Configuración guardada." boton="Guardar configuración" className="emp-form-suelto">
        <Tarjeta>
          <div>
            {(
              [
                ['permitirTransferencias', 'Transferencias de usos'],
                ['permitirRegalos', 'Regalos pagados'],
                ['permitirGiftCards', 'Gift cards'],
              ] as const
            ).map(([nombre, texto]) => (
              <label key={nombre} className="emp-li emp-interruptor">
                <span>{texto}</span>
                <Switch name={nombre} defaultChecked={c[nombre]} />
              </label>
            ))}
          </div>
          <div className="emp-dos">
            <Campo etiqueta="Transferencias por cliente al mes" nombre="maxTransferenciasMes" type="number" min={0} max={100} required defaultValue={c.maxTransferenciasMes} nota="Con 0 nadie puede enviar." />
            <Campo etiqueta="Vigencia del regalo pendiente (horas)" nombre="vigenciaHoras" type="number" min={1} max={720} required defaultValue={c.vigenciaHoras} nota="Si nadie lo acepta a tiempo, los usos vuelven." />
            <Campo etiqueta="Gift card, monto mínimo en RD$" nombre="giftCardMontoMin" type="number" min={50} max={1000000} required defaultValue={c.giftCardMontoMin} />
            <Campo etiqueta="Gift card, monto máximo en RD$" nombre="giftCardMontoMax" type="number" min={50} max={1000000} required defaultValue={c.giftCardMontoMax} />
          </div>
        </Tarjeta>
      </FormAccion>
    </div>
  )
}
