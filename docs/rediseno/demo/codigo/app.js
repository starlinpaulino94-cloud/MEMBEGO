// Estado, navegación y acciones de la demo.
let tocado;
const LLAVE = 'membego-demo-2';
let S, capa = null, tmr;
const nuevo = () => ({ v: 1, rol: 'cli', emp: 'ct', nav: { cli: [['inicio']], emp: [['inicio']], adm: [['resumen']], mos: [['inicio']], ven: [['inicio']] }, f: {}, notas: {}, db: { ...datosIniciales(), ...masDatos() } });
const ROLES = { cli: ['Cliente', CLI], emp: ['Empresa', EMP], adm: ['Administración', ADM], mos: ['Mostrador', MOS], ven: ['Vendedor', VEN] };
const $ = q => document.querySelector(q);
const ahora = () => S.nav[S.rol].at(-1);
const clave = () => S.rol + '.' + ahora()[0];
// Presentar: #celular enseña solo el teléfono y #empresa solo el panel. Las pestañas abiertas comparten los datos.
const vistaP = () => ({ '#celular': 'cli', '#empresa': 'emp' }[location.hash]);
let PRES = vistaP(), ultDb = '';
const guarda = () => { try { const t = JSON.stringify(S.db); if (t !== ultDb) { ultDb = t; localStorage.setItem(LLAVE + '-db', t); } if (!PRES) localStorage.setItem(LLAVE, JSON.stringify(S)); } catch { /* sin almacenamiento la demo funciona igual */ } };
const acomoda = () => { const c = document.body.classList; c.toggle('pres', !!PRES); c.toggle('cel', !!PRES && /cli|ven/.test(S.rol)); document.body.style.setProperty('--z', Math.max(.5, Math.min(2.2, (innerHeight - 28) / 880, (innerWidth - 24) / 408)).toFixed(3)); const h = /cli|ven/.test(S.rol) ? '#celular' : '#empresa'; $('#btnPres').href = (location.protocol === 'file:' ? '' : 'https://claude.ai/artifact/QYkqcXgzNz5nyKKnr9HZ8M') + h; };
addEventListener('resize', () => S && acomoda());
addEventListener('hashchange', () => { PRES = vistaP(); if (PRES) S.rol = PRES; S.hoja = null; capa = null; pinta(1); });
addEventListener('storage', ev => {
  if (ev.key !== LLAVE + '-db' || !ev.newValue || ev.newValue === ultDb || !S) return;
  const a = D(), av = a.avs[0]?.t, np = a.seq; ultDb = ev.newValue; S.db = JSON.parse(ev.newValue);
  try { pinta(); } catch { S.hoja = null; pinta(1); }
  const p = D().peds[0]; if (/cli/.test(S.rol) && D().avs[0]?.nv && D().avs[0].t !== av) toast(D().avs[0].t); else if (/emp|mos/.test(S.rol) && D().seq > np && p?.e === S.emp) toast(`Pedido nuevo de ${p.cli}`);
});
let tpres; const asoma = () => { if (!PRES) return; $('#pres').classList.add('on'); clearTimeout(tpres); tpres = setTimeout(() => $('#pres').classList.remove('on'), 2600); };
addEventListener('mousemove', asoma);
const toast = t => { const o = $('#toast'); o.textContent = t; const q = $('.tel')?.getBoundingClientRect(); o.style.bottom = q ? '' : '28px'; o.style.left = q ? q.left + q.width / 2 + 'px' : '50%'; o.classList.add('on'); clearTimeout(tmr); tmr = setTimeout(() => o.classList.remove('on'), 2600); };
const log = t => D().log.unshift(['Hoy', t]);
const avisa = (t, go) => D().avs.unshift({ t, d: 'Ahora', go, nv: 1 });
const limpia = (...k) => k.forEach(x => delete S.f[x]);

const MEMP = [['inicio', 'Inicio'], ['pedidos', 'Pedidos'], ['productos', 'Productos'], ['ofertas', 'Ofertas'], ['membresias', 'Membresías'], ['clientes', 'Clientes'], ['marketing', 'Marketing'], ['reportes', 'Reportes'], ['ajustes', 'Ajustes']];
const MADM = [['resumen', 'Resumen'], ['empresas', 'Empresas'], ['pedidos', 'Pedidos y reclamos'], ['categorias', 'Categorías y portada'], ['acuerdos', 'Compras y acuerdos'], ['usuarios', 'Usuarios'], ['dinero', 'Dinero'], ['analitica', 'Analítica'], ['soporte', 'Soporte'], ['sistema', 'Sistema']];
const MMOS = [['inicio', 'Escanear QR'], ['app_caja', 'Caja'], ['cj_cierre', 'Apertura y cierre'], ['cj_movs', 'Efectivo'], ['pedidos', 'Pedidos'], ['app_mesas', 'Mesas y reservas'], ['visitas', 'Visitas de hoy'], ['app_carwash', 'Cola de vehículos'], ['micuenta', 'Mi acceso']];
const NOMSUB = { app_mesas: 'Hoy', banners: 'Portada', pedidos: 'Pedidos', porvalidar: 'Por validar', escanear: 'Escanear QR', comprobantes: 'Comprobantes', plantillas_plan: 'Plantillas', membresias: 'Planes', clientes: 'Directorio', recompensas_seg: 'Recompensas', reportes: 'Resumen', r_membresias: 'Membresías', r_clientes: 'Clientes', r_citas: 'Citas', r_promociones: 'Promociones', dinero: 'Mi cuenta', ajustes: 'Tienda', pagina: 'Página', permisos: 'Permisos', app_carwash: 'Cola', app_citas: 'Agenda', app_caja: 'Cobrar', app_excursiones: 'Salidas', app_prospectos: 'Etapas', app_inventario: 'Existencias', app_integraciones: 'Aplicaciones', app_entregas: 'Resumen', in_reportes: 'Reportes', ex_reportes: 'Reportes', cw_reportes: 'Reporte', ruleta: 'Ruleta', acuerdos: 'Acuerdos', categorias: 'Portada', sistema: 'General', analitica: 'Analítica', cobros: 'Cobros', a_reportes: 'Reportes' };
const PADRE = { banner: 'banners', pedido: 'pedidos', producto: 'productos', oferta: 'ofertas', plan: 'membresias', cliente: 'clientes', empresa: 'empresas', reclamo: 'pedidos', acuerdo: 'acuerdos', ticket: 'soporte' };

