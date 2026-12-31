import type { VehiculoCliente } from '@/modules/cliente/queries'
import { detalleDelVehiculo, nombreDelVehiculo } from '@/modules/cliente/cuenta-nucleo'
import { FormularioDeVehiculo, HacerPrincipal, QuitarVehiculo } from './AccionesDeVehiculo'
import { Pantalla } from './piezas'

export function VehiculosNuevos({ vehiculos, negocio }: { vehiculos: readonly VehiculoCliente[]; negocio: { id: string; name: string; tipoVehiculos: { id: string; nombre: string }[] } | null }) {
  // El mismo carro puede estar en dos negocios, cada uno con su categoría: sin el nombre no se sabe cuál es cuál.
  const variosNegocios = new Set(vehiculos.map((v) => v.empresaNombre)).size > 1
  return (
    <Pantalla clave="vehiculos" titulo="Mis vehículos" volver="/cliente/menu/opciones">
      {vehiculos.length > 0 ? (
        <ul className="des-lista-c">
          {vehiculos.map((v) => {
            const nombre = nombreDelVehiculo(v)
            return (
              <li key={v.id} className="des-c cue-vehiculo">
                <div className="des-entre-filas">
                  <div>
                    <b>{nombre}</b>
                    <p className="ini-mut">{detalleDelVehiculo(v)}</p>
                    {v.membresias.length > 0 ? <p className="ini-mut">Lo usas con tu {v.membresias.map((m) => m.planNombre).join(' y ')}</p> : null}
                    {variosNegocios && v.empresaNombre ? <p className="ini-mut">Registrado en {v.empresaNombre}</p> : null}
                  </div>
                  <HacerPrincipal id={v.id} nombre={nombre} principal={v.esPrincipal} />
                </div>
                <QuitarVehiculo id={v.id} nombre={v.placa ? `${nombre}, placa ${v.placa}` : nombre} />
              </li>
            )
          })}
        </ul>
      ) : null}
      {negocio ? (
        <FormularioDeVehiculo negocio={negocio} variosNegocios={variosNegocios} />
      ) : vehiculos.length === 0 ? (
        <p className="ini-mut">Podrás guardar tu vehículo cuando seas cliente de un negocio que trabaje con vehículos.</p>
      ) : null}
    </Pantalla>
  )
}
