import Link from 'next/link'
import { Check } from 'lucide-react'
import { Pantalla } from '@/components/cliente/cuenta/piezas'
import { Avatar } from '@/components/cliente/inicio-nuevo/TarjetaPortada'
import { Foto } from '@/components/cliente/inicio/Modulo'
import { landingUrlFor } from '@/lib/site'
import { rutaDePlan } from '@/modules/comercio/rutas'
import { ShareButton } from '@/components/public/ShareButton'
import { cadaCuanto, precioDePlan } from '@/modules/membresia/pantalla-nueva'
import { CambiarDePlan, UnirmeAlPlan, type TipoConPrecio } from './AccionesDePlan'
import { Caja } from './piezas'

export interface PlanVisto {
  readonly id: string
  readonly nombre: string
  readonly foto: string | null
  readonly trae: readonly string[]
  readonly condiciones: string | null
  readonly precio: number
  readonly moneda: string | null
  readonly vigenciaDias: number | null
  readonly negocio: { readonly nombre: string; readonly slug: string; readonly logo: string | null; readonly color: string | null }
}

/** Qué puede hacer esta persona con este plan. Lo decide la página, con las reglas de siempre. */
export type SituacionDelPlan =
  | { readonly tipo: 'elegir'; readonly renueva: boolean; readonly vehiculos: { readonly tipos: readonly TipoConPrecio[]; readonly mio: { id: string; etiqueta: string } | null } | null }
  | { readonly tipo: 'mio'; readonly membresiaId: string; readonly frase: string }
  | { readonly tipo: 'pagando'; readonly membresiaId: string; readonly plan: string; readonly enRevision: boolean }
  | { readonly tipo: 'mejora'; readonly membresiaId: string; readonly plan: string; readonly credito: number; readonly aPagar: number }
  | { readonly tipo: 'menor'; readonly plan: string }
  | { readonly tipo: 'cerrandose'; readonly membresiaId: string }

function Accion({ p, s }: { p: PlanVisto; s: SituacionDelPlan }) {
  const dinero = (n: number) => precioDePlan(n, p.moneda)
  switch (s.tipo) {
    case 'mio':
      return (
        <>
          <p className="des-aviso des-bien">Tienes este plan. {s.frase}.</p>
          <Link href={`/cliente/qr?id=${s.membresiaId}`} className="des-cta">
            Usar con mi QR
          </Link>
          <Link href={`/membresia/${s.membresiaId}`} className="des-cta des-claro">
            Ver detalle
          </Link>
        </>
      )
    case 'pagando':
      return (
        <>
          <p className="des-aviso des-amarillo">{s.enRevision ? `Estamos revisando tu pago de ${s.plan}.` : `Pediste cambiar a ${s.plan}. Falta completar el pago.`}</p>
          <Link href={`/membresia/${s.membresiaId}`} className="des-cta">
            {s.enRevision ? 'Ver tu pago' : 'Completar pago'}
          </Link>
        </>
      )
    case 'mejora':
      return (
        <>
          <Caja
            titulo="Mejorar tu plan"
            filas={[
              ['Hoy tienes', s.plan],
              s.credito > 0 ? ['Te devolvemos lo que no usaste', `-${dinero(s.credito)}`] : null,
              ['Pagas ahora', dinero(s.aPagar)],
            ]}
          />
          <CambiarDePlan membershipId={s.membresiaId} planId={p.id} />
        </>
      )
    case 'menor':
      return (
        <p className="des-aviso">
          Ya tienes {s.plan}, que incluye más. Para bajar de plan, escríbele a{' '}
          <Link href={`/cliente/empresas/${p.negocio.slug}`} className="ini-lnk">
            {p.negocio.nombre}
          </Link>
          .
        </p>
      )
    case 'cerrandose':
      return (
        <>
          <p className="des-aviso des-amarillo">Tu membresía acaba de vencer. En las próximas horas podrás renovarla aquí.</p>
          <Link href={`/membresia/${s.membresiaId}`} className="des-cta des-claro">
            Ver detalle
          </Link>
        </>
      )
    case 'elegir':
      return null
  }
}

/** La ficha de un plan de la demo («Membresía»): foto, negocio, precio, qué trae y un solo botón. */
export function PlanNuevo({ p, situacion }: { p: PlanVisto; situacion: SituacionDelPlan }) {
  const precio = { cada: cadaCuanto(p.vigenciaDias), moneda: p.moneda }
  return (
    <Pantalla clave="plan" titulo="Membresía" volver="/cliente/planes?todos=1">
      <div className="mem-plan">
        <Foto src={p.foto} nombre={p.nombre} sizes="(min-width: 64rem) 40rem, 100vw" className="des-foto" />
        <Link href={`/cliente/empresas/${p.negocio.slug}`} className="des-plan">
          <Avatar nombre={p.negocio.nombre} logo={p.negocio.logo} color={p.negocio.color} />
          <b>{p.negocio.nombre}</b>
        </Link>
        <h2>{p.nombre}</h2>
        {situacion.tipo === 'elegir' ? (
          <UnirmeAlPlan
            planId={p.id}
            precio={p.precio}
            moneda={precio.moneda}
            cada={precio.cada}
            verbo={situacion.renueva ? 'Renovar' : 'Unirme'}
            vehiculos={situacion.vehiculos}
          >
            <LoQueTrae p={p} />
          </UnirmeAlPlan>
        ) : (
          <>
            <p className="mem-precio">
              <b className="ini-pr">{precioDePlan(p.precio, p.moneda)}</b> {precio.cada}
            </p>
            <LoQueTrae p={p} />
            <Accion p={p} s={situacion} />
          </>
        )}
        <div className="mem-compartir-plan">
          <ShareButton title={`${p.nombre} de ${p.negocio.nombre}`} text={`Mira este plan de ${p.negocio.nombre} en MembeGo`} path={landingUrlFor(rutaDePlan('publico', p.id))} className="ini-lnk" label="Compartir plan" />
        </div>
      </div>
    </Pantalla>
  )
}

function LoQueTrae({ p }: { p: PlanVisto }) {
  return (
    <>
      <ul className="des-condiciones">
        {p.trae.map((b) => (
          <li key={b}>
            <Check aria-hidden />
            {b}
          </li>
        ))}
      </ul>
      <p className="ini-mut des-texto">Dura {p.vigenciaDias === 1 ? '1 día' : `${p.vigenciaDias ?? 30} días`}. Se renueva sola solamente si tú lo activas, y puedes cancelar cuando quieras.</p>
      {p.condiciones ? (
        <section className="mem-condiciones">
          <h3>Condiciones</h3>
          <p className="ini-mut des-texto">{p.condiciones}</p>
        </section>
      ) : null}
    </>
  )
}
