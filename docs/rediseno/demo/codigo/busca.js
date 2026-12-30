// Buscador del cliente: al tocarlo (recientes, popular, vistos), mientras escribe (sugerencias) y resultados.
const TAG = {
  tort: 'excursion excursiones snorkel playa mar paseo tour guia familia', pizza: 'domicilio cena horno leña queso rapida', moch: 'ropa mujer pantalon pantalones mezclilla jean', licu: 'cocina batidos jugos electrodomesticos',
  lavp: 'carro carwash lavar jeepeta domicilio', serum: 'cara piel hidratante crema cuidado', mofo: 'pollo cena picar rapida', tenis: 'ropa mujer playa verano fresca fiesta', ramo: 'flores rosas cumpleaños aniversario mama novia regalo domicilio',
  aud: 'telefono movil smartphone celulares', corte: 'pelo hombre niño barberia barbero cita', burg: 'cena papas rapida domicilio', frei: 'cocina electrodomesticos papas', cera: 'carro casa limpieza limpiar', crema: 'piel cuerpo hidratante cuidado manos',
  cafe: 'molido desayuno regalo jarabacoa', tuli: 'flores mama novia regalo cumpleaños', inte: 'carro asientos carwash lavado lavar', espr: 'cafe cocina electrodomesticos maquina', taco: 'zapatos mujer fiesta calzado', poma: 'hombre afeitar recortadora afeitadora',
  lapt: 'computadora portatil oficina estudiar', cama: 'mariscos cena almuerzo', gafa: 'lentes mujer playa verano accesorios', robo: 'casa limpieza limpiar electrodomesticos', labi: 'maquillaje labios pintalabios rojo', blaz: 'ropa mujer oficina chaqueta saco',
  motor: 'carro lavado lavar carwash', croi: 'pan desayuno panaderia', moni: 'pantalla computadora oficina', aban: 'ventilador casa electrodomesticos', kit: 'pelo hombre recortadora afeitar barberia maquina', llan: 'carro llantas lavado aro'
};
const FRASES = ['ropa de mujer', 'ropa de playa', 'ropa de oficina', 'ropa fresca de verano', 'ropa de fiesta', 'pantalones de mujer', 'pantalón jean', 'vestido de lino', 'vestido de fiesta', 'vestido de playa', 'zapatos de mujer', 'zapatos de fiesta', 'gafas de sol', 'gafas de playa', 'blazer de mujer', 'pizza familiar', 'pizza de pepperoni', 'pizza a domicilio', 'pollo bbq', 'comida rápida', 'comida para la cena', 'comida a domicilio', 'desayuno con café', 'hamburguesa con papas', 'camarones al sartén', 'mariscos', 'café en grano', 'café molido', 'cafetera automática', 'celular con garantía', 'celulares', 'computadora portátil', 'computadora para la oficina', 'monitor de 27 pulgadas', 'lavado premium', 'lavado de carro', 'lavado de motor', 'lavar interior del carro', 'limpieza de interior', 'limpieza de motor', 'limpieza de la casa', 'brillo de aros', 'aspiradora inalámbrica', 'aspiradora robot', 'aspiradora para el carro', 'corte de cabello', 'corte de pelo para hombre', 'corte de pelo para niño', 'máquina para barba', 'máquina de café', 'maquillaje', 'labial rojo', 'labial mate', 'crema para la piel', 'crema corporal', 'cuidado de la piel', 'electrodomésticos', 'cocina', 'licuadora personal', 'licuadora para batidos', 'freidora de aire', 'abanico de pedestal', 'buceo con tortugas', 'excursiones en familia', 'excursiones en la playa', 'regalo para mamá', 'regalo de cumpleaños', 'regalo de aniversario', 'flores a domicilio', 'flores para mamá', 'ramo de flores', 'tulipanes'];
const POPU = [['freidora de aire', 1], ['buceo con tortugas', 1], ['corte de cabello'], ['ropa de mujer'], ['café en grano'], ['celular'], ['regalo para mamá'], ['lavado de carro']];
const bien = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
const VACIAS = new Set(['de', 'del', 'la', 'el', 'los', 'las', 'para', 'con', 'en', 'y', 'a', 'al', 'un', 'una', 'mi', 'por']);
const partes = s => bien(s).split(/[^a-z0-9.]+/).filter(Boolean);
const claves = s => { const t = partes(s), u = t.filter(x => !VACIAS.has(x)); return u.length ? u : t; };
const raiz = t => { const r = t.replace(/(es|s)$/, ''); return r.length >= 4 ? r : t; };
const hay = p => partes(`${p.n} ${p.d || ''} ${emp(p.e).n} ${D().cats.find(c => c.id === p.cat)?.n || ''} ${TAG[p.id] || ''}`);
const nombreDe = p => partes(`${p.n} ${emp(p.e).n}`);
const casa1 = (ws, t) => ws.some(w => w.startsWith(t) || w.startsWith(raiz(t)));
function halla(q) {
  const qs = [q, ...D().syn.filter(x => bien(x[0]) === bien(q)).flatMap(x => x[1].split(','))].map(claves).filter(x => x.length); if (!qs.length) return [];
  return visibles().map(p => { const h = hay(p), n = nombreDe(p); return [p, qs.some(ks => ks.every(k => casa1(h, k))), qs[0].filter(k => casa1(n, k)).length]; }).filter(x => x[1]).sort((a, b) => b[2] - a[2]).map(x => x[0]);
}
const tiendas = q => { const k = claves(q); return k.length ? D().emps.filter(x => x.est === 'activa' && k.every(t => casa1(partes(x.n), t))) : []; };
// Si la palabra está mal escrita, busca la más parecida del catálogo.
const dist = (a, b) => { let f = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const g = [i]; for (let j = 1; j <= b.length; j++) g[j] = Math.min(f[j] + 1, g[j - 1] + 1, f[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); f = g; } return f[b.length]; };
function arregla(q, medio) {
  const voc = [...new Set([...visibles().flatMap(p => partes(p.n + ' ' + (TAG[p.id] || ''))), ...D().emps.filter(x => x.est === 'activa').flatMap(x => partes(x.n)), ...FRASES.flatMap(partes)])].filter(w => w.length > 3); let camb1 = 0;
  const r = partes(q).map(t => { if (t.length < 4 || VACIAS.has(t) || casa1(voc, t)) return t; let m = null, md = t.length > 6 ? 3 : 2; for (const w of voc) { if (w[0] !== t[0]) continue; const d = dist(t, medio ? w.slice(0, t.length + 1) : w); if (d < md) { md = d; m = w; } } if (m) camb1 = 1; return m || t; });
  return camb1 ? r.join(' ') : null;
}
function sugiere(q) {
  const b = bien(q); if (!b) return []; const vistas = new Set(), out = [[], []];
  for (const t of [...D().bre, ...FRASES, ...visibles().map(p => p.n.split(',')[0].toLowerCase()), ...D().cats.map(c => c.n.toLowerCase())]) {
    const n = bien(t); if (n === b || vistas.has(n)) continue; const i = n.startsWith(b) ? 0 : n.includes(' ' + b) ? 1 : -1; if (i < 0 || !halla(t).length) continue; vistas.add(n); out[i].push(t);
  }
  return out.flat().slice(0, 8);
}
// Lo que ya escribió va normal y lo que falta va en negrita.
const parte = (t, q) => { const n = bien(t), b = bien(q), i = n.startsWith(b) ? 0 : n.indexOf(' ' + b) + 1; if (!b || n.length !== t.length || (i === 0 && !n.startsWith(b))) return `<b>${e(t)}</b>`; return `${i ? `<b>${e(t.slice(0, i))}</b>` : ''}${e(t.slice(i, i + b.length))}<b>${e(t.slice(i + b.length))}</b>`; };
const quieroDe = () => { const r = D().bre.map(bien), l = POPU.map(x => x[0]).filter(t => !r.includes(bien(t)) && halla(t).length); return l[Math.floor(Date.now() / 6e5) % l.length] || 'pizza familiar'; };
const mosaico = (t, hot) => { const p = halla(t)[0]; return `<button class="bt" data-do="sug:${e(t)}">${p ? foto(p.img) : `<span class="ph sinf">${ic('bus', 25)}</span>`}<span class="bl1">${hot ? `<span class="fue">${ic('fue', 13, 1)}</span>` : ''}<span>${e(t)}</span></span></button>`; };
const vistosDe = () => D().bvi.map(id => D().prods.find(p => p.id === id)).filter(p => p && !p.off && emp(p.e).est === 'activa');
const popular = () => `<section class="bs"><h3>Popular ahora</h3><div class="rail">${POPU.filter(x => halla(x[0]).length).map(x => mosaico(...x)).join('')}</div></section>`;
function cuerpoBusca() {
  const q = (S.f.busca || '').trim();
  if (!q) { const v = vistosDe(); return `${D().bre.length ? `<section class="bs"><div class="fila entre"><h3>Búsquedas recientes</h3><button class="ico" data-do="bborra" aria-label="Borrar búsquedas recientes">${ic('bas', 18)}</button></div><div class="rail">${D().bre.map(t => mosaico(t)).join('')}</div></section>` : ''}${popular()}${v.length ? `<section class="bs"><button class="fila bh" data-do="ir:vistos"><h3>Historial de navegación</h3>${ic('der', 17)}</button><div class="rail">${v.slice(0, 10).map(p => `<button class="bv" data-do="ir:producto:${p.id}" aria-label="${e(p.n)}, ${rd(precio(p).a)}">${foto(p.img)}<span class="pt ${precio(p).old ? 'y' : ''}">${rd(precio(p).a)}</span></button>`).join('')}</div></section>` : ''}`; }
  let k = q, l = sugiere(q), ts = tiendas(q); if (!l.length && !ts.length && !halla(q).length) { const a = arregla(q, 1); if (a) { k = a; l = sugiere(a); ts = tiendas(a); if (!l.some(x => bien(x) === bien(a)) && halla(a).length) l = [a, ...l].slice(0, 8); } }
  return `<div class="bsl">${l.map(t => `<button data-do="sug:${e(t)}">${ic('bus', 18)}<span>${parte(t, k)}</span></button>`).join('')}${ts.slice(0, 2).map(x => `<button data-do="ir:tienda:${x.id}">${av(x)}<span>${parte(x.n, k)}<br><span class="mut sm">Tienda en ${e(x.ciu)}</span></span></button>`).join('')}${l.length || ts.length ? '' : `<button data-do="sug:${e(q)}">${ic('bus', 18)}<span>Buscar <b>${e(q)}</b></span></button>`}</div>`;
}
const camara = () => `<label class="bcam" aria-label="Buscar con una foto">${ic('cam', 21)}<input type="file" accept="image/*" data-bfoto="1"></label>`;
CLI.buscar = ['Buscar', () => {
  const m = S.f.bm, q = S.f.busca || '';
  if (!m) return `<div class="tit"><button class="ico" data-do="atras" aria-label="Volver">${ic('izq')}</button><form class="bq" data-sub="buscar" role="search"><input id="f-busca" data-bq="1" enterkeyhint="search" autocapitalize="none" autocomplete="off" spellcheck="false" aria-label="Buscar productos o negocios" placeholder="${e(quieroDe())}" value="${e(q)}">${camara()}<button type="button" class="bx" data-do="bvacia" aria-label="Borrar lo escrito">${ic('x', 15)}</button><button class="bir" aria-label="Buscar">${ic('bus', 19)}</button></form></div><div id="bsug">${cuerpoBusca()}</div>`;
  const cab = (t, x = '') => `<div class="tit"><button class="ico" data-do="bvuelve" aria-label="Volver">${ic('izq')}</button><div class="bq">${x}<button class="bed" data-do="${m === 'foto' ? 'bvuelve' : 'bedita'}" aria-label="Cambiar la búsqueda">${e(t)}</button>${camara()}<button class="bir" data-do="${m === 'foto' ? 'bvuelve' : 'bedita'}" aria-label="Buscar otra cosa">${ic('bus', 19)}</button></div></div>`;
  if (m === 'foto') { const ps = (S.f.bfo?.ids || []).map(prod).filter(p => p && visibles().includes(p)); return `${cab('Tu foto', `<img class="bfo" src="${S.f.bfo?.u || ''}" alt="">`)}<div class="pad"><h3 class="sec">Parecidos a tu foto</h3><p class="mut sm">En esta demo se comparan solo los colores.</p><div class="mas">${ps.map(tarjeta).join('')}</div></div>`; }
  let ps = filtraB(halla(q)), es = tiendas(q), a = null; const pm = [...D().promos, ...D().promos2].filter(p => bien(p.t + ' ' + p.d).includes(raiz(claves(q)[0] || '#'))); if (!ps.length && !es.length) { a = arregla(q); if (a) { ps = filtraB(halla(a)); es = tiendas(a); } if (!ps.length && !es.length) a = null; }
  return `${cab(q)}<div class="pad"><div class="chips"><button class="chip ${nFilt() ? 'on' : ''}" data-do="hoja:filtros">Filtros${nFilt() ? ` (${nFilt()})` : ''}</button><button class="chip ${S.f.bfd === '1' ? 'on' : ''}" data-do="set:bfd:${S.f.bfd === '1' ? '' : '1'}">Con descuento</button><button class="chip ${S.f.bfs === '1' ? 'on' : ''}" data-do="set:bfs:${S.f.bfs === '1' ? '' : '1'}">Servicios</button></div>${a ? `<p>No hay resultados de <b>${e(q)}</b>. Te mostramos <b>${e(a)}</b>.</p>` : ''}${es.map(x => `<button class="c fila" data-do="ir:tienda:${x.id}">${av(x)}<span><b>${e(x.n)}</b><br><span class="mut sm">Tienda en ${e(x.ciu)}</span></span></button>`).join('')}${ps.length ? `<h3 class="sec">${ps.length} ${ps.length === 1 ? 'producto' : 'productos'}</h3><div class="mas">${ps.map(tarjeta).join('')}</div>` : es.length ? '' : vacio('No encontramos nada con ese nombre', 'Ver categorías', 'categorias')}${pm.length ? `<h3 class="sec">Promociones</h3>${pm.map(p => fotoFila(p.img, p.t, emp(p.e).n, ic('der', 15), 'ir:promo:' + p.id)).join('')}` : ''}</div>${ps.length || es.length ? '' : popular()}`;
}];
CLI.vistos = ['Historial de navegación', () => { const v = vistosDe(); return `${tit('Lo que viste', v.length ? `<button class="ico" data-do="bolvida" aria-label="Borrar historial">${ic('bas', 18)}</button>` : '')}<div class="pad">${v.length ? `<div class="mas">${v.map(tarjeta).join('')}</div>` : vacio('Aún no has visto productos', 'Ver inicio', 'inicio')}</div>`; }];

