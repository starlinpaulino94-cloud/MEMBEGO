'use client'

import Link from 'next/link'
import { useState } from 'react'
import { Hoja } from '@/components/cliente/carrito/Hojas'
import { Vacio } from '@/components/cliente/descubrir/ExplorarNuevo'
import { FotoProducto } from '@/components/cliente/inicio-nuevo/FotoProducto'
import { formulario, useAccion } from '@/components/cliente/membresias/usarAccion'
import { Button } from '@/components/ui/button'
import { cancelarCitaCliente } from '@/modules/citas/actions'
import type { CitaVista } from '@/modules/citas/mis-citas-nuevo'

/** Las filas de «Citas y reservas» y la hoja que abre cada una. Cancelar pide confirmarlo, como en la demo. */
export function CitasNuevo({ citas }: { citas: readonly CitaVista[] }) {
  const { ocupado, hacer } = useAccion()
  const [abierta, setAbierta] = useState<CitaVista | null>(null)
  const [cancelar, setCancelar] = useState(false)
  const cerrar = () => {
    setAbierta(null)
    setCancelar(false)
  }
  return (
    <>
      {citas.length === 0 ? <Vacio texto="No tienes citas" /> : null}
      {citas.length > 0 ? (
        <ul className="exc-tarjetas" aria-label="Mis citas">
          {citas.map((c) => (
            <li key={c.id}>
              <button type="button" className="des-c des-plan cit-fila" data-testid="mi-cita" onClick={() => setAbierta(c)}>
                <FotoProducto src={c.foto} nombre={c.titulo} sizes="3.0625rem" className="des-mini" />
                <span className="des-x">
                  <b>{c.titulo}</b>
                  <span className="ini-mut">{c.negocio}</span>
                  <span>{c.cuando}</span>
                  <span className="cit-estado" data-tono={c.estado.tono}>
                    {c.estado.texto}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <Link href="/cliente/explorar" className="des-cta des-claro">
        Reservar otro servicio
      </Link>

      {abierta && !cancelar ? (
        <Hoja titulo={abierta.titulo} cerrar={cerrar}>
          <dl className="des-c des-caja">
            {[
              ['Negocio', abierta.negocio],
              ['Sucursal', abierta.sucursal],
              ['Cuándo', abierta.cuando],
              ['Estado', abierta.estado.texto],
            ].map(([de, es]) =>
              es ? (
                <div key={de}>
                  <dt>{de}</dt>
                  <dd>{es}</dd>
                </div>
              ) : null
            )}
          </dl>
          {abierta.cancelable ? (
            <>
              <Button className="des-cta car-rojo" onClick={() => setCancelar(true)}>
                Cancelar cita
              </Button>
              <p className="ini-mut">El turno queda libre para otra persona.</p>
            </>
          ) : (
            <Link href={abierta.otraVez} className="des-cta">
              Reservar otra vez
            </Link>
          )}
        </Hoja>
      ) : null}
      {abierta && cancelar ? (
        <Hoja titulo="¿Cancelar esta cita?" cerrar={cerrar}>
          <p className="ini-mut">El turno queda libre para otra persona.</p>
          <Button className="des-cta car-rojo" loading={ocupado} disabled={ocupado} onClick={() => hacer(() => cancelarCitaCliente({}, formulario({ citaId: abierta.id })), 'Cita cancelada', cerrar)}>
            Sí, cancelar
          </Button>
          <Button className="des-cta des-claro" disabled={ocupado} onClick={() => setCancelar(false)}>
            No, dejarla
          </Button>
        </Hoja>
      ) : null}
    </>
  )
}