// Índice de pantallas por sección.
const GRU = { cli: [['Comprar', ['inicio', 'buscar', 'vistos', 'categorias', 'categoria', 'ofertas', 'promo', 'producto', 'tienda', 'cerca', 'excursiones', 'excursion', 'pagaexc', 'campana', 'carrito', 'compartido', 'pagar', 'listo', 'compram', 'pago']], ['Mis cosas', ['cuenta', 'opciones', 'pedidos', 'pedido', 'compras', 'beneficios', 'agendar', 'membresias', 'mimembresia', 'planes', 'plan', 'guardados', 'negocios', 'siguiendo', 'vehiculos']], ['Ahorra y gana', ['qr', 'puntos', 'cupones', 'bonos', 'ruleta', 'invita', 'regalos', 'regalar']], ['Mi actividad', ['citas', 'mesa', 'reserva', 'boletos', 'visitas', 'pagos', 'tarjetas', 'comprobante', 'factura', 'historial', 'avisos', 'novedades']], ['Cuenta', ['ajustes', 'perfil', 'ubicacion', 'direcciones', 'intereses', 'identidad', 'contrasena', 'guia', 'ayuda', 'vender', 'eliminar']], ['Entrar y página web', ['acceso', 'registro', 'confirma', 'recuperar', 'nuevaclave', 'bienvenida', 'invitacion', 'web', 'blog', 'contacto', 'descargar', 'legal', 'sinred', 'piezas']]] };
const grupos = r => { if (GRU[r]) return GRU[r]; const R = ROLES[r][1]; if (!SUB[r]) return [['Pantallas', Object.keys(R)]]; const M = Object.fromEntries([...MEMP, ...MADM, ...APPS.map(a => ['app_' + a[0], a[1]])]), us = new Set(Object.values(SUB[r]).flat()), so = Object.keys(R).filter(k => !us.has(k)); const out = Object.entries(SUB[r]).map(([k, l]) => [k === 'marketing' ? 'Marketing' : (r === 'adm' ? Object.fromEntries(MADM) : M)[k] || R[k][0], [...l, ...so.filter(x => l.includes(PADRE[x]) && x !== 'marketing')]]); const ya = new Set(out.flatMap(x => x[1])); return [['General', so.filter(k => !ya.has(k))], ...out]; };
const total = () => Object.values(ROLES).reduce((s, r) => s + Object.keys(r[1]).length, 0);
const esNueva = (r, k) => !(ANTES[r] || []).includes(k);
function lado() {
  const R = ROLES[S.rol][1], a = ahora()[0], n = S.notas[clave()] || {}, h = Object.values(S.notas).filter(x => x.v || x.t).length;
  return `<div><h2>${R[a][0]}</h2><p class="mut sm" style="margin-top:4px">¿Qué hacemos con esta pantalla?</p></div>
  <div class="voto"><button class="q" aria-pressed="${n.v === 'q'}" data-do="voto:q">Se queda</button><button class="k" aria-pressed="${n.v === 'k'}" data-do="voto:k">Cambiar</button></div>
  <label class="fl">Tu nota<textarea class="in" id="f-nota" data-nota="1" rows="3" placeholder="Qué te gusta o qué cambiarías">${e(n.t)}</textarea></label>
  <button class="cta" data-do="copianotas" ${h ? '' : 'disabled'}>Copiar mis notas${h ? ` (${h})` : ''}</button>
  <p class="mut sm">Pégalas en el chat y con eso hago los cambios.</p>
  <button class="cta o" data-do="mapa">¿Dónde quedó cada función?</button>
  <h3>${ROLES[S.rol][0]}: ${Object.keys(R).length} pantallas</h3>
  <div class="li" style="padding:0;border:0;min-height:40px"><span class="x sm">Solo las que agregué ahora</span>${sw('set:snu:' + (S.f.snu ? '' : 1), S.f.snu, 'Solo las nuevas')}</div>
  ${grupos(S.rol).map(([g, l]) => { const q = l.filter(k => R[k] && (!S.f.snu || esNueva(S.rol, k))); return q.length ? `<div><h4>${e(g)}</h4><div class="idx">${q.map(k => { const o = S.notas[S.rol + '.' + k]; return `<button class="${k === a ? 'on' : ''}" data-do="salta:${k}">${o?.v ? `<i class="${o.v}"></i>` : ''}${e(R[k][0].replace('App: ', ''))}${o?.v ? `<span style="position:absolute;clip-path:inset(50%)">${o.v === 'q' ? 'se queda' : 'cambiar'}</span>` : ''}</button>`; }).join('')}</div></div>` : ''; }).join('')}
  <button class="lnk" data-do="reinicia">Empezar la demo de cero</button><p class="mut sm">Negocios, precios y personas son ejemplos. Nada de esto toca la app real.</p>`;
}

