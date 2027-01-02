import { SelectNativo } from '@/components/ui/select-nativo'
import { Switch } from '@/components/ui/switch'
import { Dato, Ir, Tarjeta } from '@/components/admin/inicio-nuevo/piezas'
import { conEmpresa } from '@/lib/tenant'
import { confirmarPago, crearMembresia } from '@/modules/admin/actions'
import { direccion } from '@/modules/admin/diario/nucleo'
import { FormAccion, type Accion } from '../diario/FormAccion'
import { Avatar, Cabecera, CampoTexto, FilaDeLista, Filtros, SinNada } from '../diario/piezas'
import type { Formato } from './piezas'
import { RUTA_MIEMBROS } from './rutas'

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
