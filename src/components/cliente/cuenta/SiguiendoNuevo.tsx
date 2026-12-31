'use client'

import Link from 'next/link'
import { useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { Vacio } from '@/components/cliente/descubrir/ExplorarNuevo'
import { Vitrina } from '@/components/cliente/descubrir/Vitrina'
import { Avatar } from '@/components/cliente/inicio-nuevo/TarjetaPortada'
import type { ProductoDelInicio } from '@/modules/home/inicio-nuevo'
import { toggleSeguirEmpresa } from '@/modules/social/actions'
import { Pantalla } from './piezas'

export interface TiendaQueSigo {
  readonly id: string
  readonly nombre: string
  readonly slug: string
  readonly ciudad: string | null
  readonly logo: string | null
  readonly color: string | null
}

function Tienda({ t }: { t: TiendaQueSigo }) {
  const router = useRouter()
  const [ocupado, empezar] = useTransition()
  const dejar = () =>
    empezar(async () => {
      const r = await toggleSeguirEmpresa(t.id).catch(() => ({ error: 'No se pudo completar. Revisa tu conexión.' }))
      if (r.error) toast.error(r.error)
      else toast.success(`Ya no sigues a ${t.nombre}`)
      router.refresh()
    })
  return (
    <li>
      <div className="des-c des-plan">
        <Link href={`/cliente/empresas/${t.slug}`} className="des-x des-plan">
          <Avatar nombre={t.nombre} logo={t.logo} color={t.color} />
          <span className="des-x">
            <b>{t.nombre}</b>
            {t.ciudad ? <span className="ini-mut">{t.ciudad}</span> : null}
          </span>
        </Link>
        <button type="button" className="ini-pill des-claro" disabled={ocupado} onClick={dejar} aria-label={`Dejar de seguir a ${t.nombre}`}>
          Dejar
        </button>
      </div>
    </li>
  )
}

export function SiguiendoNuevo({ tiendas, productos }: { tiendas: readonly TiendaQueSigo[]; productos: readonly ProductoDelInicio[] }) {
  return (
    <Pantalla clave="siguiendo" titulo="Tiendas que sigo" volver="/cliente/menu/opciones" despues={<Vitrina titulo="De las tiendas que sigues" productos={productos} />}>
      {tiendas.length > 0 ? (
        <ul className="des-lista-c">
          {tiendas.map((t) => (
            <Tienda key={t.id} t={t} />
          ))}
        </ul>
      ) : (
        <Vacio texto="No sigues ninguna tienda" href="/cliente/explorar?ver=negocios" accion="Ver tiendas" />
      )}
    </Pantalla>
  )
}