let primera = 1, quieta = 0, toco = 0;
// El encabezado toma el color de la tarjeta que se está viendo.
function portada() {
  const h = $('#hero'), c = $('.tel'), sc = $('.scr'); if (!c) return; let ant = sc.scrollTop; const g = $('#gal') || $('.portada'); sc.onscroll = () => { const y = sc.scrollTop; if (g) c.classList.toggle('baja', y > g.offsetHeight - 110); if (Math.abs(y - ant) > 8) { $('.vivo')?.classList.toggle('fuera', y > ant && y > 120); ant = y; } }; if (g) c.classList.toggle('baja', sc.scrollTop > g.offsetHeight - 110); if (!$('#cielo')) return;
  if (!h) { c.style.setProperty('--hc', '#4B1FD1'); c.style.setProperty('--hi', '#fff'); $('.sbar').classList.add('cl'); return; }
  const mira = () => { const w = h.firstElementChild.offsetWidth + 12, i = Math.min(h.children.length - 1, Math.round(h.scrollLeft / w)), f = h.children[i].dataset.f, [R, G, B] = [1, 3, 5].map(n => parseInt(f.slice(n, n + 2), 16)), clara = (R * 299 + G * 587 + B * 114) / 1000 > 150; c.style.setProperty('--hc', f); c.style.setProperty('--hi', clara ? '#15101F' : '#fff'); $('.sbar').classList.toggle('cl', !clara); document.querySelectorAll('.puntos i').forEach((x, n) => x.classList.toggle('on', n === i)); };
  h.onscroll = mira; h.onpointerdown = () => { toco = Date.now(); }; mira();
}
function reloj() {
  const q = $('.reloj'); if (!q) return; const a = new Date(), f = new Date(a); f.setHours(24, 0, 0, 0); const t = Math.floor((f - a) / 1000), z = n => String(n).padStart(2, '0');
  q.querySelector('[data-r=h]').textContent = z(Math.floor(t / 3600)); q.querySelector('[data-r=m]').textContent = z(Math.floor(t / 60) % 60); q.querySelector('[data-r=s]').textContent = z(t % 60);
}
const calma = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
setInterval(reloj, 1000);
setInterval(() => { const h = $('#hero'); if (!h || document.hidden || calma() || Date.now() - toco < 12000 || $('.scr').scrollTop > 300 || S.hoja || capa) return; const w = h.firstElementChild.offsetWidth + 12, u = h.scrollLeft + h.clientWidth >= h.scrollWidth - 20; h.scrollTo({ left: u ? 0 : h.scrollLeft + w, behavior: 'smooth' }); }, 5200);
// La foto tocada crece hasta ser la foto de la ficha.
function crece(de, pinta1) {
  if (!document.startViewTransition || calma() || !de) return pinta1();
  de.style.viewTransitionName = 'foto'; quieta = 1;
  const t = document.startViewTransition(() => { pinta1(); quieta = 0; const g = $('#gal .ph'); if (g) g.style.viewTransitionName = 'foto'; });
  t.finished.finally(() => { const g = $('#gal .ph'); if (g) g.style.viewTransitionName = ''; });
}
function vuela(id) {
  const o = document.querySelector('#gal .ph') || document.querySelector(`[data-do="agregar:${id}"]`)?.closest('.p')?.querySelector('.ph'), d = $('#bolsa') || document.querySelector('.tab [data-do="ir:carrito"]'); if (!o || !d || calma()) return;
  const a = o.getBoundingClientRect(), b = d.getBoundingClientRect(), n = document.createElement('img'); n.src = img(prod(id).img); n.alt = ''; n.style.cssText = `position:fixed;left:${a.left + a.width / 2 - 60}px;top:${a.top + a.height / 2 - 60}px;width:120px;height:120px;object-fit:cover;border-radius:36px;z-index:60;pointer-events:none`; document.body.append(n);
  const x = b.left + b.width / 2 - a.left - a.width / 2, y = b.top + b.height / 2 - a.top - a.height / 2;
  n.animate([{ transform: 'none' }, { transform: `translate(${x * .4}px,${y * .4 - 70}px) scale(.7)`, offset: .45 }, { transform: `translate(${x}px,${y}px) scale(.12)`, opacity: .6 }], { duration: 560, easing: 'cubic-bezier(.4,0,.6,1)' }).onfinish = () => n.remove();
}
function pinta(arriba) {
  acomoda(); const [v, p] = ahora(), R = ROLES[S.rol][1], ant = $('.scr,.cont'), y = ant?.scrollTop || 0, hx = $('#hero')?.scrollLeft || 0, gx = $('#gal')?.scrollLeft || 0, foco = document.activeElement?.id, sel0 = document.activeElement?.selectionStart, yl = $('.movil>.lado')?.scrollTop || 0, yc = $('#capa .lado')?.scrollTop || 0;
  $('#roles').innerHTML = Object.entries(ROLES).map(([k, r]) => `<button aria-pressed="${S.rol === k}" data-do="rol:${k}">${r[0]}</button>`).join('');
  { const o = $('#roles [aria-pressed=true]'); if (o && arriba) $('#roles').scrollLeft = o.offsetLeft - $('#roles').offsetLeft - 90; }
  let cu; try { cu = R[v][1](p); } catch (er) { console.error(er); cu = '<div class="vacio"><h3>Esta pantalla ya no tiene datos</h3><button class="pill" data-do="atras">Volver</button></div>'; }
  if (S.rol === 'cli' || S.rol === 'ven') {
    const ven = S.rol === 'ven'; const [cu1, fijo = ''] = cu.split('<!--fijo-->'), sin = !ven && ['producto', 'excursion', 'pagar', 'plan', 'promo', 'acceso', 'listo', 'bienvenida', 'invitacion', 'registro', 'confirma', 'nuevaclave', 'recuperar', 'web', 'sinred'].includes(v) || (v === 'buscar' && !S.f.bm) || (v === 'carrito' && D().cart.length), foto1 = v === 'producto' ? (prod(p) || prod('pizza')).img : '', claro = (ven ? v === 'inicio' : ['qr', 'listo', 'tienda', 'pedido', 'acceso', 'bienvenida', 'invitacion', 'web', 'ruleta'].includes(v) || (['beneficios', 'boletos'].includes(v) && p)) || (window.OSC || []).includes(foto1), nc = D().cart.reduce((s, i) => s + i.q, 0), t = { inicio: 'inicio', categorias: 'categorias', categoria: 'categorias', qr: 'qr', carrito: 'carrito', pagar: 'carrito', compartido: 'carrito', cuenta: 'cuenta', pedidos: 'cuenta', pedido: 'cuenta', membresias: 'cuenta', ajustes: 'cuenta', citas: 'cuenta', cupones: 'cuenta', guardados: 'cuenta' }[v] || (GRU.cli.slice(1, 5).some(g => g[1].includes(v)) ? 'cuenta' : '');
    $('#stage').innerHTML = `<div class="movil"><div class="tel ${sin ? 'sin' : ''} ${v === 'inicio' && !ven ? 'inic' : ''} ${['producto', 'excursion', 'mimembresia', 'tienda', 'pedido'].includes(v) || (v === 'beneficios' && p) ? 'alto' : ''}"><div class="techo" aria-hidden="true"><span>${v === 'producto' ? e((prod(p) || prod('pizza')).n) : v === 'tienda' ? e(emp(p || 'ct').n) : v === 'pedido' ? 'Tu pedido' : v === 'excursion' ? 'Buceo con tortugas' : v === 'mimembresia' ? 'Mi membresía' : ''}</span></div><div class="sbar ${claro ? 'cl' : ''}" aria-hidden="true"><span>${new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).replace(/ .*/, '')}</span><svg width="54" height="14" viewBox="0 0 54 14" fill="currentColor"><path d="M0 9h3v5H0zM5 6h3v8H5zM10 3h3v11h-3zM15 0h3v14h-3z"/><rect x="26" y="1" width="23" height="12" rx="4" fill="none" stroke="currentColor" stroke-width="1.6"/><rect x="28.5" y="3.500" width="15" height="7" rx="2"/><rect x="50.500" y="5" width="2" height="4" rx="1"/></svg></div><div class="scr ${arriba && !quieta ? 'entra' : ''}">${cu1}${ven ? '' : vitDe(v, p)}</div>${fijo}${v === 'inicio' && !ven ? vivo() : ''}<nav class="tab" aria-label="Principal">${(ven ? [['reservas', 'Reservas', 'bolsa'], ['dinero', 'Dinero', 'rayo'], ['inicio', 'Mi QR', 'qr'], ['metas', 'Metas', 'est'], ['cuenta', 'Cuenta', 'yo']] : [['inicio', 'Inicio', 'casa'], ['categorias', 'Explorar', 'cat'], ['qr', 'Mi QR', 'qr'], ['carrito', 'Carrito', 'car'], ['cuenta', 'Cuenta', 'yo']]).map(([i, n, c]) => `<button class="${(ven ? v : t) === i ? 'on' : ''} ${c === 'qr' ? 'qrb' : ''}" data-do="ir:${i}">${c === 'qr' ? `<i>${ic(c, 25)}</i>` : ic(c, 21, t === i && c === 'casa')}${i === 'carrito' && nc ? `<span class="num">${nc}</span>` : ''}${n}</button>`).join('')}</nav>${S.hoja ? `<div class="sheet" data-do="cierra"><div role="dialog" aria-modal="true" data-quieto="1"><button class="ico" style="margin:-8px -7px -11px auto" data-do="cierra" aria-label="Cerrar">${ic('x')}</button>${HOJAS[S.hoja[0]](S.hoja[1])}</div></div>` : ''}${primera ? `<div class="splash"><img src="${img('logo')}" alt=""></div>` : ''}</div><aside class="lado" aria-label="Pantallas y notas">${lado()}</aside></div>`;
    primera = 0;
  } else {
    const M = S.rol === 'emp' ? MEMP : S.rol === 'mos' ? MMOS : MADM, R1 = S.rol, sec = padreDe(R1, v) || padreDe(R1, PADRE[v]), ac = R1 === 'mos' ? (v === 'pedido' ? 'pedidos' : v) : sec || PADRE[v] || v, d = D();
    const pend = S.rol !== 'adm' ? { pedidos: mios().filter(x => x.est === 'nuevo').length } : { empresas: d.emps.filter(x => x.est === 'pendiente').length, pedidos: d.recs.filter(x => x.est === 'abierto').length, acuerdos: d.acs.filter(x => x.est === 'propuesto').length, soporte: d.tks.filter(x => x.est === 'abierto').length };
    const bt = ([i, n]) => `<button class="${ac === i ? 'on' : ''}" data-do="ir:${i}">${n}${pend[i] ? `<span class="n">${pend[i]}</span>` : ''}</button>`;
    const ym = $('.menu')?.scrollLeft || 0;
    const tiras = sec && SUB[R1][sec].length > 1 ? `<nav class="subs" aria-label="Secciones">${SUB[R1][sec].map(k => `<button class="${v === k || (PADRE[v] === k && !SUB[R1][sec].includes(v)) ? 'on' : ''}" data-do="ir:${k}">${e(NOMSUB[k] || (R1 === 'emp' ? EMP : ADM)[k][0])}</button>`).join('')}</nav>` : ''; const sx = $('.subs')?.scrollLeft || 0;
    $('#stage').innerHTML = `<div class="pan"><nav class="menu" aria-label="Menú">${S.rol !== 'adm' ? `<select class="in" id="f-emp" data-emp="1" aria-label="Empresa">${d.emps.filter(x => x.est === 'activa').map(x => `<option value="${x.id}" ${x.id === S.emp ? 'selected' : ''}>${e(x.n)}</option>`).join('')}</select>` : ''}${M.map(bt).join('')}${S.rol === 'emp' ? `<p>Aplicaciones</p>${APPS.filter(a => yo().apps.includes(a[0])).map(a => bt(['app_' + a[0], a[1]])).join('')}<button class="${v === 'aplicaciones' ? 'on' : ''}" style="color:#fff" data-do="ir:aplicaciones">Agregar aplicación</button>` : ''}</nav><main class="cont"><div>${tiras}${cu}</div></main></div>`;
    const sb = $('.subs'); if (sb) { sb.scrollLeft = sx; const o = sb.querySelector('.on'); if (o && arriba) sb.scrollLeft = Math.max(0, o.offsetLeft - sb.offsetLeft - 80); }
    const mn = $('.menu'), on = mn.querySelector('button.on'); mn.scrollLeft = ym;
    if (on && mn.scrollWidth > mn.clientWidth && arriba) mn.scrollLeft = on.offsetLeft + on.offsetWidth < mn.clientWidth ? 0 : on.offsetLeft - mn.offsetLeft - 60;
    // En el teléfono las tablas se ven como fichas y cada dato lleva su nombre.
    document.querySelectorAll('.cont table').forEach(t => { const h = [...t.querySelectorAll('th')].map(x => x.textContent); t.querySelectorAll('tbody tr').forEach(r => [...r.children].forEach((c, i) => { if (h[i]) c.dataset.l = h[i]; })); });
  }
  const s = $('.scr,.cont'); s.scrollTop = arriba ? 0 : y; if ($('#hero') && !arriba) $('#hero').scrollLeft = hx; if ($('#gal') && !arriba) $('#gal').scrollLeft = gx; portada(); reloj(); if ($('.movil>.lado')) $('.movil>.lado').scrollTop = yl;
  $('#capa').innerHTML = capa === 'mapa' ? mapa() : capa ? `<div class="velo" data-do="panel"><aside class="lado" role="dialog" aria-label="Pantallas y notas" data-quieto="1"><button class="lnk" data-do="panel">Cerrar</button>${lado()}</aside></div>` : '';
  if ($('#capa .lado')) $('#capa .lado').scrollTop = yc;
  if (foco) { const f = document.getElementById(foco); if (f) { f.focus({ preventScroll: true }); try { if (sel0 != null) f.setSelectionRange(sel0, sel0); } catch { /* los campos de número no lo permiten */ } } }
  guarda();
}
const ir = (v, p) => { if (v === 'marketing') v = 'campanas'; if (S.rol === 'emp' && VIEJAS.includes(v)) v = 'ofertas'; if (!ROLES[S.rol][1][v]) return toast('Eso se hace desde el panel de la empresa'); const n = S.nav[S.rol]; if (['inicio', 'resumen'].includes(v)) n.length = 0; if (S.rol === 'cli' && v === 'producto') vio(p); n.push(p === undefined ? [v] : [v, p]); if (n.length > 30) n.shift(); S.hoja = null; pinta(1); };
const camb = (id, est) => {
  const p = D().peds.find(x => x.id == id), m = emp(p.e).n, lo = p.ent === 'local', r = lo && resvP(p); if (est === 'llego') { llego(p); toast(`Mesa ${p.lug.mesa}`); return; } p.est = est;
  if (r && est === 'ok') r.est = 'Terminada'; if (r && est === 'no') r.ped = null;
  if (est === 'no') p.its.forEach(i => { const q = prod(i.p); if (!q.srv) q.st += i.q; });
  if (p.cli === YO) avisa((lo && { prep: espera(p) ? `${m} aceptó tu pedido y te espera` : `${m} está preparando tu pedido`, listo: `Tu pedido de ${m} ya está en la mesa` }[est]) || { prep: p.ent === 'cita' ? `${m} confirmó tu cita` : `${m} está preparando tu pedido`, camino: `Tu pedido de ${m} va en camino`, listo: `Tu pedido de ${m} está listo para recoger`, ok: `¿Qué te pareció ${m}? Califica tu pedido`, no: `Se canceló tu pedido de ${m}` }[est], ['pedido', p.id]);
  toast({ prep: 'Pedido aceptado', camino: 'Pedido enviado', listo: lo ? 'Servido en la mesa' : 'El cliente ya puede recogerlo', ok: 'Pedido terminado', no: 'Pedido cancelado' }[est]);
};
const crea = (k, its, ent, x = {}) => { const id = D().seq++; D().peds.unshift({ id, e: k, its, ent, env: ent === 'casa' ? emp(k).envio : 0, pago: pagoDe([k]), est: 'nuevo', cli: YO, f: 'Hoy, ' + new Date().toLocaleTimeString('es-DO', { hour: 'numeric', minute: '2-digit' }), dir: D().dirs[D().dir]?.d, ...x }); its.forEach(i => { const p = prod(i.p), o = oferta(p); if (!p.srv) p.st = Math.max(0, p.st - i.q); if (o?.t === 'cupo') o.vend = Math.min(o.cant, o.vend + i.q); }); log(`${YO} hizo el pedido ${id} en ${emp(k).n}`); return id; };
const valida = c => {
  c = c.trim(); const d = D(), m = d.mems.find(x => 'm-' + x.plan.toLowerCase() === c.toLowerCase()), bn = d.bens.find(x => x.id.toLowerCase() === c.toLowerCase()), k = d.cups.find(x => x.id.toLowerCase() === c.toLowerCase()), p = d.peds.find(x => 'p-' + x.id === c.toLowerCase());
  if (m) { const l = plan(m.plan); if (l.e !== S.emp) return [0, 'Esa membresía es de otro negocio.']; if (m.q < 1) return [0, 'Ya usó todo lo de este mes.']; m.q--; avisa(`Usaste tu membresía en ${yo().n}`, ['qr']); const ex = alCanjear(); return [1, `Válida. Marta Pérez, ${l.n}. Le quedan ${m.q} ${l.un}.${ex.length ? ` También se le entregó: ${ex.join(', ')}.` : ''}`]; }
  if (bn) { if (bn.e !== S.emp) return [0, 'Ese beneficio es de otro negocio.']; if (bn.est !== 'Activa') return [0, 'Ese beneficio no está activo.']; if (--bn.q < 1) bn.est = 'Usada'; d.pts += 10; avisa(`Usaste ${bn.t}`, ['beneficios', bn.id]); const uo = d.uof.find(x => x.id === bn.u); if (uo) uo.us = (uo.us || 0) + 1; const ex = alCanjear(); return [1, `Válido: ${bn.t}. Le quedan ${bn.q}.${ex.length ? ` También se le entregó: ${ex.join(', ')}.` : ''}`]; }
  if (k) { if (k.e !== S.emp) return [0, 'Ese cupón es de otro negocio.']; if (k.us) return [0, 'Ese cupón ya se usó.']; k.us = 1; return [1, `Cupón válido: ${k.t}.`]; }
  if (p) { if (p.e !== S.emp) return [0, 'Ese pedido es de otro negocio.']; if (espera(p)) { llego(p); return [1, `${p.cli} llegó. Mesa ${p.lug.mesa}.`]; } if (!['listo', 'prep'].includes(p.est)) return [0, 'Ese pedido no está listo o ya se entregó.']; camb(p.id, 'ok'); return [1, `Pedido ${p.id} entregado a ${p.cli}.`]; }
  const rv = d.resv.find(x => x.id.toLowerCase() === c.toLowerCase()); if (rv) { if (rv.e !== S.emp) return [0, 'Esa reserva es de otro negocio.']; if (rv.est !== 'Confirmada') return [0, `Esa reserva está: ${rv.est.toLowerCase()}.`]; const q = rv.ped && d.peds.find(x => x.id === rv.ped); rv.est = 'En la mesa'; if (q) llego(q); return [1, `${rv.cli} llegó. Mesa ${rv.mesa}, ${personas(rv.per)}.`]; }
  return [0, 'No encontramos ese código.'];
};
const alCarrito = id => { const c = D().cart, p = prod(id), op = p.op ? (p.op.includes(S.f.op) ? S.f.op : p.op[0]) : '', i = c.find(x => x.p === id && (x.op || '') === op); if (i) { i.q = i.no && S.nav.cli.length ? Math.max(i.q, 1) : Math.min(p.st, i.q + 1); i.no = 0; } else c.push({ p: id, q: 1, op, pz: precio(p).m }); };

