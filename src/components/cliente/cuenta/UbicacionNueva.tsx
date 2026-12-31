'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { ChevronDown } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { listarCiudadesDeRegion, listarRegionesDePais, listarSectoresDeCiudad, type OpcionCatalogo } from '@/modules/geo/catalogo/actions'
import { normalizarNombre } from '@/modules/geo/catalogo/normalizar'
import { reverseGeocodificar } from '@/modules/geo/geocodificacion/actions'
import { guardarUbicacionVivienda } from '@/modules/geo/ubicaciones/actions'
import { Campo, Pantalla } from './piezas'

/** La opción para escribir una ciudad que no está en la lista. */
const OTRA = 'otra'
const SIN_PUNTO: Punto = { lat: '', lng: '', origen: '' }

/** El punto exacto, si lo hay. `nuevo`: lo acaba de dar el teléfono; el guardado deja de valer en cuanto cambia el sector. */
export interface Punto {
  readonly lat: string
  readonly lng: string
  readonly origen: '' | 'DEVICE_LOCATION' | 'MAP_SELECTION'
  readonly nuevo?: boolean
}

export interface ZonaGuardada {
  readonly paisId: string
  readonly regionId: string
  readonly ciudadId: string
  /** La ciudad escrita a mano, cuando no está en el catálogo. */
  readonly ciudadLibre: string
  readonly sector: string
  readonly texto: string | null
  readonly punto: Punto | null
}

const buscar = <T extends OpcionCatalogo>(lista: readonly T[], nombre: string | undefined): T | undefined =>
  nombre ? lista.find((x) => normalizarNombre(x.name) === normalizarNombre(nombre)) : undefined

const donde = () =>
  new Promise<GeolocationPosition>((ok, no) => {
    if (!navigator.geolocation) return no(new Error('sin GPS'))
    navigator.geolocation.getCurrentPosition(ok, no, { enableHighAccuracy: false, timeout: 8_000, maximumAge: 60_000 })
  })

function Lista({ etiqueta, valor, opciones, vacio, apagada, alCambiar, children }: { etiqueta: string; valor: string; opciones: readonly OpcionCatalogo[]; vacio: string; apagada?: boolean; alCambiar: (id: string) => void; children?: React.ReactNode }) {
  return (
    <label className="pag-campo">
      {etiqueta}
      <span className="pag-lista">
        <select required value={valor} disabled={apagada} onChange={(e) => alCambiar(e.target.value)}>
          <option value="" disabled>
            {vacio}
          </option>
          {opciones.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name}
            </option>
          ))}
          {children}
        </select>
        <ChevronDown aria-hidden />
      </span>
    </label>
  )
}