const vio = id => { if (!id || !D().prods.some(p => p.id === id)) return; D().bvi = [id, ...D().bvi.filter(x => x !== id)].slice(0, 30); };
const enfoca = () => { const i = document.getElementById('f-busca'); if (i) { i.focus({ preventScroll: true }); i.setSelectionRange(i.value.length, i.value.length); } };
// Compara los colores de dos fotos, sin contar el fondo blanco.
const colores = im => { const c = document.createElement('canvas'), z = 24; c.width = c.height = z; const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#fff'; x.fillRect(0, 0, z, z); x.drawImage(im, 0, 0, z, z); const d = x.getImageData(0, 0, z, z).data, h = new Array(64).fill(0); let n = 0; for (let i = 0; i < d.length; i += 4) { if (Math.min(d[i], d[i + 1], d[i + 2]) > 236) continue; const v = [d[i], d[i + 1], d[i + 2]].map(k => k / 64 - .5); const b = v.map(k => Math.max(0, Math.floor(k))), f = v.map((k, j) => Math.min(1, Math.max(0, k - b[j]))); for (let s = 0; s < 8; s++) { const o = [s & 1, s >> 1 & 1, s >> 2], w = o.reduce((p, k, j) => p * (k ? f[j] : 1 - f[j]), 1), g = o.map((k, j) => Math.min(3, b[j] + k)); h[g[0] * 16 + g[1] * 4 + g[2]] += w; } n++; } return h.map(k => k / (n || 1)); };
const abre = u => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = u; });
async function porFoto(f) {
  const u = URL.createObjectURL(f);
  try {
    const im = await abre(u), h = colores(im), c = document.createElement('canvas'), z = 96 / Math.max(im.width, im.height); c.width = im.width * z; c.height = im.height * z; c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
    const l = await Promise.all(visibles().map(async p => { const g = colores(await abre(img(p.img))); return [p.id, g.reduce((s, k, i) => s + Math.min(k, h[i]), 0)]; }));
    S.f.bfo = { u: c.toDataURL('image/webp', .8), ids: l.sort((a, b) => b[1] - a[1]).slice(0, 8).map(x => x[0]) }; S.f.bm = 'foto'; S.f.busca = ''; pinta(1);
  } catch { toast('Esa foto no se pudo abrir'); } finally { URL.revokeObjectURL(u); }
}
const MBUS = {
  sug: (...t) => { t = t.join(':').trim(); if (!t) return; S.f.busca = t; S.f.bm = 'res'; D().bre = [t, ...D().bre.filter(x => bien(x) !== bien(t))].slice(0, 12); document.activeElement?.blur(); pinta(1); },
  bvuelve: () => { limpia('busca', 'bm', 'bfo'); pinta(1); }, bedita: () => { limpia('bm'); pinta(1); enfoca(); },
  bvacia: () => { limpia('busca'); const i = $('#f-busca'); i.value = ''; $('#bsug').innerHTML = cuerpoBusca(); $('.scr').scrollTop = 0; guarda(); enfoca(); },
  bborra: () => { D().bre = []; toast('Búsquedas recientes borradas'); $('#bsug').innerHTML = cuerpoBusca(); guarda(); },
  bolvida: () => { D().bvi = []; toast('Historial borrado'); pinta(1); }
};
// Mientras escribe solo cambian las sugerencias. Así el teclado del teléfono no se corta.
document.addEventListener('input', ev => { if (!ev.target.dataset.bq) return; S.f.busca = ev.target.value; $('#bsug').innerHTML = cuerpoBusca(); $('.scr').scrollTop = 0; guarda(); });
document.addEventListener('change', ev => { if (ev.target.dataset.bfoto && ev.target.files[0]) porFoto(ev.target.files[0]); });
