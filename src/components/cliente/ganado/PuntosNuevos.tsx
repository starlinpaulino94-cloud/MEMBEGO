import Link from 'next/link'
import type { ReactNode } from 'react'
import { Lista, Pantalla } from '@/components/cliente/cuenta/piezas'
import { Vacio } from '@/components/cliente/descubrir/ExplorarNuevo'
import { Vitrina } from '@/components/cliente/descubrir/Vitrina'
import { Foto } from '@/components/cliente/inicio/Modulo'
import type { ProductoDelInicio } from '@/modules/home/inicio-nuevo'
import { CambiarPuntos, MiCodigo } from './AccionesDePuntos'

export interface Premio {
  readonly id: string
  readonly nombre: string
  readonly descripcion: string | null
  readonly puntos: number
  readonly alcanza: boolean
  /** Por qué no se puede pedir, cuando no es cosa de puntos: «Es solo para miembros.» */
  readonly motivo: string | null
}

interface CuentaDePuntos {
  readonly id: string
  readonly nombre: string
  readonly puntos: number
}

/** Puntos que se cambian por premios de un programa de Membego. */
export interface CuentaDePrograma extends CuentaDePuntos {
  readonly tipo: 'programa'
  readonly programa: string
  readonly negocio: string | null
  readonly notas: readonly string[]
  readonly premios: readonly Premio[]
  readonly movimientos: readonly { readonly texto: string; readonly cuando: string; readonly puntos: number }[]
}

/** Puntos que un negocio da por usarlo, con su nivel. Se gastan en su ruleta, si la tiene. */
export interface CuentaDeNegocio extends CuentaDePuntos {
  readonly tipo: 'negocio'
  readonly nivel: string
  readonly avance: number
  readonly falta: string | null
  readonly gastados: number
  readonly logros: readonly string[]
  readonly enlaces: readonly { readonly href: string; readonly titulo: string; readonly nota: null }[]
}

export interface MembresiaMembego {
  readonly id: string
  readonly plan: string
  readonly negocio: string
  readonly estado: string
  readonly activa: boolean
  readonly hasta: string | null
  readonly quedan: string | null
  readonly beneficios: readonly string[]
}

export interface InvitacionMembego {
  readonly programaId: string
  readonly titulo: string
  readonly texto: string
  readonly codigo: string | null
  readonly van: string | null
}

export type Cuenta = CuentaDePrograma | CuentaDeNegocio
const n = (x: number) => x.toLocaleString('en-US')

function Morada({ linea, puntos, children }: { linea: string; puntos: number; children?: ReactNode }) {
  return (
    <section className="gan-carne" data-testid="tarjeta-puntos">
      <span>{linea}</span>
      <b className="des-precio">
        <span data-testid="puntos-disponibles">{n(puntos)}</span> {puntos === 1 ? 'punto' : 'puntos'}
      </b>
      {children}
    </section>
  )
}