export function UbicacionNueva({ guardada, paises, regiones: primerasRegiones, ciudades: primerasCiudades }: {
  guardada: ZonaGuardada
  paises: readonly { id: string; name: string; regionLabel?: string | null }[]
  regiones: readonly OpcionCatalogo[]
  ciudades: readonly OpcionCatalogo[]
}) {
  const router = useRouter()
  const [pais, setPais] = useState(guardada.paisId)
  const [regiones, setRegiones] = useState(primerasRegiones)
  const [region, setRegion] = useState(guardada.regionId)
  const [ciudades, setCiudades] = useState(primerasCiudades)
  const [ciudad, setCiudad] = useState(guardada.ciudadId || (guardada.ciudadLibre ? OTRA : ''))
  const [ciudadLibre, setCiudadLibre] = useState(guardada.ciudadLibre)
  const [sector, setSector] = useState(guardada.sector)
  const [punto, setPunto] = useState<Punto>(guardada.punto ?? SIN_PUNTO)
  const [permiso, setPermiso] = useState(true)
  const [guardando, guardar] = useTransition()
  const [buscando, empezarABuscar] = useTransition()

  const nombrePais = paises.find((p) => p.id === pais)
  const fallo = () => toast.error('No pudimos cargar la lista. Revisa tu conexión.')

  // Cambiar la zona a mano borra el punto del GPS: ya no sería el de esa zona.
  const elegirPais = (id: string) => {
    setPais(id)
    setRegion('')
    setCiudad('')
    setCiudades([])
    setPunto(SIN_PUNTO)
    listarRegionesDePais(id).then(setRegiones, fallo)
  }
  const elegirRegion = (id: string) => {
    setRegion(id)
    setCiudad('')
    setPunto(SIN_PUNTO)
    listarCiudadesDeRegion(id).then(setCiudades, fallo)
  }
  const elegirCiudad = (id: string) => {
    setCiudad(id)
    setPunto(SIN_PUNTO)
  }

  const elegirSector = (texto: string) => {
    setSector(texto)
    if (!punto.nuevo) setPunto(SIN_PUNTO)
  }

  /** Rellena el formulario con la zona del teléfono; no guarda nada hasta que la persona toca «Guardar». */
  const usarLaActual = () =>
    empezarABuscar(async () => {
      const pos = await donde().catch(() => null)
      if (!pos) return void toast.error('No pudimos obtener tu ubicación. Revisa los permisos del navegador.')
      const lat = Number(pos.coords.latitude.toFixed(6))
      const lng = Number(pos.coords.longitude.toFixed(6))
      const { result } = await reverseGeocodificar(lat, lng).catch(() => ({ result: undefined }))
      const laRegion = buscar(regiones, result?.region)
      if (!result || !laRegion) return void toast.error('No reconocimos tu zona. Elígela en la lista.')
      const lista = await listarCiudadesDeRegion(laRegion.id).catch(() => [])
      const laCiudad = buscar(lista, result.city)
      setRegion(laRegion.id)
      setCiudades(lista)
      setCiudad(laCiudad?.id ?? (result.city ? OTRA : ''))
      setCiudadLibre(laCiudad ? '' : (result.city ?? ''))
      setSector(result.sector ?? '')
      setPunto({ lat: String(lat), lng: String(lng), origen: 'DEVICE_LOCATION', nuevo: true })
      toast.success('Encontramos tu zona. Revísala y toca Guardar.')
    })

  const enviar = () =>
    guardar(async () => {
      const deCatalogo = ciudad !== OTRA
      const elSector = deCatalogo && ciudad && sector.trim() ? buscar(await listarSectoresDeCiudad(ciudad).catch(() => []), sector) : undefined
      const datos = new FormData()
      const poner = (campos: Record<string, string>) => Object.entries(campos).forEach(([k, v]) => datos.set(k, v))
      poner({
        geoCountryId: pais,
        geoRegionId: region,
        geoRegionName: '',
        geoCityId: deCatalogo ? ciudad : '',
        geoCityName: deCatalogo ? '' : ciudadLibre.trim(),
        geoSectorId: elSector?.id ?? '',
        geoSectorName: elSector ? '' : sector.trim(),
        geoLat: punto.lat,
        geoLng: punto.lng,
        geoSource: punto.origen,
        geoConsentHome: permiso ? 'on' : 'off',
        geoConsentMarketing: 'off',
      })
      const r = await guardarUbicacionVivienda({}, datos).catch(() => ({ error: 'No se pudo guardar. Revisa tu conexión.' }))
      if (r.error) return void toast.error(r.error)
      toast.success('Ubicación guardada')
      router.refresh()
    })

  return (
    <Pantalla clave="ubicacion" titulo="Mi ubicación" volver="/cliente/ajustes">
      <p>Con tu zona te enseñamos negocios y ofertas cerca.</p>
      <dl className="des-c des-caja">
        <div>
          <dt>Guardada</dt>
          <dd>{guardada.texto ?? 'Sin guardar'}</dd>
        </div>
      </dl>
      <form
        className="ped-formulario"
        onSubmit={(e) => {
          e.preventDefault()
          enviar()
        }}
      >
        {paises.length > 1 ? <Lista etiqueta="País" valor={pais} opciones={paises} vacio="Elige uno" alCambiar={elegirPais} /> : null}
        <Lista etiqueta={nombrePais?.regionLabel || 'Provincia'} valor={region} opciones={regiones} vacio="Elige una" alCambiar={elegirRegion} />
        <Lista etiqueta="Ciudad o municipio" valor={ciudad} opciones={ciudades} vacio={region ? 'Elige una' : 'Elige antes la provincia'} apagada={!region} alCambiar={elegirCiudad}>
          <option value={OTRA}>No está en la lista</option>
        </Lista>
        {ciudad === OTRA ? (
          <Campo etiqueta="Escribe tu ciudad">
            <input required value={ciudadLibre} onChange={(e) => setCiudadLibre(e.target.value)} />
          </Campo>
        ) : null}
        <Campo etiqueta="Sector">
          <input value={sector} placeholder="Opcional" onChange={(e) => elegirSector(e.target.value)} />
        </Campo>
        <label className="cue-permiso">
          <input type="checkbox" checked={permiso} onChange={(e) => setPermiso(e.target.checked)} />
          <span className="des-x">Guardar mi ubicación en mi perfil para encontrar negocios cerca de mí.</span>
        </label>
        <Button type="submit" className="des-cta" loading={guardando} disabled={guardando || buscando}>
          Guardar
        </Button>
        <Button type="button" className="des-cta des-claro" loading={buscando} disabled={guardando || buscando} onClick={usarLaActual}>
          Usar mi ubicación actual
        </Button>
      </form>
    </Pantalla>
  )
}
