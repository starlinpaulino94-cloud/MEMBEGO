'use client'

import Link from 'next/link'
import { useId, useState } from 'react'
import { Campo, Pantalla } from '@/components/cliente/cuenta/piezas'
import { Vacio } from '@/components/cliente/descubrir/ExplorarNuevo'
import { FotoProducto } from '@/components/cliente/inicio-nuevo/FotoProducto'
import { formulario, useAccion } from '@/components/cliente/membresias/usarAccion'
import { Button } from '@/components/ui/button'
import { reservarCita } from '@/modules/citas/actions'

interface Opcion {
  readonly id: string
  readonly nombre: string
}

export interface ReservaVista {
  readonly empresaId: string
  readonly negocio: string
  /** Lo que se reserva: el servicio, o el beneficio que se canjea. Vacío = solo se eligió el negocio. */
  readonly titulo: string | null
  readonly servicio: string
  readonly foto: string | null
  /** Por qué no se puede reservar aquí. */
  readonly cerrado: string | null
  readonly dias: readonly { readonly ymd: string; readonly texto: string; readonly href: string }[]
  readonly dia: string
  readonly horas: readonly { readonly hm: string; readonly texto: string }[]
  readonly sucursales: readonly Opcion[]
  readonly sucursal: string | null
  readonly vehiculos: readonly Opcion[]
  readonly notas: string | null
  readonly compraId: string | null
  /** `fuera`: las horas de este día que empiezan cuando el cupón ya venció. */
  readonly cupon: { readonly id: string; readonly code: string; readonly precio: string; readonly precioNormal: string; readonly vence: string; readonly fuera: readonly string[] } | null
  readonly cuponVencido: boolean
  /** Ya tiene su cita con este cupón: se enseña esa. */
  readonly yaTiene: string | null
}

function Elegir({ id, titulo, opciones, valor, alElegir }: { id: string; titulo: string; opciones: readonly Opcion[]; valor: string; alElegir: (id: string) => void }) {
  // Mientras la página carga hay un momento con dos copias del formulario. Con el mismo nombre de grupo, el navegador deja marcada solo una, y a veces no es la que se ve.
  const grupo = useId()
  return (
    <>
      <h2 className="des-sec" id={id}>
        {titulo}
      </h2>
      <div className="des-opciones" role="radiogroup" aria-labelledby={id}>
        {opciones.map((o) => (
          <label key={o.id} className="des-chip">
            <input type="radio" name={grupo} className="sr-only" checked={o.id === valor} onChange={() => alElegir(o.id)} />
            {o.nombre}
          </label>
        ))}
      </div>
    </>
  )
}

