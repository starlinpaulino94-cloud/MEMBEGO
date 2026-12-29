'use client'

import { useEffect, useState } from 'react'
import { Globe, Heart, KeyRound, Loader2, Search, UserCheck, X } from 'lucide-react'
import { FormSection } from '@/components/ui/form-section'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { buscarPersonasParaPromocion, contarAudienciaDePromocion } from '@/modules/admin/audienciaActions'
import {
  ETIQUETA_GRUPO,
  GRUPOS_FIJOS,
  type GrupoFijo,
  type OpcionesDeAudiencia,
  type PersonaElegida,
} from '@/modules/promociones/audiencia-def'

/**
 * QUIÉN VE LA PROMOCIÓN. Cuatro opciones a la vista (son radios de verdad) y, solo en «Exclusiva», los grupos y las
 * personas. El estado vive en el formulario para no perderse si el envío falla.
 */

export interface AudienciaEnPantalla {
  activos: boolean
  planIds: string[]
  grupos: GrupoFijo[]
  personas: PersonaElegida[]
}

export const AUDIENCIA_NADIE: AudienciaEnPantalla = { activos: false, planIds: [], grupos: [], personas: [] }

const OPCIONES = [
  { valor: 'publica', icono: Globe, titulo: 'Pública', texto: 'Cualquiera la ve, también en el Marketplace.' },
  { valor: 'privada', icono: Heart, titulo: 'Privada', texto: 'Solo quienes siguen tu negocio, con o sin membresía.' },
  { valor: 'exclusiva', icono: UserCheck, titulo: 'Exclusiva', texto: 'Solo las personas o grupos que tú elijas.' },
  { valor: 'desbloqueo', icono: KeyRound, titulo: 'Por desbloqueo', texto: 'La ven quienes la desbloquean.' },
] as const

function Casilla({ marcada, alCambiar, titulo, detalle, personas }: { marcada: boolean; alCambiar: () => void; titulo: string; detalle?: string; personas: number }) {
  return (
    <label className={cn('flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 text-sm', marcada ? 'border-primary bg-primary/10' : 'border-border')}>
      <input type="checkbox" className="size-4 shrink-0 accent-primary" checked={marcada} onChange={alCambiar} />
      <span className="min-w-0 flex-1">
        {titulo}
        {detalle && <span className="block text-caption text-muted-foreground">{detalle}</span>}
      </span>
      <span className="shrink-0 text-muted-foreground">
        {personas} {personas === 1 ? 'persona' : 'personas'}
      </span>
    </label>
  )
}

