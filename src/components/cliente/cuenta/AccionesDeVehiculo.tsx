'use client'

import { useActionState, useEffect, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { ChevronDown } from 'lucide-react'
import { toast } from 'sonner'
import { BotonConfirmado } from '@/components/ui/boton-confirmado'
import { Button } from '@/components/ui/button'
import { eliminarVehiculo, type ProfileState } from '@/modules/cliente/profileActions'
import { agregarVehiculoCliente, marcarVehiculoPrincipal } from '@/modules/cliente/vehiculosActions'
import { Campo } from './piezas'

/** El sello y el botón son la misma pieza: si cambiara el componente, su aviso se perdería al recargar. */
export function HacerPrincipal({ id, nombre, principal }: { id: string; nombre: string; principal: boolean }) {
  const router = useRouter()
  const [estado, marcar, ocupado] = useActionState(marcarVehiculoPrincipal, {})
  useEffect(() => {
    if (estado.error) toast.error(estado.error)
    if (!estado.success) return
    toast.success('Vehículo principal actualizado.')
    router.refresh()
  }, [estado, router])
  if (principal) {
    return (
      <span className="ped-estado" data-tono="bien">
        Principal
      </span>
    )
  }
  return (
    <form action={marcar}>
      <input type="hidden" name="vehiculoId" value={id} />
      <button type="submit" className="ini-pill des-claro" disabled={ocupado} aria-label={`Hacer principal: ${nombre}`}>
        Hacer principal
      </button>
    </form>
  )
}

/** El aviso sale al terminar la acción: la tarjeta desaparece y con ella cualquier efecto suyo. */
async function quitarConAviso(previo: ProfileState, datos: FormData): Promise<ProfileState> {
  const r = await eliminarVehiculo(previo, datos)
  if (r.success) toast.success('Vehículo quitado.')
  return r
}

export function QuitarVehiculo({ id, nombre }: { id: string; nombre: string }) {
  return (
    <BotonConfirmado
      accion={quitarConAviso}
      estadoInicial={{} as ProfileState}
      campos={{ vehiculoId: id }}
      variant="link"
      className="cue-quitar"
      ariaLabel={`Quitar ${nombre}`}
      confirmacion={{ titulo: `¿Quitar ${nombre}?`, textoConfirmar: 'Quitar', textoCancelar: 'No, dejarlo', peligrosa: true }}
    >
      Quitar
    </BotonConfirmado>
  )
}

export function FormularioDeVehiculo({ negocio, variosNegocios }: { negocio: { id: string; name: string; tipoVehiculos: { id: string; nombre: string }[] }; variosNegocios: boolean }) {
  const router = useRouter()
  const [ocupado, empezar] = useTransition()
  return (
    <form
      className="des-c ped-formulario"
      aria-labelledby="agregar-vehiculo"
      onSubmit={(e) => {
        e.preventDefault()
        const hoja = e.currentTarget
        const datos = new FormData(hoja)
        empezar(async () => {
          const r = await agregarVehiculoCliente({}, datos).catch(() => ({ error: 'No se pudo guardar. Revisa tu conexión.', success: false }))
          if (!r.success) return void toast.error(r.error ?? 'No se pudo guardar el vehículo.')
          toast.success('Vehículo guardado')
          hoja.reset()
          router.refresh()
        })
      }}
    >
      <h2 id="agregar-vehiculo">Agregar vehículo</h2>
      <input type="hidden" name="pais" value="DO" />
      <input type="hidden" name="empresaId" value={negocio.id} />
      <Campo etiqueta="Placa">
        <input name="placa" required placeholder="A123456" autoCapitalize="characters" autoComplete="off" />
      </Campo>
      <label className="pag-campo">
        Tamaño
        <span className="pag-lista">
          <select name="tipoVehiculoId" required defaultValue={negocio.tipoVehiculos.length === 1 ? negocio.tipoVehiculos[0]!.id : ''}>
            <option value="" disabled>
              Elige uno
            </option>
            {negocio.tipoVehiculos.map((t) => (
              <option key={t.id} value={t.id}>
                {t.nombre}
              </option>
            ))}
          </select>
          <ChevronDown aria-hidden />
        </span>
      </label>
      <div className="cue-dos">
        <Campo etiqueta="Marca">
          <input name="marca" placeholder="Opcional" />
        </Campo>
        <Campo etiqueta="Modelo">
          <input name="modelo" placeholder="Opcional" />
        </Campo>
        <Campo etiqueta="Año">
          <input name="anio" inputMode="numeric" maxLength={4} placeholder="Opcional" />
        </Campo>
        <Campo etiqueta="Color">
          <input name="color" placeholder="Opcional" />
        </Campo>
      </div>
      {variosNegocios ? <p className="ini-mut">Se guarda en {negocio.name}.</p> : null}
      <Button type="submit" className="des-cta" loading={ocupado} disabled={ocupado}>
        Guardar
      </Button>
    </form>
  )
}
