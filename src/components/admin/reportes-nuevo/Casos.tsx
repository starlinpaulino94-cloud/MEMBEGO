import { redirect } from 'next/navigation'
import { Campo } from '@/components/ui/campo'
import { Tabla } from '@/components/ui/tabla'
import { Textarea } from '@/components/ui/textarea'
import { CierreCajaDialog } from '@/components/caja/CierreCajaDialog'
import { Ir, Tarjeta } from '@/components/admin/inicio-nuevo/piezas'
import { generarComprobantesForm, resolverCasoForm } from '@/modules/observabilidad/resolver-caso'
import type { CasoDeConciliacion, Hallazgo } from '@/modules/observabilidad/conciliacion'
import { MOTIVOS_DE_CIERRE, motivoValeConProductoActivo, NOTA_DE_CIERRE_MIN } from '@/modules/observabilidad/conciliacion-entrega'
import { cuantos } from '@/modules/admin/reportes/nucleo'
import { fichaDeCliente } from '../clientela/rutas'
import { Cabecera, CampoOpciones } from '../diario/piezas'
import { FormAccion } from '../diario/FormAccion'
import { Datos, Ojo } from './piezas'

type Accion = CasoDeConciliacion['acciones'][number]

interface Formato {
  dinero: (n: number) => string
  cuando: (d: Date) => string
}

/** Qué hace cada botón y qué hay que saber antes de pulsarlo. Lo que exige cada uno lo vuelve a comprobar el servidor. */
const RESOLVER: Partial<Record<Accion, { titulo: string; texto: string; boton: string; nota?: number; ejemplo?: string; peligro?: boolean }>> = {
  GENERAR_COMPROBANTE: { titulo: 'Generar comprobante', texto: 'Se registra la venta de este pago aprobado, con la fecha en que se cobró. No se cobra nada.', boton: 'Generar comprobante' },
  REINTENTAR_ENTREGA: { titulo: 'Reintentar la entrega', texto: 'Se vuelve a activar lo que el cliente pagó. No se cobra nada.', boton: 'Reintentar entrega' },
  MARCAR_ENTREGADA: {
    titulo: 'Marcar como entregada',
    texto: 'Lo que pagó ya se activó y solo falta cerrar el registro. Si no tenía su venta, se registra ahora con la fecha del cobro. Si el dinero se devolvió, no uses esto: usa «Cerrar sin entregar».',
    boton: 'Marcar como entregada',
    nota: 5,
    ejemplo: 'Ej.: se activó a mano el mismo día y lo confirmé con el cliente.',
  },
  CERRAR_SIN_ENTREGAR: {
    titulo: 'Cerrar sin entregar',
    texto: 'El cobro sale de la conciliación y no se entrega nada. No se devuelve dinero: un reembolso se hace en CardNET. Tampoco se registra ninguna venta.',
    boton: 'Cerrar sin entregar',
    nota: NOTA_DE_CIERRE_MIN,
    ejemplo: 'Ej.: reembolsado en CardNET el 20 de octubre, referencia 123456.',
    peligro: true,
  },
  ANULAR_PAGO_NO_RECIBIDO: {
    titulo: 'Anular pago no recibido',
    texto: 'Solo si el dinero nunca entró. El pago se quita de la membresía y deja de contar en tus ingresos. La membresía no cambia de estado.',
    boton: 'Anular pago no recibido',
    nota: NOTA_DE_CIERRE_MIN,
    ejemplo: 'Ej.: la transferencia nunca llegó al banco.',
    peligro: true,
  },
  CONSULTAR_COBRO_EN_DUDA: { titulo: 'Preguntarle a CardNET', texto: 'Se consulta si este pago se cobró o no.', boton: 'Consultar a CardNET' },
  LIBERAR_COBRO_EN_DUDA: {
    titulo: 'No se cobró',
    texto: 'Solo después de buscar esta referencia en el panel de CardNET y ver que no hay ningún cargo. El cliente podrá pagar otra vez: si el cargo sí existía, se le cobraría dos veces.',
    boton: 'Confirmar que no se cobró',
    nota: NOTA_DE_CIERRE_MIN,
    ejemplo: 'Ej.: busqué la referencia en CardNET y no aparece ningún cargo.',
    peligro: true,
  },
}

