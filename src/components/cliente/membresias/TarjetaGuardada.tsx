'use client'

import { useState } from 'react'
import { CreditCard } from 'lucide-react'
import { Hoja } from '@/components/cliente/carrito/Hojas'
import { Button } from '@/components/ui/button'
import { etiquetaTarjeta } from '@/modules/pagos/avisosRenovacionCore'
import type { TarjetaMia } from '@/modules/pagos/mis-tarjetas'
import { quitarTarjeta, usarComoPrincipal } from '@/modules/pagos/mis-tarjetas-actions'
import { useAccion } from './usarAccion'

export function TarjetaGuardada({ t }: { t: TarjetaMia }) {
  const { ocupado, hacer } = useAccion()
  const [quitar, setQuitar] = useState(false)
  const nombre = etiquetaTarjeta(t.marca, t.ultimos4)
  const cerrar = () => setQuitar(false)
  return (
    <section className="des-c mem-tarjeta-guardada" aria-label={`${nombre}, ${t.negocio}`}>
      <div className="des-plan">
        <CreditCard aria-hidden />
        <span className="des-x">
          <b>{nombre}</b>
          <span className="ini-mut">{[t.vence ? `${t.vencida ? 'Venció' : 'Vence'} ${t.vence}` : null, t.negocio].filter(Boolean).join(', ')}</span>
        </span>
        {t.principal ? (
          <span className="ped-estado" data-tono="bien">
            Principal
          </span>
        ) : null}
      </div>
      {t.quitandose ? (
        <p className="ini-mut">Ya no se puede usar. El banco está terminando de borrarla.</p>
      ) : (
        <div className="des-entre-filas">
          {t.principal || t.vencida ? null : (
            <button type="button" className="ini-pill des-claro" disabled={ocupado} onClick={() => hacer(() => usarComoPrincipal(t.id), 'Tarjeta principal cambiada')}>
              Usar como principal
            </button>
          )}
          <button type="button" className="ini-lnk mem-rojo" onClick={() => setQuitar(true)}>
            Quitar
          </button>
        </div>
      )}
      {quitar ? (
        <Hoja titulo="¿Quitar esta tarjeta?" cerrar={cerrar}>
          <div className="ped-formulario">
            <p>{nombre}. Si la usas para renovar una membresía, la renovación se apaga y tendrás que elegir otra.</p>
            <Button className="des-cta car-rojo" loading={ocupado} disabled={ocupado} onClick={() => hacer(() => quitarTarjeta(t.id), 'Tarjeta quitada', cerrar)}>
              Quitar tarjeta
            </Button>
            <button type="button" className="des-cta des-claro" onClick={cerrar}>
              No, dejarla
            </button>
          </div>
        </Hoja>
      ) : null}
    </section>
  )
}
