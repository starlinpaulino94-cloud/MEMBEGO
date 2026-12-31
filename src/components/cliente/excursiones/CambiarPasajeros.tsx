'use client'

import { useState } from 'react'
import { Hoja } from '@/components/cliente/carrito/Hojas'
import { dinero } from '@/components/cliente/carrito/piezas'
import { useAccion } from '@/components/cliente/membresias/usarAccion'
import { Button } from '@/components/ui/button'
import { calcularCambio, type ReservaParaCambiar } from '@/modules/excursiones/reservas/cambio-pasajeros'
import { cambiarPasajeros } from '@/modules/excursiones/reservas/nuevo-actions'
import { Contador } from './Contador'

const reservaste = (n: number) => `Reservaste para ${n}`

/** «Cambiar pasajeros» de la demo. Solo se quitan personas: el aviso lo dice, y el servidor hace la misma cuenta que se ve aquí. */
export function CambiarPasajeros({ reservaId, moneda, r }: { reservaId: string; moneda: string; r: ReservaParaCambiar }) {
  const { ocupado, hacer } = useAccion()
  const [abierta, setAbierta] = useState(false)
  const [adultos, setAdultos] = useState(r.adultos)
  const [ninos, setNinos] = useState(r.ninos)
  const igual = adultos === r.adultos && ninos === r.ninos
  const c = igual ? null : calcularCambio(r, adultos, ninos)
  const abrir = () => {
    setAdultos(r.adultos)
    setNinos(r.ninos)
    setAbierta(true)
  }
  return (
    <>
      <button type="button" className="ini-pill" onClick={abrir}>
        Cambiar pasajeros
      </button>
      {abierta ? (
        <Hoja titulo="Cambiar pasajeros" cerrar={() => setAbierta(false)}>
          <Contador de={r.ninos > 0 ? 'Adultos' : 'Personas'} nota={reservaste(r.adultos)} valor={adultos} minimo={r.adultos > 0 ? 1 : 0} maximo={r.adultos} alCambiar={setAdultos} />
          {r.ninos > 0 ? <Contador de="Niños" nota={reservaste(r.ninos)} valor={ninos} minimo={r.adultos > 0 ? 0 : 1} maximo={r.ninos} alCambiar={setNinos} /> : null}
          <dl className="des-c des-caja">
            <div>
              <dt>Nuevo total</dt>
              <dd>{dinero(c?.ok ? c.total : r.total, moneda)}</dd>
            </div>
            {c?.ok && c.devuelve > 0 ? (
              <div>
                <dt>{c.comoCredito ? 'Te queda como crédito' : 'Te devolvemos'}</dt>
                <dd>{dinero(c.devuelve, moneda)}</dd>
              </div>
            ) : null}
          </dl>
          {c?.ok && c.noDevuelve > 0 ? <p className="des-aviso cue-mal">Este negocio no devuelve los {dinero(c.noDevuelve, moneda)} que ya pagaste de más.</p> : null}
          {c && !c.ok ? (
            <p className="des-aviso cue-mal" role="alert">
              {c.error}
            </p>
          ) : null}
          <p className="ini-mut">Aquí solo puedes quitar personas. Para sumar, haz otra reserva.</p>
          <Button className="des-cta" loading={ocupado} disabled={ocupado || !c?.ok} onClick={() => hacer(() => cambiarPasajeros(reservaId, adultos, ninos), 'Reserva actualizada', () => setAbierta(false))}>
            Confirmar cambio
          </Button>
        </Hoja>
      ) : null}
    </>
  )
}
