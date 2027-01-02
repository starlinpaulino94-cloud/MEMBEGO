import { Tabla } from '@/components/ui/tabla'
import { Tarjeta } from '@/components/admin/inicio-nuevo/piezas'
import { requireSection } from '@/lib/auth/guards'
import { getReporteCrecimiento } from '@/modules/reportes/crecimiento'
import { direccion, type Parametros } from '@/modules/admin/diario/nucleo'
import { contextoDeReporte, permisosDeReportes } from '@/modules/admin/reportes/contexto'
import { clientesPorMes, quienTraeMas, recompensasOtorgadas, seguidoresYReferidos } from '@/modules/admin/reportes/extras'
import { cuantos, enPorcentaje, mesCorto, uno } from '@/modules/admin/reportes/nucleo'
import { SinNada } from '../diario/piezas'
import { AvisosDelReporte, Barras, Botones, CifrasConCambio, Datos, DiaADia, EnColumnas, ExportarReporte, FiltroDelPeriodo, MarcoDeReporte, Persona, QueMide } from './piezas'

const RUTA = '/admin/reportes/crecimiento'

export async function Crecimiento({ companyId, sp }: { companyId: string; sp: Parametros }) {
  const ctx = await contextoDeReporte(companyId, sp)
  const puede = await permisosDeReportes()
  if (uno(sp, 'ver') === 'exportar' && puede.exportar) return <ExportarReporte ctx={ctx} ruta={RUTA} destino={`${RUTA}/export`} />

  const [invitaciones, r, hoy, meses, quien, premios] = await Promise.all([
    requireSection('invitaciones'),
    getReporteCrecimiento(companyId, ctx.rango, ctx.timeZone, { verDatosPersonales: false }),
    seguidoresYReferidos(companyId),
    clientesPorMes(companyId, ctx.timeZone),
    puede.datos ? quienTraeMas(companyId, ctx.rango) : null,
    recompensasOtorgadas(companyId, ctx.rango),
  ])
  return (
    <MarcoDeReporte ctx={ctx} titulo="Crecimiento" exportar={puede.exportar ? direccion(RUTA, { ...ctx.periodo, ver: 'exportar' }) : null}>
      <CifrasConCambio
        ctx={ctx}
        etiqueta="Quién trae gente nueva"
        datos={[
          hoy ? ['Seguidores', cuantos(hoy.seguidores)] : null,
          hoy ? ['Referidos', cuantos(hoy.referidos)] : null,
          ['Clics en invitaciones', cuantos(r.clics.valor), r.clics],
          ['Visitas únicas', cuantos(r.visitas.unicas)],
          ['Registros atribuidos', cuantos(r.registros.valor), r.registros],
          ['Referidos completados', cuantos(r.completados.valor), r.completados],
          ['Invitados con membresía', cuantos(r.membresias.valor), r.membresias],
          ['De clic a registro', enPorcentaje(r.tasaRegistro)],
          ['De registro a membresía', enPorcentaje(r.tasaMembresia)],
        ]}
      />
      <FiltroDelPeriodo ctx={ctx} ruta={RUTA} sp={sp} />
      <AvisosDelReporte ctx={ctx} incompleto={r.incompleto} />
      {meses ? <EnColumnas id="nuevos" titulo="Clientes nuevos por mes" datos={meses.map((m) => ({ texto: mesCorto(m.mes), n: m.n }))} /> : null}
      <DiaADia ctx={ctx} id="clics" titulo="Clics y registros, día a día" serie={r.serie} valor={(p) => p.clics} detalle={(p) => `${cuantos(p.clics)} clics, ${cuantos(p.registros)} registros`} nota="La altura es la cantidad de clics. En «Ver los datos» están también los registros." />
      <div className="emp-cols">
        <Barras id="embudo" titulo="El embudo, paso a paso" vacio="Nadie usó una invitación en este periodo." datos={r.embudo.map((p) => [p.nombre, p.eventos] as const)} />
        <Barras id="por-donde" titulo="Por dónde entra la gente" vacio="Nadie usó una invitación en este periodo." datos={r.porCanal.map((c) => [c.nombre, c.clics] as const)} />
      </div>
      <Tarjeta id="quien" titulo="Quién trae más gente">
        {quien?.length ? (
          <Tabla
            caption="Quién trae más gente"
            filas={quien}
            claveDe={(c) => c.id}
            columnas={[
              { clave: 'cliente', encabezado: 'Cliente', celda: (c) => <Persona persona={c} abre={puede.clientes} /> },
              { clave: 'clics', encabezado: 'Clics', alineacion: 'derecha', celda: (c) => cuantos(c.clics) },
              { clave: 'registros', encabezado: 'Registros', alineacion: 'derecha', celda: (c) => cuantos(c.registros) },
              { clave: 'membresias', encabezado: 'Membresías', alineacion: 'derecha', celda: (c) => cuantos(c.membresias) },
            ]}
          />
        ) : (
          <SinNada>{puede.datos ? 'Nadie ha traído gente en este periodo.' : 'Son nombres de personas: hace falta el permiso de ver datos personales.'}</SinNada>
        )}
      </Tarjeta>
      <div className="emp-cols">
        <Datos
          id="enlaces"
          titulo="Los enlaces de invitación"
          datos={[
            ['Creados en el periodo', cuantos(r.enlaces.creados)],
            ['Vigentes ahora mismo', cuantos(r.enlaces.vigentesHoy)],
          ]}
        />
        <Datos
          id="antifraude"
          titulo="Lo que el antifraude apartó"
          datos={[
            ['Referidos marcados sospechosos', cuantos(r.bloqueados.referidosSospechosos)],
            ['Intentos bloqueados', cuantos(r.bloqueados.eventosFraude)],
          ]}
        />
        {premios ? <Datos
          id="recompensas"
          titulo="Recompensas otorgadas en el periodo"
          datos={[
            ['A quien invita', cuantos(premios.invita)],
            ['Al invitado', cuantos(premios.invitado)],
          ]}
        /> : null}
        <Datos
          id="otros"
          titulo="Se fueron a otro negocio de la plataforma"
          datos={[
            ['Registros en otra empresa', cuantos(r.fueraDeLaEmpresa.registros)],
            ['Membresías en otra empresa', cuantos(r.fueraDeLaEmpresa.membresias)],
          ]}
        />
      </div>
      {r.campanas.length || invitaciones ? (
        <Tarjeta id="campanas" titulo="Campañas Invita y gana">
          {r.campanas.length ? (
            <Tabla
              caption="Campañas Invita y gana"
              filas={r.campanas}
              claveDe={(c) => c.nombre}
              columnas={[
                { clave: 'nombre', encabezado: 'Campaña' },
                { clave: 'clics', encabezado: 'Clics', alineacion: 'derecha', celda: (c) => cuantos(c.clics) },
                { clave: 'registros', encabezado: 'Registros', alineacion: 'derecha', celda: (c) => cuantos(c.registros) },
                { clave: 'premios', encabezado: 'Premios', alineacion: 'derecha', celda: (c) => cuantos(c.premios) },
              ]}
            />
          ) : null}
        </Tarjeta>
      ) : null}
      {invitaciones ? <Botones id="ver-campanas" enlaces={[['Ver campañas', '/admin/invitaciones']]} /> : null}
      <QueMide
        datos={[
          ['Seguidores y Referidos', 'Los que tienes hoy, desde siempre'],
          ['De clic a registro', 'Registros entre clics'],
          ['De registro a membresía', 'Membresías entre registros'],
        ]}
      />
    </MarcoDeReporte>
  )
}
