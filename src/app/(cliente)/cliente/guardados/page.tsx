import { redirect } from 'next/navigation'
import { requireRole } from '@/lib/auth/guards'
import { TarjetaProducto } from '@/components/cliente/inicio-nuevo/Tarjeta'
import { Vacio } from '@/components/cliente/descubrir/ExplorarNuevo'
import { Titulo } from '@/components/cliente/descubrir/Titulo'
import { Vitrina } from '@/components/cliente/descubrir/Vitrina'
import { parecidosALoGuardado } from '@/modules/descubrir/datos'
import { preciosDePromociones } from '@/modules/descubrir/guardados'
import { promocionComoProducto } from '@/modules/descubrir/reglas'
import { redisenoEncendido } from '@/modules/rediseno/interruptor'
import { getPromocionesGuardadas } from '@/modules/social/queries'

export const dynamic = 'force-dynamic'

export const metadata = { title: 'Guardados' }

/** «Guardados» de la demo, con las promociones que la persona guardó con el corazón. Sin el diseño nuevo siguen en Promociones. */
export default async function GuardadosPage() {
  const user = await requireRole('CLIENTE')
  if (!(await redisenoEncendido(user.email))) redirect('/cliente/promociones')
  const guardadas = await getPromocionesGuardadas(user.metadata.dbUserId)
  const [precios, parecidos] = await Promise.all([
    preciosDePromociones(guardadas.map((p) => p.id)),
    parecidosALoGuardado([...new Set(guardadas.map((p) => p.company.slug))]),
  ])
  return (
    <div className="ini des" data-sin-encabezado="guardados">
      <Titulo texto="Guardados" volver="/cliente/menu" />
      {guardadas.length > 0 ? (
        <div className="ini-mas des-arriba">
          {guardadas.map((p) => (
            <TarjetaProducto key={p.id} p={promocionComoProducto(p, precios.get(p.id))} />
          ))}
        </div>
      ) : (
        <Vacio texto="No has guardado promociones" href="/cliente/promociones" accion="Ver promociones" />
      )}
      <Vitrina titulo="Parecidos a lo que guardaste" productos={parecidos} />
    </div>
  )
}
