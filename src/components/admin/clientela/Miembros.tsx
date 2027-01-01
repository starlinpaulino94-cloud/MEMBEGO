import { Badge } from '@/components/ui/badge'
import { SelectNativo } from '@/components/ui/select-nativo'
import { Switch } from '@/components/ui/switch'
import { Dato, Ir, Tarjeta } from '@/components/admin/inicio-nuevo/piezas'
import type { Paginacion } from '@/lib/paginacion'
import { conEmpresa } from '@/lib/tenant'
import { confirmarPago, crearMembresia } from '@/modules/admin/actions'
import type { getCifrasDeMiembros, getMiembro, getMiembros, Miembro, PermisosDeMembresia } from '@/modules/admin/clientela/miembros'
import { accionDeMiembro, GRUPOS_DE_MIEMBROS, loQueLeQueda, selloDeMembresia, usos, vehiculoEnTexto } from '@/modules/admin/clientela/nucleo'
import { direccion } from '@/modules/admin/diario/nucleo'
import { DIAS_PARA_VENCER, DIAS_SIN_VISITAS } from '@/modules/admin/filtrosComunes'
import { ESTADOS_MEMBRESIA, USOS_OPCIONES } from '@/modules/admin/membresiasFiltro'
import { FormAccion, type Accion } from '../diario/FormAccion'
import { Peligro } from '../diario/pedidos/PedidoNuevo'
import { Avatar, Cabecera, CampoOpciones, CampoTexto, Cifras, FilaDeLista, Filtros, Opciones, Paginas, SinNada, verExportar } from '../diario/piezas'
import type { Formato } from './piezas'
import { fichaDeCliente, RUTA_MIEMBROS } from './rutas'

export const PASOS_DE_MIEMBRO = ['ajuste', 'plan', 'renovar', 'cancelar', 'activar', 'comprobante'] as const
const ficha = (id: string, ver?: string) => direccion(RUTA_MIEMBROS, { miembro: id, ver })
const quedaEn = (m: Miembro) => (m.estado === 'PENDIENTE' || m.estado === 'PENDIENTE_PAGO' ? 'espera su pago' : loQueLeQueda({ esIlimitado: m.plan.esIlimitado, restantes: m.lavadosRestantes, regalo: m.lavadosBonoRestantes }))

/** El botón que toca, si la persona puede hacerlo. */
function Boton({ m, puede, ahora }: { m: Miembro; puede: PermisosDeMembresia; ahora: Date }) {
  const que = accionDeMiembro(m, ahora)
  const quien = m.cliente.nombre
  if (que === 'activar') return puede.confirmar ? <Ir href={ficha(m.id, 'activar')} etiqueta={`Activar a ${quien}`}>Activar</Ir> : null
  if (que === 'validar') return puede.confirmar ? <Ir href={`/admin/pagos?pago=m_${m.id}`} etiqueta={`Validar el pago de ${quien}`}>Validar pago</Ir> : null
  if (que === 'renovar') return puede.renovar && m.estado !== 'RECHAZADA' ? <Ir href={ficha(m.id, 'renovar')} etiqueta={`Renovar a ${quien}`}>Renovar</Ir> : null
  return puede.plan ? <Ir href={ficha(m.id, 'plan')} etiqueta={`Cambiar el plan de ${quien}`}>Cambiar plan</Ir> : null
}