/** Reservar un turno con el esquema de «Agendar cita»: qué, día, hora y confirmar. Los avisos del cupón son los mismos de siempre. */
export function ReservarNueva({ r, volver, destino }: { r: ReservaVista; volver: string; destino: string }) {
  const { ocupado, hacer, router } = useAccion()
  const [hora, setHora] = useState<{ dia: string; hm: string } | null>(null)
  const [sucursal, setSucursal] = useState(r.sucursal ?? (r.sucursales.length === 1 ? r.sucursales[0].id : ''))
  const [vehiculo, setVehiculo] = useState(r.vehiculos.length === 1 ? r.vehiculos[0].id : '')
  const [necesita, setNecesita] = useState('')
  const hm = hora?.dia === r.dia && r.horas.some((h) => h.hm === hora.hm) ? hora.hm : null
  const falta = r.sucursales.length > 1 && !sucursal
  const { cupon } = r
  const sinCupon = cupon !== null && hm !== null && cupon.fuera.includes(hm)

  const confirmar = (cuando: string) =>
    hacer(
      () =>
        reservarCita(
          {},
          formulario({
            empresaId: r.empresaId, compraId: r.compraId, fecha: r.dia, hora: cuando, sucursalId: sucursal, vehiculoId: vehiculo,
            servicio: r.servicio || necesita.trim(), cuponId: cupon?.id, sinCupon: sinCupon ? '1' : null,
          })
        ),
      (hecha) => hecha.mensaje ?? 'Cita reservada',
      () => router.push(destino)
    )

  return (
    <Pantalla clave="reservar-cita" titulo="Reservar cita" volver={volver}>
      <div className="des-c des-plan">
        <FotoProducto src={r.foto} nombre={r.titulo ?? r.negocio} sizes="3.0625rem" className="des-mini" />
        <span className="des-x">
          <b>{r.titulo ?? r.negocio}</b>
          {r.titulo ? <span className="ini-mut">{r.negocio}</span> : null}
        </span>
      </div>

      {cupon && !r.yaTiene ? (
        <div className="des-aviso des-amarillo" data-testid="cupon-de-la-cita">
          <h2>Tu precio es {cupon.precio}</h2>
          <p>
            Ya tienes el cupón {cupon.code}. Elige un turno antes del {cupon.vence}: después de esa hora el precio es {cupon.precioNormal}.
          </p>
        </div>
      ) : null}
      {r.yaTiene && cupon ? (
        <div className="des-aviso" data-testid="cupon-ya-usado">
          <h2>Tu cita ya tiene el cupón {cupon.code}</h2>
          <p>Es {r.yaTiene}. Para cambiarla, cancélala y elige otro turno.</p>
        </div>
      ) : null}
      {r.cuponVencido ? (
        <p className="des-aviso cue-mal" role="status">
          Esa oferta ya se usó o venció. Si reservas, pagas el precio normal del servicio.
        </p>
      ) : null}

      {r.yaTiene ? (
        <Link href="/cliente/citas" className="des-cta">
          Ver mis citas
        </Link>
      ) : r.cerrado ? (
        <Vacio texto={r.cerrado} />
      ) : (
        <>
          {r.sucursales.length > 1 ? <Elegir id="cit-sucursal" titulo="Sucursal" opciones={r.sucursales} valor={sucursal} alElegir={setSucursal} /> : null}

          <h2 className="des-sec">Día</h2>
          <nav className="des-chips" aria-label="Día">
            {r.dias.map((d) => (
              <Link key={d.ymd} href={d.href} replace scroll={false} className="des-chip" aria-current={d.ymd === r.dia ? 'page' : undefined}>
                {d.texto}
              </Link>
            ))}
          </nav>

          {r.horas.length > 0 ? (
            <Elegir id="cit-hora" titulo="Hora" opciones={r.horas.map((h) => ({ id: h.hm, nombre: h.texto }))} valor={hm ?? ''} alElegir={(elegida) => setHora({ dia: r.dia, hm: elegida })} />
          ) : (
            <>
              <h2 className="des-sec">Hora</h2>
              <p>Ese día ya no quedan horas. Elige otro.</p>
            </>
          )}

          {r.vehiculos.length > 0 ? <Elegir id="cit-vehiculo" titulo="Vehículo" opciones={r.vehiculos} valor={vehiculo} alElegir={setVehiculo} /> : null}
          {r.servicio || r.compraId ? null : (
            <Campo etiqueta="¿Qué necesitas?">
              <textarea value={necesita} onChange={(e) => setNecesita(e.target.value)} rows={2} maxLength={300} placeholder="Opcional" />
            </Campo>
          )}
          {r.notas ? <p className="ini-mut exc-notas">{r.notas}</p> : null}

          {hm && falta ? (
            <p role="status" className="ini-mut exc-notas">
              Elige la sucursal para confirmar.
            </p>
          ) : null}
          {sinCupon && cupon ? (
            <p role="alert" className="des-aviso cue-mal">
              <b>Tu cupón vence antes de esta cita.</b> Vale hasta el {cupon.vence} Si reservas este turno pagas {cupon.precioNormal}, no {cupon.precio}. Elige uno anterior para usar la oferta.
            </p>
          ) : null}
          <Button className="des-cta" loading={ocupado} disabled={!hm || falta || ocupado} onClick={() => hm && confirmar(hm)}>
            {sinCupon && cupon ? `Reservar por ${cupon.precioNormal}` : 'Confirmar cita'}
          </Button>
        </>
      )}
    </Pantalla>
  )
}