export function QuienLaVe({
  visibilidad,
  onVisibilidad,
  audiencia = AUDIENCIA_NADIE,
  onAudiencia,
  opciones,
  companyId,
  promocionId,
  error,
  errorVisibilidad,
  cosa = 'promoción',
  soloOpciones,
  buscar = buscarPersonasParaPromocion,
  contar = contarAudienciaDePromocion,
}: {
  visibilidad: string
  onVisibilidad?: (v: string) => void
  audiencia?: AudienciaEnPantalla
  onAudiencia?: (a: AudienciaEnPantalla) => void
  opciones?: OpcionesDeAudiencia | null
  companyId: string | null
  promocionId: string | null
  error?: string
  errorVisibilidad?: string
  /** Cómo se llama lo que se está creando («promoción» u «oferta»; las dos son femeninas). */
  cosa?: 'promoción' | 'oferta'
  /** Las opciones que existen para esto. Sin indicar, las cuatro. */
  soloOpciones?: readonly (typeof OPCIONES)[number]['valor'][]
  buscar?: (companyId: string | null, termino: string) => Promise<PersonaElegida[]>
  contar?: (datos: FormData) => Promise<number>
}) {
  const exclusiva = visibilidad === 'exclusiva'
  const cambiar = (parte: Partial<AudienciaEnPantalla>) => onAudiencia?.({ ...audiencia, ...parte })
  const alternar = <T,>(lista: T[], x: T) => (lista.includes(x) ? lista.filter((y) => y !== x) : [...lista, x])

  const [termino, setTermino] = useState('')
  const [hallados, setHallados] = useState<{ de: string; filas: PersonaElegida[] } | null>(null)
  useEffect(() => {
    const t = termino.trim()
    if (t.length < 2) return
    const espera = setTimeout(() => {
      buscar(companyId, t)
        .then((filas) => setHallados({ de: t, filas }))
        .catch(() => setHallados({ de: t, filas: [] }))
    }, 300)
    return () => clearTimeout(espera)
  }, [termino, companyId, buscar])

  // «La verán N»: se cuenta en el servidor, porque una persona puede estar en varios grupos.
  const elegido = JSON.stringify([audiencia.activos, audiencia.planIds, audiencia.grupos, audiencia.personas.map((p) => p.id)])
  const nadie = !audiencia.activos && !audiencia.planIds.length && !audiencia.grupos.length && !audiencia.personas.length
  const [cuenta, setCuenta] = useState<{ de: string; n: number } | null>(null)
  useEffect(() => {
    if (!exclusiva || nadie) return
    const [activos, planIds, grupos, clienteIds] = JSON.parse(elegido) as [boolean, string[], string[], string[]]
    const f = new FormData()
    if (companyId) f.set('companyId', companyId)
    if (promocionId) f.set('id', promocionId)
    if (activos) f.set('audienciaActivos', 'true')
    planIds.forEach((x) => f.append('audienciaPlan', x))
    grupos.forEach((x) => f.append('audienciaGrupo', x))
    clienteIds.forEach((x) => f.append('audienciaCliente', x))
    let vigente = true
    contar(f)
      .then((n) => vigente && setCuenta({ de: elegido, n }))
      .catch(() => vigente && setCuenta(null))
    return () => {
      vigente = false
    }
  }, [elegido, exclusiva, nadie, companyId, promocionId, contar])

  const resultados = hallados && hallados.de === termino.trim() ? hallados.filas.filter((p) => !audiencia.personas.some((x) => x.id === p.id)) : null

  return (
    <FormSection title="Quién la ve" description={`Elige a quién va dirigida esta ${cosa}.`}>
      {errorVisibilidad && (
        <p role="alert" className="text-caption text-destructive">
          {errorVisibilidad}
        </p>
      )}
      <div role="radiogroup" aria-label="Quién la ve" className="grid gap-3 sm:grid-cols-2">
        {OPCIONES.filter((o) => !soloOpciones || soloOpciones.includes(o.valor)).map((o) => (
          <label
            key={o.valor}
            className={cn('block cursor-pointer rounded-xl border p-4', visibilidad === o.valor ? 'border-primary bg-primary/10' : 'border-border')}
          >
            <input type="radio" name="visibilidad" value={o.valor} checked={visibilidad === o.valor} onChange={() => onVisibilidad?.(o.valor)} className="peer sr-only" />
            <span className="flex items-center gap-2 font-semibold text-foreground peer-focus-visible:underline">
              <o.icono className="size-4 text-primary" aria-hidden /> {o.titulo}
            </span>
            <span className="mt-1 block text-caption text-muted-foreground">{o.texto}</span>
          </label>
        ))}
      </div>

      {exclusiva && (
        <div className="space-y-5 rounded-xl border border-border p-4">
          {/* Lo que viaja al servidor. */}
          {audiencia.activos && <input type="hidden" name="audienciaActivos" value="true" />}
          {audiencia.planIds.map((x) => <input key={x} type="hidden" name="audienciaPlan" value={x} />)}
          {audiencia.grupos.map((x) => <input key={x} type="hidden" name="audienciaGrupo" value={x} />)}
          {audiencia.personas.map((p) => <input key={p.id} type="hidden" name="audienciaCliente" value={p.id} />)}

          {opciones && (
            <fieldset className="space-y-2">
              <legend className="mb-2 font-medium text-foreground">Grupos</legend>
              <Casilla titulo="Con membresía activa" detalle="Se actualiza solo" personas={opciones.activos} marcada={audiencia.activos} alCambiar={() => cambiar({ activos: !audiencia.activos })} />
              {opciones.planes.map((p) => (
                <Casilla key={p.id} titulo={`Del plan «${p.nombre}»`} detalle="Se actualiza solo" personas={p.personas} marcada={audiencia.planIds.includes(p.id)} alCambiar={() => cambiar({ planIds: alternar(audiencia.planIds, p.id) })} />
              ))}
              {GRUPOS_FIJOS.map((g) => (
                <Casilla key={g} titulo={ETIQUETA_GRUPO[g]} detalle="Se fija al enviarla" personas={opciones.grupos[g]} marcada={audiencia.grupos.includes(g)} alCambiar={() => cambiar({ grupos: alternar(audiencia.grupos, g) })} />
              ))}
            </fieldset>
          )}

          <div>
            <label htmlFor="buscarPersona" className="font-medium text-foreground">
              Personas
            </label>
            <div className="relative mt-2">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input
                id="buscarPersona"
                type="search"
                autoComplete="off"
                className="pl-9"
                value={termino}
                onChange={(e) => setTermino(e.target.value)}
                // Enter aquí busca; no publica la promoción a medias.
                onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
                placeholder="Busca por nombre, teléfono o correo"
              />
            </div>
            {termino.trim().length >= 2 && (
              <ul className="mt-2 overflow-hidden rounded-lg border border-border" aria-live="polite">
                {resultados === null ? (
                  <li className="flex items-center gap-2 px-3 py-2 text-caption text-muted-foreground">
                    <Loader2 className="size-3.5 animate-spin" aria-hidden /> Buscando…
                  </li>
                ) : resultados.length === 0 ? (
                  <li className="px-3 py-2 text-caption text-muted-foreground">Nadie con ese dato entre quienes siguen tu negocio.</li>
                ) : (
                  resultados.map((p) => (
                    <li key={p.id}>
                      <Button
                        type="button"
                        variant="ghost"
                        className="h-auto w-full flex-col items-start gap-0 px-3 py-2"
                        onClick={() => {
                          cambiar({ personas: [...audiencia.personas, p] })
                          setTermino('')
                        }}
                      >
                        <span className="font-medium text-foreground">{p.nombre}</span>
                        <span className="max-w-full truncate text-caption text-muted-foreground">{p.dato}</span>
                      </Button>
                    </li>
                  ))
                )}
              </ul>
            )}
            <ul className="mt-2 space-y-2">
              {audiencia.personas.map((p) => (
                <li key={p.id} className="flex items-center gap-3 rounded-lg bg-muted/40 px-3 py-2 text-sm">
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium text-foreground">{p.nombre}</span>
                    <span className="block truncate text-caption text-muted-foreground">{p.dato}</span>
                  </span>
                  <Button type="button" variant="ghost" size="icon" aria-label={`Quitar a ${p.nombre}`} onClick={() => cambiar({ personas: audiencia.personas.filter((x) => x.id !== p.id) })}>
                    <X className="size-4 text-muted-foreground" aria-hidden />
                  </Button>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-caption text-muted-foreground">Solo aparecen personas que siguen tu negocio.</p>
          </div>

          {error ? (
            <p role="alert" className="rounded-lg bg-destructive/10 px-4 py-3 text-sm font-semibold text-destructive">
              {error}
            </p>
          ) : (
            <p className="rounded-lg bg-success/15 px-4 py-3 text-sm font-semibold text-success" aria-live="polite">
              {nadie
                ? 'Elige al menos una persona o un grupo.'
                : cuenta?.de === elegido
                  ? `La ${cuenta.n === 1 ? 'verá 1 persona' : `verán ${cuenta.n} personas`}. Les llegará un aviso al publicarla. Nadie más sabrá que existe.`
                  : 'Contando…'}
            </p>
          )}
        </div>
      )}
    </FormSection>
  )
}