function DePrograma({ c }: { c: CuentaDePrograma }) {
  return (
    <>
      <Morada linea={[c.programa, c.negocio].filter(Boolean).join(', ')} puntos={c.puntos}>
        {c.notas.map((x) => (
          <span key={x} className="cue-chica">
            {x}
          </span>
        ))}
      </Morada>
      {c.premios.length > 0 ? (
        <>
          <h2 className="des-sec">Cámbialos por</h2>
          <ul className="cue-dos gan-rejilla">
            {c.premios.map((p) => (
              <li key={p.id} className="ini-p" data-testid="tarjeta-recompensa">
                <Foto src={null} nombre={p.nombre} sizes="10rem" className="ini-foto" />
                <span className="ini-n">{p.nombre}</span>
                <span className="ini-mut" data-testid="recompensa-puntos">
                  {n(p.puntos)} puntos
                </span>
                {p.descripcion ? <span className="ini-mut">{p.descripcion}</span> : null}
                {p.motivo ? <span className="ini-mut">{p.motivo}</span> : <CambiarPuntos premio={p.id} nombre={p.nombre} faltan={Math.max(p.puntos - c.puntos, 0)} alcanza={p.alcanza} />}
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p>Este programa todavía no tiene premios para cambiar.</p>
      )}
    </>
  )
}

function DeNegocio({ c }: { c: CuentaDeNegocio }) {
  return (
    <>
      <Morada linea={`Nivel ${c.nivel} en ${c.nombre}`} puntos={c.puntos}>
        <span className="ini-barra mem-barra">
          <i style={{ width: `${c.avance}%` }} />
        </span>
        <span className="cue-chica">{c.falta ?? 'Ya tienes el nivel más alto'}</span>
        {c.gastados > 0 ? <span className="cue-chica">Ya gastaste {n(c.gastados)}. Tu nivel no baja por gastarlos.</span> : null}
      </Morada>
      {c.enlaces.length > 0 ? <Lista filas={c.enlaces} /> : null}
      {c.logros.length > 0 ? (
        <>
          <h2 className="des-sec">Tus logros</h2>
          <ul className="des-opciones">
            {c.logros.map((l) => (
              <li key={l} className="des-chip">
                {l}
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </>
  )
}

/** «Mis puntos» de la demo. Los puntos de cada negocio son suyos: se ve una cuenta a la vez y nunca se suman. */
export function PuntosNuevos({
  cuentas,
  abierta,
  elegida,
  membresias,
  invitaciones,
  rebajados,
  verMembresias,
}: {
  cuentas: readonly { readonly id: string; readonly nombre: string }[]
  /** `abierta` es la ficha elegida arriba; `elegida`, sus puntos (`null` = no se pudieron leer). */
  abierta: string | null
  elegida: Cuenta | null
  membresias: readonly MembresiaMembego[]
  invitaciones: readonly InvitacionMembego[]
  rebajados: readonly ProductoDelInicio[]
  verMembresias: string
}) {
  return (
    <Pantalla clave="puntos" titulo="Mis puntos" volver="/cliente/menu/opciones" despues={<Vitrina titulo="Con descuento hoy" productos={rebajados} />}>
      {cuentas.length > 1 ? (
        <nav className="des-chips" aria-label="De qué negocio">
          {cuentas.map((c) => (
            <Link key={c.id} href={`/cliente/fidelizacion?de=${encodeURIComponent(c.id)}`} replace scroll={false} className="des-chip" aria-current={c.id === abierta ? 'page' : undefined}>
              {c.nombre}
            </Link>
          ))}
        </nav>
      ) : null}
      {abierta !== null && elegida === null ? <p>No pudimos leer tus puntos. Vuelve a abrir esta pantalla.</p> : elegida === null ? <Vacio texto="Todavía no tienes puntos" href="/cliente/explorar" accion="Buscar negocios" /> : elegida.tipo === 'programa' ? <DePrograma c={elegida} /> : <DeNegocio c={elegida} />}

      {elegida?.tipo === 'programa' && elegida.movimientos.length > 0 ? (
        <>
          <h2 className="des-sec">Movimientos</h2>
          <ul className="des-c des-interruptores">
            {elegida.movimientos.map((m, i) => (
              <li key={i}>
                <span className="des-x">
                  {m.texto}
                  <span className="ini-mut">{m.cuando}</span>
                </span>
                <b data-suma={m.puntos > 0 ? '' : undefined}>
                  {m.puntos > 0 ? '+' : ''}
                  {n(m.puntos)}
                </b>
              </li>
            ))}
          </ul>
        </>
      ) : null}

      {invitaciones.map((i) => (
        <section key={i.programaId} className="des-c des-caja" data-testid="tarjeta-invitacion">
          <h2 className="des-sec">{i.titulo}</h2>
          <p>{i.texto}</p>
          <MiCodigo programa={i.programaId} codigo={i.codigo} />
          {i.van ? <p className="ini-mut des-texto">{i.van}</p> : null}
        </section>
      ))}

      {membresias.length > 0 ? <h2 className="des-sec">Tus membresías de Membego</h2> : null}
      {membresias.map((m) => (
        <article key={m.id} className="des-c gan-fila" data-testid="tarjeta-membresia">
          <span className="des-x">
            <b>{m.plan}</b>
            <span className="ini-mut">{m.negocio}</span>
            <span className="ped-estado" data-tono={m.activa ? 'bien' : undefined} data-testid="estado-membresia">
              {m.estado}
            </span>
            {m.hasta ? <span className="gan-nota" data-testid="membresia-hasta">{m.activa ? `Vence el ${m.hasta}` : `Hasta el ${m.hasta}`}</span> : null}
            {m.quedan ? <span className="gan-nota" data-testid="membresia-dias">{m.quedan}</span> : null}
            {m.beneficios.length > 0 ? (
              <ul className="gan-nota" data-testid="membresia-beneficios">
                {m.beneficios.map((b) => (
                  <li key={b}>{b}</li>
                ))}
              </ul>
            ) : null}
          </span>
        </article>
      ))}
      <Lista filas={[{ href: verMembresias, titulo: 'Ver las membresías de Membego', nota: null }]} />
    </Pantalla>
  )
}