export function MiembrosNuevos({
  datos,
  cifras,
  filtros,
  planes,
  categorias,
  paginacion,
  puede,
  verPlanes,
  ahora,
  dinero,
  fecha,
}: Formato & {
  datos: Awaited<ReturnType<typeof getMiembros>> | null
  cifras: Awaited<ReturnType<typeof getCifrasDeMiembros>> | null
  filtros: { q?: string; estado?: string; plan?: string; vence?: string; sinVisitas?: string; usos?: string; vehiculo?: string }
  planes: { id: string; nombre: string }[]
  categorias: { id: string; nombre: string }[]
  paginacion: Paginacion
  puede: PermisosDeMembresia
  verPlanes: boolean
  ahora: Date
}) {
  const hay = Object.values(filtros).some(Boolean)
  const { estado, vence, ...resto } = filtros
  return (
    <div className="emp-pantalla">
      <Cabecera titulo="Miembros">
        {verPlanes ? <Ir href="/admin/planes">Ver planes</Ir> : null}
        <Ir href={verExportar(RUTA_MIEMBROS, filtros)}>Exportar Excel</Ir>
        {puede.crear ? (
          <Ir href={direccion(RUTA_MIEMBROS, { ver: 'vender' })} variante="default">
            Vender membresía
          </Ir>
        ) : null}
      </Cabecera>
      {cifras ? (
        <Cifras
          etiqueta="Los miembros en cifras"
          datos={[
            ['Activos', cifras.activos.toLocaleString('en-US')],
            ['Por vencer', cifras.porVencer.toLocaleString('en-US')],
            ['Vencidos', cifras.vencidos.toLocaleString('en-US')],
            ...(cifras.cobrado != null ? ([['Cobrado este mes', dinero(cifras.cobrado)]] as const) : []),
          ]}
        />
      ) : null}
      <Filtros ruta={RUTA_MIEMBROS} etiqueta="Buscar miembros" hay={hay}>
        <CampoTexto nombre="q" etiqueta="Buscar" valor={filtros.q} pista="Cliente, correo, teléfono o plan" />
        <CampoOpciones nombre="estado" etiqueta="Estado" valor={estado} todas="Todos" opciones={ESTADOS_MEMBRESIA.map((e) => [e.clave, e.label] as const)} />
        {planes.length > 1 ? <CampoOpciones nombre="plan" etiqueta="Plan" valor={filtros.plan} todas="Todos" opciones={planes.map((p) => [p.id, p.nombre] as const)} /> : null}
        <CampoOpciones nombre="vence" etiqueta="Vence en" valor={vence} todas="Cualquier fecha" opciones={DIAS_PARA_VENCER.map((d) => [String(d), `${d} días`] as const)} />
        <CampoOpciones nombre="sinVisitas" etiqueta="Sin venir" valor={filtros.sinVisitas} todas="Da igual" opciones={DIAS_SIN_VISITAS.map((d) => [String(d), `${d} días`] as const)} />
        <CampoOpciones nombre="usos" etiqueta="Usos" valor={filtros.usos} todas="Da igual" opciones={USOS_OPCIONES.map((u) => [u.clave, u.label] as const)} />
        {categorias.length > 0 ? <CampoOpciones nombre="vehiculo" etiqueta="Vehículo" valor={filtros.vehiculo} todas="Cualquiera" opciones={categorias.map((c) => [c.id, c.nombre] as const)} /> : null}
      </Filtros>
      <Tarjeta>
        <Opciones
          etiqueta="Qué miembros ver"
          opciones={GRUPOS_DE_MIEMBROS.map((g) => ({ texto: g.texto, activa: (g.estado ?? '') === (estado ?? '') && (g.vence ?? '') === (vence ?? ''), href: direccion(RUTA_MIEMBROS, { ...resto, estado: g.estado, vence: g.vence }) }))}
        />
        {!datos ? (
          <SinNada>No se pudieron cargar los miembros. Intenta de nuevo en un momento.</SinNada>
        ) : datos.filas.length === 0 ? (
          <SinNada>{hay ? 'No hay nada con ese filtro.' : 'Todavía no tienes miembros.'}</SinNada>
        ) : (
          <ul>
            {datos.filas.map((m) => (
              <FilaDeLista
                key={m.id}
                delante={<Avatar nombre={m.cliente.nombre} />}
                titulo={m.cliente.nombre}
                href={ficha(m.id)}
                detalle={`${m.plan.nombre}, ${quedaEn(m)}`}
                dato={m.fechaVencimiento ? fecha(m.fechaVencimiento) : null}
                sello={selloDeMembresia(m, ahora)}
                acciones={<Boton m={m} puede={puede} ahora={ahora} />}
              />
            ))}
          </ul>
        )}
      </Tarjeta>
      {datos ? <Paginas ruta={RUTA_MIEMBROS} parametros={filtros} paginacion={paginacion} total={datos.total} que="miembros" /> : null}
    </div>
  )
}

