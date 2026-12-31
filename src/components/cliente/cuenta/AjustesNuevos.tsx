import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { InterruptoresDeAvisos } from './InterruptoresDeAvisos'
import { Lista, Pantalla } from './piezas'
import { Retrato } from './Retrato'

export function AjustesNuevos({ nombre, foto, avisos, zona, vehiculos, conVehiculos, conIdentidad }: {
  nombre: string
  foto: string | null
  /** `null` sin ficha en ningún negocio: esos avisos se guardan ahí y no habría dónde. */
  avisos: { promos: boolean; recordatorios: boolean } | null
  zona: string | null
  vehiculos: number
  conVehiculos: boolean
  conIdentidad: boolean
}) {
  return (
    <Pantalla clave="ajustes" titulo="Ajustes" volver="/cliente/menu">
      <Link href="/cliente/perfil" className="des-c des-plan">
        <Retrato nombre={nombre} foto={foto} />
        <span className="des-x">
          <b>{nombre}</b>
          <span className="ini-mut">Datos, foto y número Membego</span>
        </span>
        <ChevronRight className="des-flecha" aria-hidden />
      </Link>
      <InterruptoresDeAvisos avisos={avisos} />
      <Lista
        filas={[
          { href: '/cliente/ajustes/ubicacion', titulo: 'Mi ubicación', nota: zona },
          ...(conVehiculos ? [{ href: '/cliente/vehiculos', titulo: 'Mis vehículos', nota: vehiculos === 1 ? '1 guardado' : `${vehiculos} guardados` }] : []),
          { href: '/cliente/ajustes/tarjetas', titulo: 'Mis tarjetas' },
          ...(conIdentidad ? [{ href: '/cliente/identidad', titulo: 'Verificar identidad' }] : []),
          { href: '/cliente/ajustes/contrasena', titulo: 'Cambiar contraseña' },
          { href: '/descargar', titulo: 'Descargar la app' },
          { href: '/privacy', titulo: 'Privacidad y términos' },
          { href: '/eliminar-cuenta', titulo: 'Eliminar cuenta' },
        ]}
      />
      <form method="post" action="/auth/salir">
        <button type="submit" className="des-cta des-claro">
          Cerrar sesión
        </button>
      </form>
    </Pantalla>
  )
}
