import { redirect } from 'next/navigation'
import { requireRole } from '@/lib/auth/guards'
import { TarjetaProducto } from '@/components/cliente/inicio-nuevo/Tarjeta'
import { Vacio } from '@/components/cliente/descubrir/ExplorarNuevo'
import { Titulo } from '@/components/cliente/descubrir/Titulo'
import { Vitrina } from '@/components/cliente/descubrir/Vitrina'
import { parecidosALoGuardado } from '@/modules/descubrir/datos'
import { misGuardados } from '@/modules/descubrir/guardados'
import { redisenoEncendido } from '@/modules/rediseno/interruptor'

export const dynamic = 'force-dynamic'

export const metadata = { title: 'Guardados' }

/** «Guardados» de la demo: productos, servicios, excursiones y promociones que la persona marcó con el corazón. Sin el diseño nuevo, las promociones siguen en Promociones. */
export default async function GuardadosPage() {
  const user = await requireRole('CLIENTE')
  if (!(await redisenoEncendido(user.email))) redirect('/cliente/promociones')
  const guardados = user.metadata.dbUserId ? await misGuardados(user.metadata.dbUserId) : []
  const parecidos = await parecidosALoGuardado(guardados)
  return (
    <div className="ini des" data-sin-encabezado="guardados">
      <Titulo texto="Guardados" volver="/cliente/menu" />
      {guardados.length > 0 ? (
        <div className="ini-mas des-arriba" data-testid="guardados">
          {guardados.map((p) => (
            <TarjetaProducto key={p.id} p={p} />
          ))}
        </div>
      ) : (
        <Vacio texto="No has guardado productos" href="/cliente/inicio" accion="Ver productos" />
      )}
      <Vitrina titulo="Parecidos a lo que guardaste" productos={parecidos} />
    </div>
  )
}
