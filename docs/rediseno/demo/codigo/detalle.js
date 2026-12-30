// Detalle de empresa, administración, mostrador y vendedor: todo lo que la app real tiene en cada pantalla, con las mismas piezas.
// DT[rol][pantalla] = { b botones, q filtros, n cifras, t secciones, c formulario de crear, fi secciones de la ficha, v vistas internas }
// Sección: [título, tipo, datos, extra]. Tipos: D datos, T tabla, B barras, C columnas, L lista, F formulario, P texto, A acciones, I interruptores, X dibujo propio. '@Nombre' abre una pestaña.
// Botón: 'Texto' | 'Texto>~vista' | 'Texto>pantalla' | 'Texto!pregunta|Campo'. Campo: 'Nombre|tipo|opciones o ejemplo'.
const DT = { emp: {}, adm: {}, ven: {} };
const CONF = {};
const irV = t => `ir:${t[0] === '~' ? ahora()[0] + ':' + t : t}`;
const btnX = (s, i = 1) => { if (s.includes('!')) { const [n, r = ''] = s.split('!'), [t, ...c] = r.split('|'); CONF[n] = { t, c, de: ahora()[1] }; const m = /^(Eliminar|Cancelar|Anular|Rechazar|Quitar|Revocar|Revertir|Suspender|Archivar|Reversar|Retirar|Descartar)/.test(n); return `<button type="button" class="${m ? 'lnk' : 'pill s'}" ${m ? 'style="color:var(--red)"' : ''} data-do="${irV('~!' + n)}">${n}</button>`; } const [n, t] = s.split('>'); return `<button type="button" class="pill ${i ? 's' : ''}" data-do="${t ? irV(t) : 'tst:' + n + ': listo'}">${n}</button>`; };
const btnsX = (l, p) => (l || []).map((x, i) => btnX(x, p ? i : 1)).join('');
const parteX = x => { const j = x.indexOf(': '); return j < 0 ? [x, ''] : [x.slice(0, j), x.slice(j + 2)]; };
const campoX = (c, k, req) => {
  const [n, t, o = ''] = c.split('|'), v = S.f[k], pre = o.split(/,(?!\d{3}(?!\d))/);
  if (t === 'area') return `<label class="fl">${n}<textarea class="in" id="f-${k}" data-f="${k}" rows="3" placeholder="${e(o)}">${e(v)}</textarea></label>`;
  if (t === 'sel') return `<label class="fl">${n}${sel(k, pre.map(x => [x, x]), v ?? pre[0])}</label>`;
  if (t === 'sw') return `<div class="li"><span class="x">${n}${o ? `<br><span class="mut sm">${o}</span>` : ''}</span>${sw(`set:${k}:${v === '1' ? 0 : 1}`, v === '1', n)}</div>`;
  if (t === 'op') return `<div class="fl">${n}<div class="g2">${pre.map((x, i) => { const [a, b] = x.split('='); return `<button type="button" class="op ${(v ?? pre[0].split('=')[0]) === a ? 'on' : ''}" data-do="set:${k}:${a}"><b>${a}</b>${b || ''}</button>`; }).join('')}</div></div>`;
  if (t === 'dias') return `<div class="fl">${n}<div class="chips">${'Lun Mar Mié Jue Vie Sáb Dom'.split(' ').map(d => { const on = (v || 'Lun Mar Mié Jue Vie Sáb').includes(d); return `<button type="button" class="chip ${on ? 'on' : ''}" data-do="dia1:${k}:${d}">${d}</button>`; }).join('')}</div></div>`;
  if (t === 'file') return `<label class="op" style="cursor:pointer"><b>${S.f.img ? 'Archivo listo' : n}</b>${S.f.img ? 'Toca para cambiarlo' : o || 'JPG, PNG o WebP, hasta 5 MB'}<input type="file" accept="image/*" id="f-${k}" data-foto="1" style="position:absolute;opacity:0;width:1px"></label>`;
  if (t === 'color') return `<div class="fl">${n}<div class="chips">${['#4B1FD1', '#8E1420', '#045E86', '#2F7D63', '#B4430C', '#15101F'].map(x => `<button type="button" class="mini" aria-label="Color ${x}" style="width:38px;height:38px;border-radius:12px;background:${x};${(v || '#4B1FD1') === x ? 'outline:3px solid var(--y);outline-offset:2px' : ''}" data-do="set:${k}:${x}"></button>`).join('')}</div></div>`;
  return campo(n, k, v, `${req ? 'required ' : ''}${t === 'num' ? 'type="number" step="any" ' : t === 'date' ? 'type="date" ' : t === 'hora' ? 'type="time" ' : t === 'mail' ? 'type="email" ' : ''}placeholder="${e(t && !['num', 'date', 'hora', 'mail'].includes(t) ? t : o)}"`);
};
const largo = c => /\|(area|sw|op|dias|file|color)/.test(c);
// Dos campos por fila. '#Título' abre un bloque nuevo.
const camposX = (l, pf) => { let h = '', g = [], p = 1; const s = () => { if (g.length) h += g.length === 1 ? g[0] : `<div class="g2">${g.join('')}</div>`; g = []; }; l.forEach((c, i) => { if (c[0] === '#') { s(); h += `${i ? '</section><section class="k form">' : ''}<h3>${c.slice(1)}</h3>`; return; } if (c[0] === '~') { s(); h += `<p class="mut sm">${c.slice(1)}</p>`; return; } const x = campoX(c, pf + i, p); p = 0; if (largo(c)) { s(); h += x; } else { g.push(x); if (g.length === 2) s(); } }); s(); return h; };
const formX = (l, pf, b, sub, no) => `<form class="ofm fx" data-sub="${sub}"><div class="fxs"><section class="k form">${camposX(l, pf)}</section></div><button class="cta">${b || 'Guardar'}</button>${no ? `<button type="button" class="cta o" data-do="atras">Cancelar</button>` : ''}</form>`;
const celda = (c, r) => { const s = String(c ?? ''); if (s[0] === '*') return `<td>${sello(s.slice(1))}</td>`; if (s[0] === '[') return `<td class="r"><span class="fila" style="justify-content:flex-end">${s.slice(1, -1).split(' ; ').map(x => btnX(x)).join('')}</span></td>`; const [a, b] = s.split(' // '); return `<td class="${r ? 'r' : ''}">${r || b ? `<b>${e(a)}</b>` : e(a)}${b ? `<div class="mut sm">${e(b)}</div>` : ''}</td>`; };
const pagX = n => n ? `<div class="fila entre" style="flex-wrap:wrap"><span class="mut sm">1 a ${Math.min(20, n)} de ${n.toLocaleString('en-US')}</span><span class="fila"><label class="fila sm mut ppg">Por página ${sel('pgn', [20, 50, 100].map(x => [x, x]), S.f.pgn)}</label><button class="pill s" disabled>Anterior</button><button class="pill s" data-do="tst:Página 2">Siguiente</button></span></div>` : '';
const tablaX = (d, n) => { const H = d[0].split('|'), R = H.map(h => h.endsWith('>')); return `<div class="w"><table><thead><tr>${H.map((h, i) => `<th class="${R[i] ? 'r' : ''}">${h.replace('>', '')}</th>`).join('')}</tr></thead><tbody>${d.slice(1).map(r => `<tr>${r.split(/\|(?![^[]*\])/).map((c, i) => celda(c, R[i])).join('')}</tr>`).join('') || `<tr><td colspan="${H.length}" class="mut">No hay nada con ese filtro.</td></tr>`}</tbody></table></div>${pagX(n)}`; };
const listaX = l => l.map(x => { const [a, b, s, ...q] = x.split('|'), t = q.join('|'); return `<div class="li"><span class="x"><b>${e(a)}</b>${b ? `<br><span class="mut sm">${e(b)}</span>` : ''}</span>${s ? sello(s) : ''}${t ? `<span class="fila">${t.split(' ; ').map(y => btnX(y)).join('')}</span>` : ''}</div>`; }).join('');
const datosX = l => datosF(l.map(x => parteX(x).map(e)));
const secX = (s, k, i) => {
  const [t, y, d, x] = s, h = t ? `<h3>${t}</h3>` : '';
  if (y === 'F') { const [lb, sb] = (x || '').split('@'); return (t && d[0][0] === '#' ? `<h3 class="tsec">${t}</h3>` : '') + formX([...(t && d[0][0] !== '#' ? ['#' + t] : []), ...d], `d${i}_`, lb, sb || 'dtok'); }
  if (y === 'N') return nums(d.map(parteX));
  if (y === 'X') return d();
  const c = { D: () => datosX(d), T: () => tablaX(d, x), B: () => barras(d), C: () => colum(d), L: () => listaX(d) || '<p class="mut">Nada por ahora.</p>', P: () => `<p class="mut">${d}</p>`, A: () => `<div class="fila" style="flex-wrap:wrap">${btnsX(d, 1)}</div>`, I: () => d.map((z, n) => { const [a, b, v] = z.split('|'), q = `sw${k}${i}_${n}`, on = (S.f[q] ?? v ?? '1') === '1'; return `<div class="li"><span class="x"><b>${a}</b>${b ? `<br><span class="mut sm">${b}</span>` : ''}</span>${sw(`set:${q}:${on ? 0 : 1}`, on, a)}</div>`; }).join('') }[y];
  const g = (y === 'B' || y === 'C') ? `<details><summary class="lnk">Ver los datos</summary>${datosF(d.map(z => [e(z[0]), e(z[2] ?? z[1])]))}</details>` : '';
  return `<section class="k">${h}${c()}${g}${y !== 'T' && x ? `<div class="fila" style="flex-wrap:wrap">${btnsX(x)}</div>` : ''}</section>`;
};
// Las secciones cortas van de dos en dos; tablas y formularios, a lo ancho.
const secsX = (l, k) => {
  if (!l) return ''; const tb = l.filter(x => typeof x === 'string').map(x => x.slice(1)); let u = l;
  let h = ''; if (tb.length) { const a = tb.includes(S.f['tb' + k]) ? S.f['tb' + k] : tb[0]; h = chipsD('tb' + k, a, tb.map(x => [x, x])); const i = l.indexOf('@' + a), j = l.findIndex((x, n) => n > i && typeof x === 'string'); u = [...l.slice(0, l.findIndex(x => typeof x === 'string')), ...l.slice(i + 1, j < 0 ? undefined : j)]; }
  let g = []; const s = () => { while (g.length) { const z = g.splice(0, g.length === 4 ? 2 : 3); h += z.length > 1 ? `<div class="cols">${z.join('')}</div>` : z[0]; } };
  u.forEach((x, i) => { const y = secX(x, k, i); if ('DBCLIPA'.includes(x[1])) g.push(y); else { s(); h += y; } }); s(); return h;
};
const filtrosX = (q, k) => { if (!q) return ''; const hay = q.some((c, i) => { const v = S.f[`q${k}_${i}`]; return v && v !== c.split('|')[2]?.split(/,(?!\d{3}(?!\d))/)[0]; }); return `<section class="k"><div class="fila" style="flex-wrap:wrap;align-items:flex-end">${q.map((c, i) => `<span style="flex:${i ? '1 1 128px' : '2 1 190px'}">${campoX(c, `q${k}_${i}`)}</span>`).join('')}${hay ? `<button class="lnk" data-do="qno:${k}">Quitar filtros</button>` : ''}</div></section>`; };
const pasaX = (q, k, f) => (q || []).every((c, i) => { const v = S.f[`q${k}_${i}`], [, t, o] = c.split('|'); if (!v || /^(Periodo|Comparar|Agrupar|Ordenar|Mostrar|Desde|Hasta|Densidad)/.test(c) || (t === 'sel' && v === o.split(',')[0]) || t === 'date') return 1; return f.join(' ').toLowerCase().includes(v.toLowerCase()); });
let EXQ = null;
// Lista y Tabla son dos vistas de la misma pantalla: la tabla trae todas las columnas.
const ESTAB = s => Array.isArray(s) && s[1] === 'T' && /^(Todas|Todos|Listado|Programas$|Beneficios y presupuesto|Con sus cifras|Distribución por producto|Lista$|En la pista|Existencias por producto|Planes$|Entregas$|Premios al detalle|Desglose por empresa)/.test(s[0]);
const enTabla = (d, k) => (d.t || []).some(ESTAB) && S.f['vt' + k] === 'tabla';
const vistasX = (d, k) => (d.t || []).some(ESTAB) ? chipsD('vt' + k, S.f['vt' + k] || 'lista', [['lista', 'Lista'], ['tabla', 'Tabla']]) : '';
const secsT = (d, k) => { const h = (d.t || []).some(ESTAB); return secsX(h ? d.t.filter(s => ESTAB(s) === (S.f['vt' + k] === 'tabla')).map((s, i) => s) : d.t, k); };
const arribaX = () => { const x = EXQ; EXQ = null; return x ? (x.n ? nums(x.n) : '') + filtrosX(x.q, x.k) + vistasX(DT[S.rol === 'mos' ? 'emp' : S.rol]?.[x.k] || {}, x.k) : ''; };
const vistaX = (d, p, k) => {
  if (p[1] === '!') { const n = p.slice(2), c = CONF[n] || { t: '', c: [] }, r = /^(Eliminar|Cancelar|Anular|Rechazar|Quitar|Revocar|Revertir|Suspender|Archivar|Reversar|Retirar|Descartar)/.test(n); return `${volver}<form class="k form" style="max-width:480px" data-sub="dtok"><h3>¿${n}?</h3><p>${c.t || 'Queda registrado quién lo hizo y por qué.'}</p>${(c.c.length ? c.c : r ? ['Motivo'] : []).map((x, i) => campoX(x, 'cf' + i, !i)).join('')}<button class="cta ${r ? 'r' : ''}">Sí, ${n[0].toLowerCase() + n.slice(1)}</button><button type="button" class="cta o" data-do="atras">No, volver</button></form>`; }
  const v = (d.v && d.v[p.slice(1)]) || VCOM[p.slice(1)]; if (!v) return `${volver}<p>No encontrado.</p>`;
  const [t, b, s] = v; return `${volver}${cab2(t, btnsX(b, 1))}${secsX(s, k + p.slice(1))}`;
};
// Vistas que se repiten en varias pantallas.
const VCOM = {
  imp: ['Vista previa de la factura', ['Imprimir', 'Compartir'], [['Tamaño', 'F', ['Papel|op|Térmica 58 mm=Rollo pequeño,Térmica 80 mm=Rollo normal,Carta=Hoja completa', 'Motivo de la reimpresión||Opcional'], 'Imprimir comprobante'], ['CARTOWN Wash', 'D', ['Comprobante: 00231', 'Transacción: TX-55021', 'Fecha: ' + enDias(0), 'Cliente: Marta Pérez', 'Atendió: Karina Díaz', 'Caja: Bávaro 1', 'Plan mensual: RD$1,600', 'Descuento: RD$0', 'Subtotal: RD$1,600', 'Total: RD$1,600', 'Método: Transferencia', 'Impresiones: 1, la siguiente sale como copia']]]],
  exp: ['Exportar', [], [['Archivo de Excel', 'F', ['Desde|date', 'Hasta|date', 'Qué incluye|sel|Lo que estoy viendo,Todo'], 'Descargar Excel']]]
};
const montaX = (R, r) => { for (const k in DT[r]) { const d = DT[r][k]; if (!R[k]) { console.warn('sin pantalla', r, k); continue; } const M = MO[r]?.[k], o = R[k][1]; if (M) { if (d.c) M.c = d.c; if (d.a) M.a = { ...M.a, ...d.a }; M.X = d; }
  R[k][1] = (p, ...z) => { if (typeof p === 'string' && p[0] === '~') return r === 'ven' || r === 'cli' ? `<div class="pad movx">${vistaX(d, p, k)}</div>` : vistaX(d, p, k); if (M) return o(p, ...z) + (p === undefined ? secsT(d, k) : ''); EXQ = { q: d.q, n: d.n, k, b: d.b }; const h = enTabla(d, k) ? cab2(R[k][0].replace('App: ', '')) : o(p, ...z); EXQ = null; const x = secsT(d, k); return r === 'ven' || r === 'cli' ? `${h}<div class="pad movx">${x}</div>` : h + x; }; } };
Object.assign(MCOM, { qno: k => { Object.keys(S.f).filter(x => x.startsWith('q' + k + '_')).forEach(x => delete S.f[x]); pinta(); }, dia1: (k, d) => { const l = (S.f[k] || 'Lun Mar Mié Jue Vie Sáb').split(' ').filter(Boolean), i = l.indexOf(d); i < 0 ? l.push(d) : l.splice(i, 1); S.f[k] = l.join(' ') || ' '; pinta(); } });
FCOM.dtok = () => { Object.keys(S.f).filter(x => /^(d\d+_|cf)/.test(x)).forEach(x => delete S.f[x]); limpia('img'); toast('Listo, guardado'); const v = ahora(); v[1] && String(v[1])[0] === '~' ? A.atras() : pinta(); };
