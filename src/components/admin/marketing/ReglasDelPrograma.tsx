import { redirect } from 'next/navigation'
import { puedeSeccion } from '@/lib/auth/guards'
import { getPremiosPorCantidad } from '@/modules/admin/marketing/premios'
import { getGrowthAdminData } from '@/modules/growth/queries'
import { PremioPorCantidadNuevo } from './PremioPorCantidad'
import { CambiarRegla, pasoDeRegla, ProgramaNuevo, ReglasNuevas } from './Reglas'
import { RUTA_PROGRAMA } from './rutas'

/** «Reglas de recompensa»: la misma lista en `/admin/crecimiento` y en `/admin/crecimiento/recompensas`, que hoy son dos pantallas. */
export async function ReglasDelPrograma({ companyId, sp }: { companyId: string; sp: Record<string, string | undefined> }) {
  if (sp.ver === 'agregar') return <PremioPorCantidadNuevo />
  const [{ config, rules }, porCantidad, referidos, ruleta] = await Promise.all([getGrowthAdminData(companyId), getPremiosPorCantidad(companyId), puedeSeccion('referidos'), puedeSeccion('gamificacion')])
  if (sp.ver === 'programa') return <ProgramaNuevo c={config} puede={{ referidos, ruleta }} />
  if (sp.premio) {
    const p = porCantidad.find((x) => x.id === sp.premio)
    const paso = p && pasoDeRegla(sp.ver, p.activo)
    if (!p || !paso) redirect(RUTA_PROGRAMA)
    return <CambiarRegla tipo="cantidad" id={p.id} nombre={p.nombre} paso={paso} />
  }
  return <ReglasNuevas reglas={rules} porCantidad={porCantidad} estado={sp.estado === 'activa' || sp.estado === 'pausada' ? sp.estado : undefined} />
}
