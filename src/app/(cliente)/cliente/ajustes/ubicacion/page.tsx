import { redirect } from 'next/navigation'
import { UbicacionNueva, type Punto } from '@/components/cliente/cuenta/UbicacionNueva'
import { requireRole } from '@/lib/auth/guards'
import { zonaEnTexto } from '@/modules/cliente/cuenta-nucleo'
import { listarCiudadesDeRegion, listarPaisesOperativos, listarRegionesDePais } from '@/modules/geo/catalogo/actions'
import { LocationService } from '@/modules/geo/ubicaciones/service'
import { redisenoEncendido } from '@/modules/rediseno/interruptor'

export const dynamic = 'force-dynamic'

export const metadata = { title: 'Mi ubicación' }

/** «Mi ubicación» de la demo. Sin el diseño nuevo, está dentro de Configuración. */
export default async function UbicacionPage() {
  const user = await requireRole('CLIENTE')
  if (!(await redisenoEncendido(user.email))) redirect('/cliente/ajustes')
  const [paises, mia] = await Promise.all([
    listarPaisesOperativos().catch(() => []),
    user.metadata.dbUserId ? LocationService.primaria(user.metadata.dbUserId).catch(() => null) : null,
  ])
  const paisId = mia?.countryId ?? paises[0]?.id ?? ''
  const regionId = mia?.regionId ?? ''
  const [regiones, ciudades] = await Promise.all([listarRegionesDePais(paisId).catch(() => []), listarCiudadesDeRegion(regionId).catch(() => [])])
  const punto: Punto | null =
    mia?.latitud != null && mia.longitud != null
      ? { lat: String(mia.latitud), lng: String(mia.longitud), origen: mia.source === 'DEVICE_LOCATION' ? 'DEVICE_LOCATION' : 'MAP_SELECTION' }
      : null
  return (
    <UbicacionNueva
      guardada={{ paisId, regionId, ciudadId: mia?.cityId ?? '', ciudadLibre: mia?.city ? '' : (mia?.cityNameRaw ?? ''), sector: mia?.sector?.name ?? mia?.sectorNameRaw ?? '', texto: zonaEnTexto(mia), punto }}
      paises={paises}
      regiones={regiones}
      ciudades={ciudades}
    />
  )
}