export function FichaDeMiembro({ datos, puede, verCliente, ahora, dinero, fecha }: Formato & { datos: NonNullable<Awaited<ReturnType<typeof getMiembro>>>; puede: PermisosDeMembresia; verCliente: boolean; ahora: Date }) {
  const { m } = datos
  const sello = selloDeMembresia(m, ahora)
  const vehiculo = m.vehiculos.map((v) => vehiculoEnTexto(v.vehiculo)).join('; ')
  const viva = m.estado === 'ACTIVA'
  return (
    <div className="emp-pantalla">
      <Cabecera titulo={m.cliente.nombre} volver={RUTA_MIEMBROS}>
        <Badge variant={sello.tono}>{sello.texto}</Badge>
      </Cabecera>
      <div className="emp-cols">
        <Tarjeta id="miembro-datos" titulo="Datos">
          <p>
            {m.plan.nombre}, {quedaEn(m)}
          </p>
          <dl className="emp-lineas">
            {vehiculo ? <Dato etiqueta="Vehículo">{vehiculo}</Dato> : null}
            {m.fechaInicio ? <Dato etiqueta="Desde">{fecha(m.fechaInicio)}</Dato> : null}
            <Dato etiqueta="Renovaciones">{datos.renovaciones}</Dato>
            <Dato etiqueta="Pagos">{datos.pagos}</Dato>
          </dl>
          {m.rechazadoReason ? (
            <p className="emp-aviso" data-tono="mal">
              Pago rechazado: {m.rechazadoReason}
            </p>
          ) : null}
        </Tarjeta>
        <Tarjeta id="miembro-acciones" titulo="Acciones">
          <div className="emp-acciones">
            <Boton m={m} puede={puede} ahora={ahora} />
            {viva && puede.cancelar ? <Ir href={ficha(m.id, 'cancelar')}>Cancelar</Ir> : null}
          </div>
        </Tarjeta>
      </div>
      <Tarjeta id="miembro-usos" titulo="Usos y plan">
        <dl className="emp-lineas">
          <Dato etiqueta="Usos restantes">{m.plan.esIlimitado ? 'Ilimitados' : `${m.lavadosRestantes} de ${m.plan.lavadosIncluidos}`}</Dato>
          {m.lavadosBonoRestantes > 0 ? <Dato etiqueta="De regalo">{usos(m.lavadosBonoRestantes)}</Dato> : null}
          <Dato etiqueta="Precio">{dinero(m.plan.precio)}</Dato>
          <Dato etiqueta="Vence">{m.fechaVencimiento ? fecha(m.fechaVencimiento) : 'Sin fecha'}</Dato>
          <Dato etiqueta="Renovación automática">{m.autoRenovar ? 'Encendida' : 'Apagada'}</Dato>
          {m.canceladaAlVencimiento ? <Dato etiqueta="No sigue">Lo pidió el {fecha(m.canceladaAlVencimiento)}</Dato> : null}
        </dl>
        <div className="emp-acciones">
          {verCliente ? <Ir href={fichaDeCliente(m.cliente.id)}>Ver ficha del cliente</Ir> : null}
          {puede.ajustar && !m.plan.esIlimitado ? <Ir href={ficha(m.id, 'ajuste')}>Ajustar usos</Ir> : null}
          {puede.plan ? <Ir href={ficha(m.id, 'plan')}>Cambiar plan</Ir> : null}
          {puede.renovar ? <Ir href={ficha(m.id, 'renovar')}>Renovar</Ir> : null}
          {datos.comprobante ? <Ir href={ficha(m.id, 'comprobante')}>Ver comprobante</Ir> : null}
          {viva && puede.cancelar ? <Peligro href={ficha(m.id, 'cancelar')}>Cancelar membresía</Peligro> : null}
        </div>
      </Tarjeta>
    </div>
  )
}