function mapa() {
  const q = (S.f.mpq || '').toLowerCase(), n = Object.values(COB).flat().reduce((s, x) => s + x[2].split(' ').length, 0);
  return `<div class="velo" data-do="mapa"><aside class="lado ancho" role="dialog" aria-label="Dónde quedó cada función" data-quieto="1"><div class="fila entre"><h2>Dónde quedó cada función</h2><button class="ico" data-do="mapa" aria-label="Cerrar">${ic('x')}</button></div><p class="mut">Tu sistema tiene ${n} pantallas. Todas tienen su lugar aquí. Toca una función para abrirla.</p><input class="in" id="f-mpq" data-f="mpq" data-live="1" aria-label="Buscar función" placeholder="Buscar una función" value="${e(S.f.mpq)}">${Object.entries(COB).map(([g, l]) => { const v = l.filter(x => !q || (x[0] + g).toLowerCase().includes(q)); return v.length ? `<div><h3>${g}</h3><div class="mpl">${v.map(([t, d]) => { const [r, k, x] = d.split(':'); return `<button data-do="lleva:${d}"><b>${e(t)}</b><span class="mut sm">${ROLES[r][0]}${padreDe(r, k) ? `, ${e(NOMSUB[padreDe(r, k)] && r === 'adm' ? Object.fromEntries(MADM)[padreDe(r, k)] : Object.fromEntries([...MEMP, ...APPS.map(a => ['app_' + a[0], a[1]])])[padreDe(r, k)] || '')}` : ''}: ${e(ROLES[r][1][k][0].replace('App: ', ''))}</span></button>`; }).join('')}</div></div>` : ''; }).join('') || '<p>No hay ninguna con ese nombre.</p>'}</aside></div>`;
}
const A = {
  pantalla: () => { const d = document; if (d.fullscreenElement) return d.exitFullscreen(); (d.documentElement.requestFullscreen?.() || Promise.reject()).catch(() => toast('Presiona F11 para verla en grande')); },
  mapa: () => { capa = capa === 'mapa' ? null : 'mapa'; pinta(); }, lleva: (r, k, x) => { capa = null; S.rol = r; if (r === 'emp') S.emp = /^app_exc|^ex_/.test(k) ? 'ma' : /^app_ent|^en_|^app_mes|^ms_/.test(k) ? 'fo' : /^app_inv|^in_/.test(k) ? 'pf' : 'ct'; if (k === 'oferta') limpiaU(); A.salta(k); if (x) { S.f.ofc = x; pinta(1); } },
  cliver: () => { S.rol = 'cli'; ir('tienda', S.emp); },
  rol: r => { S.rol = r; S.hoja = null; capa = null; pinta(1); },
  ir: (v, ...p) => { if (v === 'carrito' || v === 'pagar') limpia('cmn', 'cad'); if (S.rol === 'cli' && v === 'buscar') { limpia('busca', 'bm', 'bfo'); ir(v); return enfoca(); } if (S.rol === 'cli' && v === 'producto') limpia('op', 'dia', 'hora'); if (S.rol === 'emp' && v === 'producto') limpia('pn', 'pp', 'ps', 'pc', 'pd', 'img', 'srv'); if (v === 'tienda') limpia('tt'); if (v === 'escanear') limpia('cod', 'resq'); if (S.rol !== 'cli' && S.rol !== 'ven') { for (let i = 0; i < 12; i++) limpia('z' + i); limpia('zt', 'zd', 'zq', 'pgt'); } if (v === 'ofertas') limpia('oft'); if (S.rol === 'emp' && v === 'oferta') limpiaU(); if (v === 'ruleta') limpia('premio'); const va = () => ir(v, p.length ? p.join(':') : undefined); if (S.rol === 'cli' && v === 'producto') crece(tocado?.querySelector('.ph') || tocado?.closest('.p')?.querySelector('.ph'), va); else va(); },
  salta: v => { capa = null; if (v === 'buscar') limpia('busca', 'bm', 'bfo'); if (v === 'oferta') limpiaU(); if (v === 'producto' && S.rol === 'emp') limpia('pn', 'pp', 'ps', 'pc', 'pd', 'pv', 'img', 'srv'); for (let i = 0; i < 12; i++) limpia('z' + i); limpia('zt', 'zd', 'oft', 'premio', 'bnq'); ir(v, v === 'producto' && S.rol === 'emp' ? 'nuevo' : v === 'cliente' ? YO : undefined); },
  atras: () => { const n = S.nav[S.rol]; n.pop(); if (!n.length) n.push([S.rol === 'adm' ? 'resumen' : 'inicio']); S.hoja = null; pinta(1); },
  set: (k, v) => { S.f[k] = /^(srv|est|hora|od)$/.test(k) ? +v : v; pinta(); },
  pref: k => { S.f[k] = (S.f[k] ?? (/^av/.test(k) ? 1 : 0)) ? 0 : 1; pinta(); },
  cat: c => { S.f.cat = c; pinta(1); },
  hero: d => { const h = $('#hero'); h.scrollBy({ left: ($('#hero').firstElementChild.offsetWidth + 12) * d, behavior: calma() ? 'auto' : 'smooth' }); },
  panel: () => { capa = capa ? null : 1; pinta(); },
  hoja: (h, i) => { S.hoja = [h, i]; limpia('est'); pinta(); }, cierra: () => { S.hoja = null; pinta(); },
  voto: v => { const n = S.notas[clave()] ??= {}; n.v = n.v === v ? '' : v; pinta(); },
  copianotas: () => { const o = r => Object.entries(S.notas).filter(([k, n]) => k.startsWith(r + '.') && (n.v || n.t)).map(([k, n]) => `- ${ROLES[r][1][k.split('.')[1]][0]}: ${n.v === 'q' ? 'SE QUEDA' : n.v === 'k' ? 'CAMBIAR' : 'Nota'}${n.t ? '. ' + n.t : ''}`); A.copiar('Mis notas de la demo de Membego\n' + Object.keys(ROLES).map(r => { const l = o(r); return l.length ? `\n${ROLES[r][0]}\n${l.join('\n')}` : ''; }).join('\n'), 'Notas copiadas. Pégalas en el chat.'); },
  copiar: (t, m) => navigator.clipboard.writeText(t).then(() => toast(m || 'Copiado')).catch(() => { capa = null; pinta(); $('#capa').innerHTML = `<div class="velo" data-do="cierracopia"><aside class="lado" data-quieto="1"><button class="lnk" data-do="cierracopia">Cerrar</button><h2>Copia este texto</h2><textarea class="in" rows="14" readonly id="cop">${e(t)}</textarea></aside></div>`; $('#cop').select(); }),
  cierracopia: () => pinta(), tst: (...t) => toast(t.join(':')),
  reinicia: () => { const n = S.notas; S = nuevo(); S.notas = n; reuneOfertas(); poneMesas(); poneMas(); capa = null; pinta(1); toast('Demo como nueva. Tus notas siguen guardadas.'); },
  // cliente
  fav: id => { const f = D().favs, i = f.indexOf(id); i < 0 ? f.push(id) : f.splice(i, 1); toast(i < 0 ? 'Guardado' : 'Quitado de guardados'); pinta(); },
  seguir: id => { const f = D().sig, i = f.indexOf(id); i < 0 ? f.push(id) : f.splice(i, 1); pinta(); },
  agregar: id => { alCarrito(id); toast('Agregado al carrito'); pinta(); vuela(id); },
  cant: (n, d) => { const c = D().cart, i = c[n]; if (+d > 0 && i.q >= prod(i.p).st) return toast('No quedan más'); i.q += +d; if (i.q < 1) c.splice(n, 1); pinta(); },
  reservar: id => { const p = prod(id), dia = S.f.dia || 'Mañana'; S.f.ult = [crea(p.e, [{ p: id, q: 1, pr: precio(p).m }], 'cita', { cita: `${dia}, ${HORAS[S.f.hora ?? 1]}` })]; ir('listo'); },
  obtener: id => { const p = D().promos.find(x => x.id === id); D().cups.unshift({ id: 'C-5050', t: p.t, e: p.e, ven: p.h, us: 0, pro: id }); toast('Cupón guardado en Mi QR'); pinta(); },
  unirme: id => { D().mems.push({ plan: id, q: plan(id).us, ven: 30 }); avisa(`Ya eres miembro de ${emp(plan(id).e).n}`, ['membresias']); log(`${YO} compró ${plan(id).n}`); toast('Listo, ya eres miembro'); pinta(); },
  cancelaPlan: id => { D().mems = D().mems.filter(m => m.plan !== id); toast('Plan cancelado'); S.hoja = null; pinta(); },
  dir: i => { D().dir = +i; toast('Dirección elegida'); pinta(); },
  aviso: i => { const a = D().avs[i]; a.nv = 0; ir(...a.go); },
  estado: (id, x) => { camb(id, x); pinta(); },
  // empresa
  probar: c => { S.f.cod = c; S.f.resq = valida(c); pinta(); },
  vis: id => { const p = prod(id); p.off = p.off ? 0 : 1; pinta(); }, ofon: id => { const o = D().ofs.find(x => x.id == id); o.on = o.on ? 0 : 1; pinta(); },
  pagarcom: () => { D().pagada[S.emp] = (D().pagada[S.emp] || 0) + deuda(S.emp); log(`${yo().n} reportó el pago de su comisión`); toast('Pago reportado'); pinta(); },
  cobro: c => { const l = yo().cobros, i = l.indexOf(c); i < 0 ? l.push(c) : l.splice(i, 1); pinta(); },
  app: a => { const l = yo().apps, i = l.indexOf(a); i < 0 ? l.push(a) : l.splice(i, 1); pinta(); },
  cola: i => { const c = D().cola[i]; c.e = c.e === 'Lavando' ? 'Listo' : 'Lavando'; pinta(); },
  caja: id => { const c = S.f.caja ??= {}; c[id] = (c[id] || 0) + 1; pinta(); }, cobrar: () => { S.f.caja = {}; toast('Venta cobrada'); pinta(); },
  repo: id => { prod(id).st += 10; toast('Entraron 10 unidades'); pinta(); },
  // administración
  apro: id => { const x = emp(id); x.est = 'activa'; x.esc ||= .1; log(`Se aprobó ${x.n}`); toast(`${x.n} ya está en la app`); pinta(); },
  recha: id => { const n = emp(id).n; D().emps = D().emps.filter(x => x.id !== id); log(`Se rechazó ${n}`); toast('Solicitud rechazada'); ir('empresas'); },
  susp: id => { const x = emp(id); x.est = x.est === 'activa' ? 'suspendida' : 'activa'; if (S.emp === id && x.est !== 'activa') S.emp = acts()[0].id; log(`${x.n}: ${ESTE[x.est][0].toLowerCase()}`); toast(x.est === 'activa' ? 'Activada otra vez' : 'Suspendida. Sus productos ya no se ven.'); pinta(); },
  verpanel: id => { if (emp(id).est !== 'activa') return toast('Actívala primero'); S.emp = id; S.nav.emp = [['inicio']]; A.rol('emp'); },
  resol: (id, ...t) => { const r = D().recs.find(x => x.id == id); r.est = 'ok'; r.res = t.join(':'); if (r.cli === YO) avisa('Resolvimos tu reclamo: ' + r.res, ['pedido', r.ped]); log(`Reclamo del pedido ${r.ped}: ${r.res}`); toast('Reclamo resuelto'); pinta(); },
  sube: i => { const p = D().port; i = +i; if (i) [p[i - 1], p[i]] = [p[i], p[i - 1]]; pinta(); }, porton: i => { const h = D().port[i]; h.on = h.on ? 0 : 1; pinta(); },
  acepta: id => { const a = D().acs.find(x => x.id == id); a.est = 'activo'; const n = a.nums || { c: 30, k: 1300, v: 1550 }, uo = D().uof.find(x => x.id === a.u); if (a.t !== 'Descuento patrocinado') { D().ofs.filter(o => o.p === a.p).forEach(o => { o.on = 0; const y = D().uof.find(z => z.o === o.id); if (y) y.est = 'Pausada'; }); const oid = Date.now() + 5; if (uo) Object.assign(uo, { est: 'Activa', o: oid }); else D().uof.unshift({ id: oid + 1, e: a.e, n: `${prod(a.p).n.split(',')[0]} a precio Membego`, img: prod(a.p).img, t: 'cupo', q: 'todos', w: `Hasta el ${enDias(30)}`, cu: 'fechas', est: 'Activa', o: oid, cfg: { uti: 'cupo', upr: a.p, uva: n.k, uca: n.c } }); D().ofs.push({ id: oid, rl: 1, t: 'cupo', p: a.p, v: n.v, costo: n.k, cant: n.c, vend: 0, q: 'todos', h: 30, on: 1 }); D().port.unshift({ id: Date.now(), t: `${prod(a.p).n.split(',')[0]} a ${rd(n.v)}`, img: prod(a.p).img, e: a.e, d: 'Precio Membego', b: 'Ver', cl: BL[prod(a.p).img] ? 1 : 0, f: fondo(prod(a.p)), go: ['producto', a.p], on: 1 }); } log(`Acuerdo activo con ${emp(a.e).n}`); toast('Activo. Ya sale en la portada del cliente.'); pinta(); },
  noacepta: id => { const a = D().acs.find(x => x.id == id); a.est = 'no'; const uo = D().uof.find(x => x.id === a.u); if (uo) uo.est = 'Rechazada'; pinta(); },
  com: d => { D().com = Math.min(20, Math.max(0, D().com + +d)); pinta(); }, cobrada: id => { D().pagada[id] = (D().pagada[id] || 0) + deuda(id); log(`${emp(id).n} pagó su comisión`); pinta(); },
  reg: k => { D().reg[k] = D().reg[k] ? 0 : 1; pinta(); }
};