/** Los casos de una comprobación que no cuadra. */
export function Casos({ h, dias, f, puedeResolver, puedeVerClientes, aqui, volver }: { h: Hallazgo; dias: number; f: Formato; puedeResolver: boolean; puedeVerClientes: boolean; aqui: (caso?: string) => string; volver: string }) {
  return (
    <div className="emp-pantalla">
      <Cabecera titulo={h.titulo} texto={h.explicacion} volver={volver}>
        {h.href ? <Ir href={h.href}>Revisar</Ir> : null}
      </Cabecera>
      {h.lote && puedeResolver ? (
        <section className="emp-k" aria-labelledby="lote">
          <h2 id="lote" className="emp-h">
            Generar los comprobantes que faltan
          </h2>
          <p className="emp-mut">
            Se registrará la venta de {cuantos(h.lote.cantidad)} pagos aprobados, {f.dinero(h.lote.monto)} en total. Cada uno lleva la fecha en que se pagó y no se cobra nada.
          </p>
          <FormAccion accion={generarComprobantesForm} exito="Comprobantes generados." boton={`Generar los ${cuantos(h.lote.cantidad)} comprobantes`} volver={volver} className="emp-form">
            <input type="hidden" name="dias" value={dias} />
          </FormAccion>
        </section>
      ) : null}
      {h.casos.length ? (
        <Tarjeta id="casos" titulo="Casos">
          <Tabla
            caption="Casos"
            filas={h.casos}
            claveDe={(c) => `${c.tipo}-${c.id}`}
            columnas={[
              { clave: 'titulo', encabezado: 'Qué es' },
              { clave: 'fecha', encabezado: 'Fecha', celda: (c) => f.cuando(c.fecha) },
              { clave: 'detalle', encabezado: 'Qué pasa', celda: (c) => c.detalle ?? '' },
              { clave: 'monto', encabezado: 'Monto', alineacion: 'derecha', celda: (c) => (c.monto === null ? '' : <b>{f.dinero(c.monto)}</b>) },
              {
                clave: 'hacer',
                encabezado: 'Resolver',
                soloLector: true,
                celda: (c) => (
                  <span className="emp-acciones">
                    {c.acciones.includes('ABRIR_CAJA') ? (
                      <Ir href={`/empleado/caja?caja=${c.id}`} etiqueta={`Abrir caja: ${c.titulo}`}>
                        Abrir caja
                      </Ir>
                    ) : null}
                    {c.acciones.includes('VER_CIERRE') ? <CierreCajaDialog cajaSesionId={c.id} triggerLabel="Ver cierre" /> : null}
                    {c.acciones.some((a) => a in RESOLVER) ? (
                      <Ir href={aqui(c.id)} etiqueta={`Resolver: ${c.titulo}`}>
                        {puedeResolver ? 'Resolver' : 'Ver el caso'}
                      </Ir>
                    ) : c.acciones.includes('ABRIR_FICHA') && c.clienteId && puedeVerClientes ? (
                      <Ir href={`${fichaDeCliente(c.clienteId)}?vista=historial`} etiqueta={`Abrir la ficha: ${c.titulo}`}>
                        Abrir ficha
                      </Ir>
                    ) : null}
                  </span>
                ),
              },
            ]}
          />
          {h.cantidad > h.casos.length ? (
            <p className="emp-mut">
              Están los {cuantos(h.casos.length)} más recientes de {cuantos(h.cantidad)}. Resuelve estos y aparecen los demás.
            </p>
          ) : null}
        </Tarjeta>
      ) : null}
    </div>
  )
}

/** Un caso con todo lo que se sabe de él y cada forma de cerrarlo. Si ya no está, es que se resolvió: se vuelve a la lista. */
export function Caso({ h, id, f, puedeResolver, puedeVerClientes, volver }: { h: Hallazgo; id: string; f: Formato; puedeResolver: boolean; puedeVerClientes: boolean; volver: string }) {
  const c = h.casos.find((x) => x.id === id)
  if (!c) redirect(volver)
  return (
    <div className="emp-pantalla">
      <Cabecera titulo={c.titulo} texto={c.detalle ?? undefined} volver={volver}>
        {c.acciones.includes('ABRIR_FICHA') && c.clienteId && puedeVerClientes ? <Ir href={`${fichaDeCliente(c.clienteId)}?vista=historial`}>Abrir ficha</Ir> : null}
      </Cabecera>
      {c.diagnostico ? <Ojo titulo="Qué pasó">{c.diagnostico}</Ojo> : null}
      <Datos
        id="datos"
        titulo="Los datos"
        datos={[
          ['Fecha', f.cuando(c.fecha)],
          c.monto === null ? null : ['Monto', f.dinero(c.monto)],
          ...(c.hechos ?? []).map((x) => [x.etiqueta, x.fecha ? f.cuando(new Date(x.fecha)) : x.texto] as const),
        ]}
      />
      {puedeResolver ? (
        c.acciones.map((a) => {
          const q = RESOLVER[a]
          if (!q) return null
          return (
            <section key={a} className="emp-k" aria-labelledby={`h-${a}`}>
              <h2 id={`h-${a}`} className="emp-h">
                {q.titulo}
              </h2>
              <p className="emp-mut">{q.texto}</p>
              {a === 'CERRAR_SIN_ENTREGAR' && c.cierreCancelaMembresia ? (
                <Ojo titulo="La membresía de este cobro está activa">Solo se cierra así si el dinero se devolvió o fue una prueba, y al cerrarlo se cancela la membresía y su renovación. Si el cliente pagó, usa «Marcar como entregada».</Ojo>
              ) : null}
              <FormAccion accion={resolverCasoForm} exito="Listo." boton={q.boton} volver={volver} peligro={q.peligro} suave={!q.peligro && a !== c.acciones[0]} className="emp-form">
                <input type="hidden" name="que" value={a} />
                <input type="hidden" name="id" value={c.id} />
                {a === 'CERRAR_SIN_ENTREGAR' ? (
                  <CampoOpciones
                    nombre="motivo"
                    etiqueta="Motivo"
                    todas="Elige por qué no se entrega"
                    opciones={MOTIVOS_DE_CIERRE.filter((m) => !c.cierreCancelaMembresia || motivoValeConProductoActivo(m.codigo)).map((m) => [m.codigo, m.etiqueta] as const)}
                  />
                ) : null}
                {q.nota ? (
                  <Campo id={`nota-${a}`} etiqueta="Nota (obligatoria)">
                    {(control) => <Textarea name="nota" required minLength={q.nota} maxLength={300} placeholder={q.ejemplo} {...control} />}
                  </Campo>
                ) : null}
              </FormAccion>
            </section>
          )
        })
      ) : (
        <p className="emp-mut">Puedes ver el caso, pero no resolverlo: pídeselo a quien aprueba los pagos.</p>
      )}
      <p className="emp-mut">Nada de esto cobra dinero. Queda en la actividad con tu nombre.</p>
    </div>
  )
}
