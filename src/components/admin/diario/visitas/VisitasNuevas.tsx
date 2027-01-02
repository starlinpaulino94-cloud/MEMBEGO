import { Dato, Ir, Tarjeta } from '@/components/admin/inicio-nuevo/piezas'
import { direccion } from '@/modules/admin/diario/nucleo'
import type { FichaDeVisita } from '@/modules/visitas/hoy'
import { cifrasDeVisitas, ESTADO_DE_VISITA, GRUPOS_DE_VISITAS, sePuedeRevertir, type VisitaDeHoy } from '@/modules/visitas/hoy-nucleo'
import { revertirVisitaDeHoy } from '@/modules/visitas/revertir-accion'
import { FormAccion, type Accion } from '../FormAccion'
import { Motivo } from '../pedidos/FormulariosDelPedido'
import { Avatar, Cabecera, Cifras, FilaDeLista, Opciones, SinNada } from '../piezas'

export const RUTA_VISITAS = '/admin/scanner/visitas'
const ficha = (v: { id: string }, ver?: string) => direccion(RUTA_VISITAS, { visita: v.id.slice(2), ver })

export function VisitasNuevas({
  visitas,
  grupo,
  hora,
  puedeRevertir,
  puedePedidos,
}: {
  /** `null`: no se pudo leer. */
  visitas: VisitaDeHoy[] | null
  grupo: string
  hora: (d: Date) => string
  puedeRevertir: boolean
  puedePedidos: boolean
}) {
  const filas = (visitas ?? []).filter((v) => !grupo || v.estado === grupo)
  const c = cifrasDeVisitas(visitas ?? [])
  return (
    <div className="emp-pantalla">
      <Cabecera titulo="Visitas de hoy" />
      {visitas ? (
        <Cifras
          etiqueta="Las visitas de hoy en cifras"
          datos={[
            ['Visitas', c.visitas],
            ['Con membresía', c.conMembresia],
            ['Con promoción', c.conPromocion],
          ]}
        />
      ) : null}
      <Tarjeta>
        <Opciones etiqueta="Qué visitas ver" opciones={GRUPOS_DE_VISITAS.map((g) => ({ texto: g.texto, activa: g.clave === grupo, href: direccion(RUTA_VISITAS, { grupo: g.clave }) }))} />
        {!visitas ? (
          <SinNada>No se pudieron cargar las visitas. Intenta de nuevo en un momento.</SinNada>
        ) : filas.length === 0 ? (
          <SinNada>{grupo ? 'No hay nada con ese filtro.' : 'Todavía no hay visitas hoy. La primera aparece aquí al confirmarla.'}</SinNada>
        ) : (
          <ul>
            {filas.map((v) => (
              <FilaDeLista
                key={v.id}
                delante={<Avatar nombre={v.cliente} />}
                titulo={v.cliente}
                href={v.clase === 'membresia' ? ficha(v) : v.clase === 'pedido' && puedePedidos ? `/admin/pedidos-membego/${v.id.slice(2)}` : undefined}
                detalle={v.detalle}
                dato={hora(v.cuando)}
                sello={ESTADO_DE_VISITA[v.estado]}
                acciones={
                  puedeRevertir && sePuedeRevertir(v) ? (
                    <Ir href={ficha(v, 'revertir')} etiqueta={`Revertir la visita de ${v.cliente}`}>
                      Revertir
                    </Ir>
                  ) : null
                }
              />
            ))}
          </ul>
        )}
      </Tarjeta>
    </div>
  )
}

export function FichaVisita({ v, hora, puedeRevertir }: { v: FichaDeVisita; hora: (d: Date) => string; puedeRevertir: boolean }) {
  return (
    <div className="emp-pantalla">
      <Cabecera titulo={v.cliente} texto={v.detalle} volver={RUTA_VISITAS}>
        {puedeRevertir && sePuedeRevertir(v) ? <Ir href={ficha(v, 'revertir')}>Revertir</Ir> : null}
      </Cabecera>
      <Tarjeta id="visita-datos" titulo="Datos">
        <dl className="emp-lineas">
          <Dato etiqueta="Cliente">{v.cliente}</Dato>
          <Dato etiqueta="Uso">{v.detalle}</Dato>
          <Dato etiqueta="Hora">{hora(v.cuando)}</Dato>
          {v.vehiculo ? <Dato etiqueta="Vehículo">{v.vehiculo}</Dato> : null}
          {v.sucursal ? <Dato etiqueta="Sucursal">{v.sucursal}</Dato> : null}
          {v.atendio ? <Dato etiqueta="Atendió">{v.atendio}</Dato> : null}
          <Dato etiqueta="Estado">{ESTADO_DE_VISITA[v.estado].texto}</Dato>
          {v.revirtio ? <Dato etiqueta="Revirtió">{v.revirtio}</Dato> : null}
          {v.motivo ? <Dato etiqueta="Motivo">{v.motivo}</Dato> : null}
        </dl>
      </Tarjeta>
    </div>
  )
}

export function RevertirVisita({ v }: { v: FichaDeVisita }) {
  const visitId = v.visitId
  const revertir: Accion = async (_, datos) => {
    'use server'
    return revertirVisitaDeHoy(visitId, String(datos.get('motivo') ?? ''))
  }
  return (
    <div className="emp-pantalla">
      <Cabecera titulo={v.cliente} volver={RUTA_VISITAS} />
      <FormAccion accion={revertir} exito="Visita revertida." volver={RUTA_VISITAS} boton="Sí, revertir" cancelar="No, volver" peligro>
        <h2>¿Revertir esta visita?</h2>
        <p>
          {v.descontado ? 'El uso vuelve a la membresía del cliente, una sola vez.' : 'Su plan no cuenta usos, así que no hay ninguno que devolver: la visita queda marcada como revertida.'} Queda guardado quién lo hizo,
          cuándo y por qué.
        </p>
        <Motivo />
      </FormAccion>
    </div>
  )
}
