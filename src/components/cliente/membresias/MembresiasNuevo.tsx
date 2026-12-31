import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { Pantalla } from '@/components/cliente/cuenta/piezas'
import { Vitrina } from '@/components/cliente/descubrir/Vitrina'
import { Avatar } from '@/components/cliente/inicio-nuevo/TarjetaPortada'
import { Foto } from '@/components/cliente/inicio/Modulo'
import type { ProductoDelInicio } from '@/modules/home/inicio-nuevo'
import type { MembresiaMia } from '@/modules/membresia/mis-membresias-nuevo'
import { fechaCorta, notaDePago } from '@/modules/membresia/pantalla-nueva'
import { Disponibles, TarjetaDePlan, type PlanDeTarjeta } from './piezas'

function Fila({ m }: { m: MembresiaMia }) {
  const activa = m.grupo === 'activa'
  const nota = activa ? (m.vence ? `, ${m.noSeRenueva ? 'termina' : 'vence'} el ${fechaCorta(m.vence)}` : '') : ''
  return (
    <section className="des-c" aria-label={`${m.plan} de ${m.negocio.nombre}`}>
      <Link href={`/membresia/${m.id}`} className="des-plan">
        <Avatar nombre={m.negocio.nombre} logo={m.negocio.logo} color={m.negocio.color} />
        <span className="des-x">
          <b>{m.negocio.nombre}</b>
          <span className="ini-mut">
            {m.plan}
            {nota}
          </span>
        </span>
        <ChevronRight className="des-flecha" aria-hidden />
      </Link>
      {activa ? <Disponibles usos={m.usos} /> : <p className="mem-usos">{notaDePago(m.estado)}.</p>}
      <div className="cue-dos">
        {activa ? (
          <>
            <Link href={`/cliente/qr?id=${m.id}`} className="ini-pill">
              Usar
            </Link>
            <Link href={`/membresia/${m.id}`} className="ini-pill des-claro">
              Ver detalle
            </Link>
          </>
        ) : (
          <Link href={`/membresia/${m.id}`} className="ini-pill">
            {m.estado === 'PENDIENTE_PAGO' ? 'Ver tu pago' : 'Completar pago'}
          </Link>
        )}
      </div>
    </section>
  )
}

/** «Membresías» de la demo: las activas, las vencidas con «Renovar» y los planes disponibles. */
export function MembresiasNuevo({ membresias, disponibles, paraMiembros }: { membresias: readonly MembresiaMia[] | null; disponibles: readonly PlanDeTarjeta[]; paraMiembros: readonly ProductoDelInicio[] }) {
  const mias = (membresias ?? []).filter((m) => m.grupo === 'activa' || m.grupo === 'pendiente')
  const pasadas = (membresias ?? []).filter((m) => m.grupo === 'vencida' || m.grupo === 'fuera')
  return (
    <Pantalla clave="membresias" titulo="Membresías" volver="/cliente/menu" despues={<Vitrina titulo="Pagas menos por ser miembro" productos={paraMiembros} />}>
      {membresias === null ? <p className="des-aviso des-amarillo">No pudimos cargar tus membresías. Vuelve a abrir esta pantalla en un momento.</p> : null}
      {mias.map((m) => (
        <Fila key={m.id} m={m} />
      ))}
      {membresias && mias.length === 0 ? <p>No tienes ninguna todavía.</p> : null}

      {pasadas.length > 0 ? (
        <>
          <h2 className="des-sec">Vencidas</h2>
          {pasadas.map((m) => (
            <section key={m.id} className="des-c des-plan" aria-label={`${m.plan} de ${m.negocio.nombre}`}>
              <Link href={`/membresia/${m.id}`} className="des-x des-plan">
                <Foto src={m.foto} nombre={m.plan} sizes="3.125rem" className="des-mini" />
                <span className="des-x">
                  <b>{m.plan}</b>
                  <span className="ini-mut">
                    {m.negocio.nombre}
                    {m.vence ? `, ${m.vence > new Date() ? 'cancelada' : `venció el ${fechaCorta(m.vence)}`}` : ', cancelada'}
                  </span>
                </span>
              </Link>
              <Link href={`/cliente/planes/${m.planId}`} className="ini-pill des-claro" aria-label={`Renovar ${m.plan}`}>
                Renovar
              </Link>
            </section>
          ))}
        </>
      ) : null}

      {disponibles.length > 0 ? (
        <>
          <div className="des-entre-filas">
            <h2 className="des-sec">Disponibles</h2>
            <Link href="/cliente/planes?todos=1" className="ini-lnk">
              Ver planes
            </Link>
          </div>
          {disponibles.map((p) => (
            <TarjetaDePlan key={p.id} p={p} />
          ))}
        </>
      ) : null}
    </Pantalla>
  )
}
