import { puedeFuncion, puedeSeccion } from '@/lib/auth/guards'
import { leerPaginacion } from '@/lib/paginacion'
import { texto } from '@/modules/admin/diario/nucleo'
import { getCampanas, getGrupos } from '@/modules/admin/marketing/campanas'
import { POR_PAGINA } from '../diario/piezas'
import { FormularioDeGrupo, type CampanaQueAgrupa } from './CampanasQueAgrupan'
import { CampanasNuevas } from './Campanas'

/** Lee lo que toca y lo pinta. Las dos direcciones de campañas enseñan lo mismo; cada quien ve las que su permiso alcanza. */
export async function ListaDeCampanas({ ruta, companyId, sp }: { ruta: string; companyId: string; sp: Record<string, string | undefined> }) {
  const filtros = { q: texto(sp.q) || undefined, estado: texto(sp.estado) || undefined, canal: texto(sp.canal) || undefined }
  const [envios, grupos] = await Promise.all([puedeSeccion('audiencia'), puedeSeccion('campanas')])
  const filas = await getCampanas(companyId, filtros, { envios, grupos }).catch((e) => {
    console.error('[admin-campanas] diseño nuevo', e)
    return null
  })
  return <CampanasNuevas ruta={ruta} filas={filas} filtros={filtros} paginacion={leerPaginacion(sp, POR_PAGINA)} puede={{ envios, agrupar: grupos }} />
}

export async function PantallaDeGrupos({ companyId, c }: { companyId: string; c?: CampanaQueAgrupa }) {
  const [grupos, crear, editar, eliminar] = await Promise.all([
    getGrupos(companyId).catch((e) => {
      console.error('[admin-campanas] grupos', e)
      return null
    }),
    puedeFuncion('campanas', 'crear'),
    puedeFuncion('campanas', 'editar'),
    puedeFuncion('campanas', 'eliminar'),
  ])
  return <FormularioDeGrupo c={c} grupos={grupos} puede={{ crear, editar, eliminar }} />
}
