'use client'

import { useEffect, useRef, useState } from 'react'
import { Campo } from '@/components/cliente/cuenta/piezas'
import { SIN_CONEXION } from '@/components/cliente/membresias/usarAccion'
import { contactoValido } from '@/modules/cliente/ganado-nucleo'
import { buscarDestinatario, type DestinatarioResultado } from '@/modules/regalos/actions'

/** Quien recibe: alguien con cuenta en ese negocio o, si el regalo lo admite, un teléfono o correo que lo reclama al registrarse. */
export type Recibe = { readonly destinatarioId: string } | { readonly destinatarioContacto: string }

/** Se busca cuando la persona deja de escribir: el servidor admite pocas búsquedas por minuto. */
const ESPERA_MS = 800
const MINIMO = 4
const nombreCompleto = (d: DestinatarioResultado) => [d.nombre, d.codigo ? `@${d.codigo}` : d.telefonoMask].filter(Boolean).join(', ')

/** «Para quién» de la demo: un solo campo que encuentra a la persona mientras se escribe. */
export function ParaQuien({ sinCuenta, alCambiar }: { sinCuenta: boolean; alCambiar: (r: Recibe | null) => void }) {
  const [texto, setTexto] = useState('')
  const [visto, setVisto] = useState<{ de: string; hay: readonly DestinatarioResultado[]; error?: string } | null>(null)
  const [elegido, setElegido] = useState<string | null>(null)
  const avisar = useRef(alCambiar)
  useEffect(() => {
    avisar.current = alCambiar
  })

  const buscado = texto.trim()
  const listo = visto?.de === buscado ? visto : null
  const persona = listo?.hay.find((d) => d.clienteId === elegido) ?? (listo?.hay.length === 1 ? listo.hay[0] : null)
  const contacto = listo && !listo.error && listo.hay.length === 0 && sinCuenta && contactoValido(buscado) ? buscado : null

  useEffect(() => {
    if (buscado.length < MINIMO) return
    let vigente = true
    const reloj = setTimeout(async () => {
      const r = await buscarDestinatario(buscado).catch(() => ({ error: SIN_CONEXION, resultados: undefined }))
      if (vigente) setVisto({ de: buscado, hay: r.resultados ?? [], error: r.error })
    }, ESPERA_MS)
    return () => {
      vigente = false
      clearTimeout(reloj)
    }
  }, [buscado])

  const destinatarioId = persona?.clienteId ?? null
  useEffect(() => {
    avisar.current(destinatarioId ? { destinatarioId } : contacto ? { destinatarioContacto: contacto } : null)
  }, [destinatarioId, contacto])

  return (
    <>
      <Campo etiqueta="Nombre, número Membego, teléfono o correo">
        <input value={texto} onChange={(e) => setTexto(e.target.value)} autoComplete="off" autoCapitalize="none" maxLength={120} />
      </Campo>
      <div className="gan-quien" aria-live="polite">
        {listo?.error ? <p className="des-aviso des-amarillo">{listo.error}</p> : null}
        {listo && listo.hay.length > 1 ? (
          <fieldset className="des-opciones">
            <legend className="sr-only">¿Cuál de estas personas?</legend>
            {listo.hay.map((d) => (
              <label key={d.clienteId} className="des-chip">
                <input type="radio" name="quien" className="sr-only" checked={d.clienteId === elegido} onChange={() => setElegido(d.clienteId)} />
                {nombreCompleto(d)}
              </label>
            ))}
          </fieldset>
        ) : null}
        {persona ? <p className="des-aviso des-bien">Es {nombreCompleto(persona)}.</p> : null}
        {contacto ? <p className="ini-mut des-texto">Si no tiene cuenta, el regalo le espera hasta que se registre.</p> : null}
        {listo && !listo.error && listo.hay.length === 0 && !contacto ? (
          <p className="des-aviso des-amarillo">{sinCuenta ? 'No lo encontramos. Escribe su teléfono o correo completo.' : 'No lo encontramos en este negocio. Tiene que tener cuenta aquí para recibirlo.'}</p>
        ) : null}
      </div>
    </>
  )
}
