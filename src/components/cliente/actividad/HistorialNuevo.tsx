import { Suspense } from 'react'
import Link from 'next/link'
import { Pantalla } from '@/components/cliente/cuenta/piezas'
import { Vacio } from '@/components/cliente/descubrir/ExplorarNuevo'
import { Vitrina } from '@/components/cliente/descubrir/Vitrina'
import { FotoProducto } from '@/components/cliente/inicio-nuevo/FotoProducto'
import { lineaDelSuceso, SUCESOS_POR_PAGINA, type Suceso } from '@/modules/cliente/actividad-nucleo'
import { pideOtraVez } from '@/modules/descubrir/datos'

async function PideOtraVez({ comprados }: { comprados: readonly string[] }) {
  return <Vitrina titulo="Pide otra vez" productos={await pideOtraVez(comprados)} />
}

/** «Historial» de la demo: lo que la persona ha hecho, lo más nuevo primero. `null` = no se pudo leer. */
export function HistorialNuevo({ historial, tope }: { historial: { sucesos: readonly Suceso[]; hayMas: boolean; comprados: readonly string[] } | null; tope: number }) {
  const ahora = new Date()
  return (
    <Pantalla
      clave="historial"
      titulo="Historial"
      volver="/cliente/menu/opciones"
      despues={
        <Suspense fallback={null}>
          <PideOtraVez comprados={historial?.comprados ?? []} />
        </Suspense>
      }
    >
      {historial === null ? <p className="des-aviso des-amarillo">No pudimos cargar tu historial. Vuelve a abrir esta pantalla en un momento.</p> : null}
      {historial?.sucesos.length === 0 ? <Vacio texto="Todavía no hay nada aquí" /> : null}
      {historial && historial.sucesos.length > 0 ? (
        <ul className="des-c act-lista" aria-label="Historial" data-testid="mi-historial">
          {historial.sucesos.map((s) => (
            <li key={s.id} className="act-fila">
              <FotoProducto src={s.foto} nombre={s.texto} sizes="2.375rem" className="act-foto" />
              <span className="des-x">
                <b>{s.texto}</b>
                <span className="ini-mut">{lineaDelSuceso(s, ahora)}</span>
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      {historial?.hayMas ? (
        <Link href={`/cliente/historial?ver=${tope + SUCESOS_POR_PAGINA}`} replace scroll={false} className="des-cta des-claro">
          Ver más
        </Link>
      ) : null}
    </Pantalla>
  )
}
