'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { Check, ChevronRight, Loader2, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { Avatar } from '@/components/cliente/inicio-nuevo/TarjetaPortada'
import { lineaDeNegocio } from '@/modules/descubrir/reglas'
import { toggleSeguirEmpresa } from '@/modules/social/actions'
import { avisoAlSeguir } from '@/modules/social/aviso'

export interface NegocioDeLista {
  readonly id: string
  readonly name: string
  readonly slug: string
  readonly logoUrl: string | null
  readonly colorPrimario?: string | null
  readonly ciudad: string | null
  readonly averageRating?: number | null
}

/** Las filas de negocios de la demo, con el botón de seguir que la app ya tenía. */
export function NegociosLista({ negocios, seguidasIds }: { negocios: readonly NegocioDeLista[]; seguidasIds: readonly string[] }) {
  const router = useRouter()
  const [seguidas, setSeguidas] = useState<ReadonlySet<string>>(new Set(seguidasIds))
  const [enCurso, setEnCurso] = useState<string | null>(null)
  const [, iniciar] = useTransition()

  const alternar = (n: NegocioDeLista) => {
    setEnCurso(n.id)
    iniciar(async () => {
      const res = await toggleSeguirEmpresa(n.id)
      setEnCurso(null)
      if (res.error) {
        toast.error(res.error)
        return
      }
      setSeguidas((antes) => {
        const despues = new Set(antes)
        if (res.following) despues.add(n.id)
        else despues.delete(n.id)
        return despues
      })
      toast.success(res.following ? `Ahora sigues a ${n.name}. Recibirás sus promociones y novedades.` : `Dejaste de seguir ${n.name}.`)
      router.refresh()
    })
  }

  return (
    <>
      <p className="ini-mut des-nota">{avisoAlSeguir()}</p>
      <ul className="des-lista">
        {negocios.map((n) => {
          const siguiendo = seguidas.has(n.id)
          return (
            <li key={n.id} className="des-li">
              <Link href={`/cliente/empresas/${n.slug}`}>
                <Avatar nombre={n.name} logo={n.logoUrl} color={n.colorPrimario} />
                <span className="min-w-0 flex-1">
                  <b>{n.name}</b>
                  <span className="ini-mut">{lineaDeNegocio(n.averageRating, n.ciudad) || 'Ver la tienda'}</span>
                </span>
                <ChevronRight className="size-4 shrink-0" aria-hidden />
              </Link>
              <button
                type="button"
                className="des-ico des-seguir"
                onClick={() => alternar(n)}
                disabled={enCurso === n.id}
                aria-label={siguiendo ? `Dejar de seguir a ${n.name}` : `Seguir a ${n.name}`}
              >
                {enCurso === n.id ? <Loader2 className="animate-spin" aria-hidden /> : siguiendo ? <Check aria-hidden /> : <Plus aria-hidden />}
              </button>
            </li>
          )
        })}
      </ul>
    </>
  )
}