/** «Vender membresía»: primero a quién, después qué plan. Solo salen clientes sin membresía: los demás se renuevan o cambian de plan. */
export function VenderMembresia({
  companyId,
  cliente,
  encontrados,
  q,
  planes,
  puedeConfirmar,
  volver,
  dinero,
}: {
  companyId: string
  cliente: { id: string; nombre: string } | null
  encontrados: { id: string; nombre: string; telefono: string | null; email: string }[]
  q: string
  planes: { id: string; nombre: string; precio: number }[]
  puedeConfirmar: boolean
  volver: string
  dinero: Formato['dinero']
}) {
  if (!cliente) {
    return (
      <div className="emp-pantalla">
        <Cabecera titulo="Vender membresía" texto="Primero, elige el cliente." volver={volver} />
        <Filtros ruta={RUTA_MIEMBROS} etiqueta="Buscar cliente" hay={Boolean(q)} guardar={{ ver: 'vender' }}>
          <CampoTexto nombre="q" etiqueta="Cliente" valor={q} pista="Nombre, correo o teléfono" />
        </Filtros>
        <Tarjeta>
          {encontrados.length === 0 ? (
            <SinNada>{q ? 'Nadie sin membresía coincide. Si ya tuvo una, búscalo en Miembros y renuévala.' : 'Todos tus clientes ya tienen membresía.'}</SinNada>
          ) : (
            <ul>
              {encontrados.map((c) => (
                <FilaDeLista
                  key={c.id}
                  delante={<Avatar nombre={c.nombre} />}
                  titulo={c.nombre}
                  detalle={c.telefono ?? c.email}
                  acciones={
                    <Ir href={direccion(RUTA_MIEMBROS, { ver: 'vender', cliente: c.id })} etiqueta={`Elegir a ${c.nombre}`}>
                      Elegir
                    </Ir>
                  }
                />
              ))}
            </ul>
          )}
        </Tarjeta>
      </div>
    )
  }
  const { id } = cliente
  const vender: Accion = async (_, datos) => {
    'use server'
    const r = await crearMembresia(id, String(datos.get('planId') ?? ''), companyId)
    if (r.error || datos.get('pagado') !== 'on') return r
    // Las dos acciones comprueban su permiso. Si la segunda falla, la membresía queda «Pendiente» y se dice.
    const m = await conEmpresa(companyId, (tx) => tx.membership.findUnique({ where: { clienteId_companyId: { clienteId: id, companyId } }, select: { id: true } }))
    if (!m) return { error: 'La membresía se creó, pero no se pudo activar. Actívala desde Miembros.' }
    const f = new FormData()
    f.set('membershipId', m.id)
    const pago = await confirmarPago({}, f)
    return pago.error ? { error: `La membresía se creó y quedó pendiente, pero no se activó: ${pago.error}` } : pago
  }
  return (
    <div className="emp-pantalla">
      <Cabecera titulo="Vender membresía" volver={volver} />
      {planes.length === 0 ? (
        <SinNada>Crea un plan en Planes para poder venderlo.</SinNada>
      ) : (
        <FormAccion accion={vender} exito="Membresía vendida." volver={volver} boton="Vender membresía" cancelar="Cancelar">
          <dl className="emp-lineas">
            <Dato etiqueta="Cliente">{cliente.nombre}</Dato>
          </dl>
          <label className="emp-fl">
            Plan
            <SelectNativo name="planId" defaultValue={planes[0]!.id}>
              {planes.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nombre}, {dinero(p.precio)}
                </option>
              ))}
            </SelectNativo>
          </label>
          {puedeConfirmar ? (
            <label className="emp-li emp-interruptor">
              <span>
                Ya recibí el pago
                <small>Si lo dejas apagado, queda «Pendiente» hasta que pague.</small>
              </span>
              <Switch name="pagado" />
            </label>
          ) : (
            <p className="emp-mut">Queda «Pendiente» hasta que alguien con permiso confirme el pago.</p>
          )}
        </FormAccion>
      )}
    </div>
  )
}
