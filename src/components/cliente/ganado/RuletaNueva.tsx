'use client'

import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { Titulo } from '@/components/cliente/descubrir/Titulo'
import { SIN_CONEXION, useAccion } from '@/components/cliente/membresias/usarAccion'
import { Button } from '@/components/ui/button'
import { giroHasta, pintaDelPremio } from '@/modules/cliente/ganado-nucleo'
import type { RuletaPremioPublico } from '@/modules/engagement/ruleta'
import { girarRuleta, type GiroResultado } from '@/modules/gamificacion/ruletaActions'

const VUELTAS = 5
const DURA_MS = 4700

export interface RuletaVista {
  readonly negocio: string
  readonly premios: readonly RuletaPremioPublico[]
  readonly costo: number
  readonly saldo: number
  readonly giros: readonly { readonly id: string; readonly premio: string; readonly cuando: string; readonly gano: boolean }[]
}

const n = (x: number) => x.toLocaleString('en-US')

/** «Ruleta de premios» de la demo. Quien decide el premio es el servidor: la rueda solo gira hasta donde él dice. */
export function RuletaNueva({ r }: { r: RuletaVista }) {
  const { router } = useAccion()
  const [giro, setGiro] = useState(0)
  const [girando, setGirando] = useState(false)
  const [sale, setSale] = useState<GiroResultado | null>(null)
  const [saldo, setSaldo] = useState(r.saldo)
  const reloj = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(reloj.current), [])

  const gajo = 360 / Math.max(r.premios.length, 1)
  const pintas = r.premios.map((p, i) => pintaDelPremio(p.color, i))
  const alcanza = saldo >= r.costo

  const girar = async () => {
    if (girando || !alcanza) return
    setGirando(true)
    setSale(null)
    const res = await girarRuleta().catch(() => null)
    if (!res?.ok) {
      toast.error(res?.error ?? SIN_CONEXION)
      setGirando(false)
      return
    }
    const quieta = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const cual = Math.max(r.premios.findIndex((p) => p.id === res.premioId), 0)
    setGiro((g) => giroHasta(g, cual, r.premios.length, quieta ? 0 : VUELTAS))
    reloj.current = setTimeout(
      () => {
        setSale(res)
        setSaldo(res.saldoRestante ?? saldo - r.costo)
        setGirando(false)
        router.refresh()
      },
      quieta ? 250 : DURA_MS,
    )
  }

  return (
    <div className="ini des mem-vio" data-sin-encabezado="ruleta">
      <Titulo texto="Ruleta de premios" volver="/cliente/menu/opciones" />
      <div className="des-pad gan-ruleta">
        {r.premios.length === 0 ? (
          <p>Aún no hay premios en la ruleta de {r.negocio}. Vuelve pronto.</p>
        ) : (
          <>
            <p>Premios de {r.negocio}</p>
            <div className="gan-rueda">
              <span className="gan-flecha" aria-hidden />
              <div className="gan-disco" aria-hidden style={{ background: `conic-gradient(${pintas.map((c, i) => `${c.fondo} ${i * gajo}deg ${(i + 1) * gajo}deg`).join(',')})`, transform: `rotate(${giro}deg)` }}>
                {r.premios.map((p, i) => (
                  <span key={p.id} style={{ transform: `rotate(${i * gajo + gajo / 2}deg)`, color: pintas[i].letra }}>
                    <b>{p.nombre}</b>
                  </span>
                ))}
              </div>
            </div>
            <ul className="sr-only">
              {r.premios.map((p) => (
                <li key={p.id}>{p.nombre}</li>
              ))}
            </ul>
            <div role="status" className="gan-sale">
              {sale ? (
                <p className="des-aviso des-amarillo">
                  {sale.gano ? `Ganaste ${sale.premioNombre}.` : `${sale.premioNombre}.`}
                  {sale.enWallet ? ' Ya está en «Mis beneficios».' : ''}
                </p>
              ) : null}
            </div>
            <Button className="des-cta env-seguir" loading={girando} disabled={girando || !alcanza} onClick={girar}>
              {girando ? 'Girando…' : alcanza ? 'Girar' : `Te faltan ${n(r.costo - saldo)} puntos`}
            </Button>
            <p>
              Cada giro cuesta {n(r.costo)} puntos. Tienes {n(saldo)}.
            </p>
          </>
        )}
        {r.giros.length > 0 ? (
          <section className="ped-qr mem-boleto gan-giros">
            <h2 className="des-sec">Tus últimos giros</h2>
            <ul>
              {r.giros.map((g) => (
                <li key={g.id} className="des-entre-filas">
                  <span className="ini-mut">{g.cuando}</span>
                  <b>{g.premio}</b>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </div>
  )
}
