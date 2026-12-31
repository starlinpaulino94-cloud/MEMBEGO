'use client'

import Link from 'next/link'
import { useState } from 'react'
import { Pantalla } from '@/components/cliente/cuenta/piezas'
import { FotoProducto } from '@/components/cliente/inicio-nuevo/FotoProducto'
import { formulario, useAccion } from '@/components/cliente/membresias/usarAccion'
import { Button } from '@/components/ui/button'
import { reservarCita } from '@/modules/citas/actions'

export interface AgendaVista {
  readonly compraId: string
  readonly empresaId: string
  readonly titulo: string
  readonly negocio: string
  readonly imagen: string | null
  readonly dias: readonly { readonly ymd: string; readonly texto: string }[]
  readonly dia: string
  readonly horas: readonly { readonly hm: string; readonly texto: string }[]
  readonly sucursales: readonly { readonly id: string; readonly nombre: string }[]
}

/** «Agendar cita» de la demo: día, hora y confirmar. La cita es opcional: el beneficio ya es suyo. */
export function AgendarNuevo({ a, aqui, destino }: { a: AgendaVista; aqui: string; destino: string }) {
  const { ocupado, hacer, router } = useAccion()
  // La hora se guarda con su día: al cambiar de día no se queda elegida una hora que allí no existe.
  const [hora, setHora] = useState<{ dia: string; hm: string } | null>(null)
  const [sucursal, setSucursal] = useState(a.sucursales.length === 1 ? a.sucursales[0].id : '')
  const hm = hora?.dia === a.dia && a.horas.some((h) => h.hm === hora.hm) ? hora.hm : null
  const falta = a.sucursales.length > 1 && !sucursal

  const confirmar = (cuando: string) =>
    hacer(
      () => reservarCita({}, formulario({ empresaId: a.empresaId, compraId: a.compraId, fecha: a.dia, hora: cuando, sucursalId: sucursal })),
      // Si el negocio confirma a mano, la cita todavía no está confirmada: se dice lo que contesta el servidor.
      (r) => r.mensaje ?? 'Cita reservada',
      () => router.push(destino),
    )

  return (
    <Pantalla clave="agendar" titulo="Agendar cita" volver={destino}>
      <div className="des-c des-plan">
        <FotoProducto src={a.imagen} nombre={a.titulo} sizes="3.0625rem" className="des-mini" />
        <span className="des-x">
          <b>{a.titulo}</b>
          <span className="ini-mut">{a.negocio}</span>
        </span>
      </div>

      {a.sucursales.length > 1 ? (
        <>
          <h2 className="des-sec" id="gan-sucursal">
            Sucursal
          </h2>
          <div className="des-opciones" role="radiogroup" aria-labelledby="gan-sucursal">
            {a.sucursales.map((s) => (
              <label key={s.id} className="des-chip">
                <input type="radio" name="sucursal" className="sr-only" checked={s.id === sucursal} onChange={() => setSucursal(s.id)} />
                {s.nombre}
              </label>
            ))}
          </div>
        </>
      ) : null}

      <h2 className="des-sec">Día</h2>
      <nav className="des-chips" aria-label="Día">
        {a.dias.map((d) => (
          <Link key={d.ymd} href={`${aqui}${aqui.includes('?') ? '&' : '?'}dia=${d.ymd}`} replace scroll={false} className="des-chip" aria-current={d.ymd === a.dia ? 'page' : undefined}>
            {d.texto}
          </Link>
        ))}
      </nav>

      <h2 className="des-sec" id="gan-hora">
        Hora
      </h2>
      {a.horas.length > 0 ? (
        <div className="des-opciones" role="radiogroup" aria-labelledby="gan-hora">
          {a.horas.map((h) => (
            <label key={h.hm} className="des-chip">
              <input type="radio" name="hora" className="sr-only" checked={h.hm === hm} onChange={() => setHora({ dia: a.dia, hm: h.hm })} />
              {h.texto}
            </label>
          ))}
        </div>
      ) : (
        <p>Ese día ya no quedan horas. Elige otro.</p>
      )}

      <Button className="des-cta" loading={ocupado} disabled={!hm || falta || ocupado} onClick={() => hm && confirmar(hm)}>
        Confirmar cita
      </Button>
    </Pantalla>
  )
}