// Formularios: el primer dato es el nombre del envío y el segundo su parámetro.
const F = {
  notacli: (...c) => { const n = c.join(':'); ((D().notcli ??= {})[n] ??= []).unshift(S.f.ncl); limpia('ncl'); toast('Nota guardada'); pinta(); },
  regalar: () => { toast(`Regalo enviado a ${S.f.rn}`); limpia('rn', 'rm'); ir('cupones'); },
  dir: () => { D().dirs.push({ n: S.f.dn, d: S.f.dd }); D().dir = D().dirs.length - 1; limpia('dn', 'dd'); toast('Dirección guardada'); pinta(); },
  ticket: () => { D().tks.unshift({ id: Date.now(), a: S.f.ta, de: YO, est: 'abierto', ms: [['ella', S.f.tm]] }); limpia('ta', 'tm'); toast('Mensaje enviado a Membego'); pinta(); },
  registro: () => { const f = S.f, n = f.gn, i = n.split(/\s+/).map(x => x[0]).join('').slice(0, 2).toUpperCase(); D().emps.push({ id: 'e' + Date.now(), n, i, col: '#4B1FD1', cov: 'perchero', cat: f.gc || D().cats[0].id, ciu: f.gz, est: 'pendiente', desc: f.gd, envio: 150, r: 0, hor: 'Lunes a sábado, 9:00 a. m. a 6:00 p. m.', apps: [], esc: 0, cobros: ['Efectivo', 'Transferencia'], equipo: [[f.gr, 'Dueño']], suc: [f.gz], mio: 1 }); log(`${n} envió su solicitud`); limpia('gn', 'gc', 'gd', 'gz', 'gr'); toast('Solicitud enviada. Apruébala en Administración.'); pinta(1); },
  perfil: () => toast('Datos guardados'), entrar: () => { toast('Bienvenida, Marta'); ir('inicio'); },
  calificar: id => { const p = D().peds.find(x => x.id == id), q = prod(p.its[0].p), n = S.f.est; p.cal = n; q.r = +(((q.r || 0) * q.nr + n) / (q.nr + 1)).toFixed(1); q.nr++; if (S.f.ct) D().res.unshift({ p: q.id, c: 'Marta P.', n, t: S.f.ct }); limpia('est', 'ct'); S.hoja = null; toast('Opinión publicada'); pinta(); },
  reclamar: id => { const p = D().peds.find(x => x.id == id); p.rec = 1; D().recs.unshift({ id: Date.now(), ped: p.id, m: S.f.rmo || 'Llegó dañado', d: S.f.rde, cli: YO, est: 'abierto' }); limpia('rmo', 'rde'); S.hoja = null; toast('Reclamo enviado'); pinta(); },
  codigo: () => { S.f.resq = valida(S.f.cod || ''); pinta(); },
  prod: id => { const f = S.f, p = prod(id), x = { n: f.pn ?? p?.n, pr: +(f.pp ?? p?.pr), st: +(f.ps ?? p?.st ?? 10), cat: f.pc ?? p?.cat ?? yo().cat, d: f.pd ?? p?.d ?? '', op: (f.pv ?? (p?.op || []).join(',')).split(',').map(x => x.trim()).filter(Boolean), img: f.img || p?.img || 'cafe', srv: f.srv ?? p?.srv ?? 0 }; if (!x.op.length) delete x.op; if (p) { delete p.op; Object.assign(p, x); } else { D().prods.unshift({ id: 'n' + Date.now(), e: S.emp, r: 0, nr: 0, ...x }); log(`${yo().n} publicó ${x.n}`); } toast(p ? 'Cambios guardados' : 'Publicado. Ya lo ve el cliente.'); limpia('pn', 'pp', 'ps', 'pc', 'pd', 'img', 'srv'); ir('productos'); },
  plan: () => { const f = S.f; D().planes.push({ id: 'pl' + Date.now(), e: S.emp, n: f.ln, pr: +f.lp, us: +(f.lu ?? 4), un: f.lq ?? (yo().cat === 'autos' ? 'lavados' : 'servicios'), inc: [`${f.lu ?? 4} ${f.lq ?? (yo().cat === 'autos' ? 'lavados' : 'servicios')} al mes`, '10 % menos en todo lo demás'] }); limpia('ln', 'lp', 'lu', 'lq'); toast('Plan publicado'); ir('membresias'); },
  grupo: () => { avisa(`${yo().n}: ${S.f.gm}`, ['tienda', S.emp]); limpia('gm'); toast('Aviso enviado. Lo ve el cliente en Avisos.'); pinta(); },
  msg: (...c) => { const n = c.join(':'); (D().chat[n] ??= []).push(['yo', S.f.mt]); if (n === YO) avisa(`${yo().n} te escribió: ${S.f.mt}`, ['tienda', S.emp]); limpia('mt'); pinta(); },
  ajustes: () => { const m = yo(), f = S.f; Object.assign(m, { n: f.an ?? m.n, desc: f.ad ?? m.desc, hor: f.ah ?? m.hor, envio: +(f.ae ?? m.envio) }); limpia('an', 'ad', 'ah', 'ae'); toast('Tienda actualizada'); pinta(); },
  suc: () => { yo().suc.push(S.f.sn); limpia('sn'); pinta(); }, equipo: () => { yo().equipo.push([S.f.qn, S.f.qr || 'Caja']); limpia('qn'); toast('Invitación enviada'); pinta(); },
  cola: () => { D().cola.push({ c: S.f.vc, s: 'Lavado premium', e: 'En espera' }); limpia('vc'); pinta(); },
  cat: () => { D().cats.push({ id: 'c' + Date.now(), n: S.f.cn, img: 'gafas', f: '#4B1FD1' }); limpia('cn'); toast('Categoría agregada'); pinta(); },
  acuerdo: () => { const f = S.f, t = f.at || 'Cupo Membego', p = prod(f.ap) || D().prods.find(p => emp(p.e).est === 'activa'), c = +(f.ac ?? 100), k = +(f.ak ?? Math.round(p.pr * .5)), v = +(f.av ?? Math.round(p.pr * .57)), a = { id: Date.now(), t, e: p.e, p: p.id, est: 'propuesto', nums: { c, k, v }, de: t === 'Descuento patrocinado' ? `Membego paga ${rd(k)} por cupón` : `${c} a ${rd(k)}, se venden a ${rd(v)}` }; if (t === 'Descuento patrocinado') Object.assign(a, { tope: +(f.av ?? v * 10), uso: 0 }); D().acs.unshift(a); limpia('at', 'ap', 'ac', 'ak', 'av'); S.nav.adm.push(['acuerdos']); A.acepta(a.id); },
  resp: id => { const t = D().tks.find(x => x.id == id); t.ms.push(['yo', S.f.rt]); t.est = 'ok'; if (t.de === YO) avisa('Membego respondió tu mensaje', ['ayuda']); limpia('rt'); toast('Respuesta enviada'); pinta(); }
};

Object.assign(A, MASA, MBUS, MCAR, MPOR, MLOC, MCOM, { avsno: () => { D().avs = []; toast('Avisos eliminados'); pinta(); } }); Object.assign(F, MASF, FPOR, FLOC, { cmsj: () => { S.f.cmsj = S.f.cmt; S.hoja = null; pinta(); }, buscar: () => A.sug($('#f-busca').value.trim() || $('#f-busca').placeholder) });
document.addEventListener('click', ev => {
  const b = ev.target.closest('[data-do]'); if (!b || b.disabled) return;
  if (ev.target.closest('[data-quieto]') && !ev.target.closest('[data-quieto]').contains(b)) return;
  tocado = b; const d = b.dataset.do, i = d.indexOf(':'), k = i < 0 ? d : d.slice(0, i), r = i < 0 ? [] : d.slice(i + 1).split(':');
  if (k === 'copiar') return A.copiar(r.join(':'));
  A[k]?.(...r);
});
document.addEventListener('submit', ev => { const f = ev.target.closest('[data-sub]'); if (!f) return; ev.preventDefault(); const [k, ...r] = f.dataset.sub.split(':'); f.querySelectorAll('[data-f]').forEach(x => { S.f[x.dataset.f] = x.value.trim(); }); F[k](...r); });
document.addEventListener('input', ev => {
  const x = ev.target; if (x.dataset.nota) { (S.notas[clave()] ??= {}).t = x.value; guarda(); return; }
  if (!x.dataset.f) return; S.f[x.dataset.f] = x.value; if (x.dataset.live) pinta(); else guarda();
});
document.addEventListener('change', ev => {
  const x = ev.target;
  if (x.dataset.nota) pinta();
  if (x.dataset.emp) { S.emp = x.value; S.nav.emp = [['inicio']]; S.f = {}; pinta(1); }
  if (x.tagName === 'SELECT' && x.dataset.f) { S.f[x.dataset.f] = x.value; if (['op2', 'ap', 'kp'].includes(x.dataset.f)) limpia('ov', 'ak', 'av', 'kv'); if (x.dataset.f === 'chat') { S.nav.emp[S.nav.emp.length - 1] = ['mensajes', x.value]; } pinta(); }
  if (x.dataset.foto && x.files[0]) { const r = new FileReader(); r.onload = () => { const im = new Image(); im.onload = () => { const c = document.createElement('canvas'), z = Math.min(1, 500 / Math.max(im.width, im.height)); c.width = im.width * z; c.height = im.height * z; c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); S.f.img = c.toDataURL('image/webp', .8); pinta(); }; im.onerror = () => toast('Esa foto no se pudo abrir'); im.src = r.result; }; r.readAsDataURL(x.files[0]); }
});
document.addEventListener('keydown', ev => {
  if (ev.key === 'Escape') { if (capa) { capa = null; pinta(); } else if (S.hoja) A.cierra(); }
  if (document.activeElement?.id === 'hero' && /Arrow(Left|Right)/.test(ev.key)) { ev.preventDefault(); A.hero(ev.key === 'ArrowLeft' ? -1 : 1); }
});

Object.assign(F, FCOM); montaX(EMP, 'emp'); montaX(ADM, 'adm'); montaX(VEN, 'ven'); montaX(CLI, 'cli');
const arranca = d => { let g = d && d.v ? d : null; if (!g) try { g = JSON.parse(localStorage.getItem(LLAVE)); } catch { /* sin datos guardados */ } S = g?.v === 1 && g.db ? g : nuevo(); if (!(d && d.v)) try { const x = JSON.parse(localStorage.getItem(LLAVE + '-db')); if (x?.prods) S.db = x; } catch { /* se usa lo guardado con la pantalla */ } if (PRES && !(d && d.v)) S = { ...S, rol: PRES, nav: nuevo().nav, f: {}, hoja: null }; S.db = { ...datosIniciales(), ...masDatos(), ...S.db }; S.nav = { ...nuevo().nav, ...S.nav }; if (g && !g.db.carv) { S.db.carv = 1; if (!S.db.cart.length) S.db.cart = DESDE.map(i => ({ ...i })); } reuneOfertas(); poneMesas(); poneMas(); limpiaViejas(); pinta(1); };
window.claude?.hot?.snapshot(() => S);
window.claude?.hot?.ready ? window.claude.hot.ready(arranca) : arranca(window.claude?.hot?.data);
