// ==================== CONSTANTES Y PALETA ====================
const CATEGORIAS_DEFAULT = [
  { nombre: 'Alimentación', colorAcento: '#B45309', colorFondo: '#FEF3C7' },
  { nombre: 'Frutas y Verduras', colorAcento: '#15803D', colorFondo: '#DCFCE7' },
  { nombre: 'Congelados', colorAcento: '#0369A1', colorFondo: '#E0F2FE' },
  { nombre: 'Bebestibles', colorAcento: '#0F766E', colorFondo: '#CCFBF1' },
  { nombre: 'Colaciones', colorAcento: '#C2410C', colorFondo: '#FFEDD5' },
  { nombre: 'Limpieza y Químicos', colorAcento: '#6D28D9', colorFondo: '#EDE9FE' },
  { nombre: 'Higiene Personal', colorAcento: '#BE185D', colorFondo: '#FCE7F3' },
  { nombre: 'Otros', colorAcento: '#334155', colorFondo: '#F1F5F9' }
];

const PALETA_COLORES = [
  ['#B45309', '#FEF3C7'],
  ['#15803D', '#DCFCE7'],
  ['#0369A1', '#E0F2FE'],
  ['#0F766E', '#CCFBF1'],
  ['#C2410C', '#FFEDD5'],
  ['#6D28D9', '#EDE9FE'],
  ['#BE185D', '#FCE7F3'],
  ['#B91C1C', '#FEE2E2'],
  ['#4338CA', '#E0E7FF'],
  ['#4D7C0F', '#ECFCCB'],
  ['#78350F', '#FDE68A'],
  ['#334155', '#F1F5F9']
];

// ==================== BASE DE DATOS INDEXEDDB ====================
const DB_NAME = 'SuperComprasDB';
const DB_VERSION = 1;
let idb = null;

function abrirDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains('categorias')) {
        db.createObjectStore('categorias', { keyPath: 'id', autoIncrement: true });
      }
      if (!db.objectStoreNames.contains('productos')) {
        db.createObjectStore('productos', { keyPath: 'id', autoIncrement: true });
      }
      if (!db.objectStoreNames.contains('listas')) {
        db.createObjectStore('listas', { keyPath: 'id', autoIncrement: true });
      }
      if (!db.objectStoreNames.contains('compras')) {
        db.createObjectStore('compras', { keyPath: 'id', autoIncrement: true });
      }
      if (!db.objectStoreNames.contains('compra_detalle')) {
        const det = db.createObjectStore('compra_detalle', { keyPath: 'id', autoIncrement: true });
        det.createIndex('idCompra', 'idCompra', { unique: false });
      }
    };
    req.onsuccess = async () => {
      idb = req.result;
      await sembrarCategoriasIniciales();
      resolve(idb);
    };
    req.onerror = () => reject(req.error);
  });
}

function storeGetAll(storeName) {
  return new Promise((resolve, reject) => {
    const tx = idb.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function storeAdd(storeName, obj) {
  return new Promise((resolve, reject) => {
    const tx = idb.transaction(storeName, 'readwrite');
    const req = tx.objectStore(storeName).add(obj);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function storePut(storeName, obj) {
  return new Promise((resolve, reject) => {
    const tx = idb.transaction(storeName, 'readwrite');
    const req = tx.objectStore(storeName).put(obj);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function storeDelete(storeName, key) {
  return new Promise((resolve, reject) => {
    const tx = idb.transaction(storeName, 'readwrite');
    const req = tx.objectStore(storeName).delete(key);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

async function sembrarCategoriasIniciales() {
  const existentes = await storeGetAll('categorias');
  if (existentes.length === 0) {
    for (const c of CATEGORIAS_DEFAULT) {
      await storeAdd('categorias', { ...c });
    }
  }
}

// ==================== ESTADO DE LA APP ====================
let usuarioActual = null;
let vistaActual = 'view-login';
let cacheCategorias = [];
let colorCatSeleccionado = [...PALETA_COLORES[0]];

// Estado Nueva / Editar Lista
let idListaEditando = null;
let seleccionadosLista = new Set();
let volverANuevaListaTrasProductos = false;

// Estado Compra en Supermercado
let compraActivaId = null;
let listaCompraActiva = null;
let compraFechaHora = '';
let itemsCompraActual = [];
let categoriasExpandidas = {};

// Estado Historial
let historialTodos = [];
let comparacionPorCompra = {};

// ==================== UTILIDADES ====================
function formatearPrecio(precio) {
  const n = Math.max(0, parseInt(precio, 10) || 0);
  return '$' + n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function fechaHoraActual() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function normalizar(texto) {
  return (texto || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function ocultarTeclado() {
  if (document.activeElement && typeof document.activeElement.blur === 'function') {
    document.activeElement.blur();
  }
}

function obtenerColoresCategoria(nombreCat) {
  const found = cacheCategorias.find((c) => c.nombre === nombreCat);
  if (found) return [found.colorAcento, found.colorFondo];
  const def = CATEGORIAS_DEFAULT.find((c) => c.nombre === nombreCat);
  if (def) return [def.colorAcento, def.colorFondo];
  return ['#334155', '#F1F5F9'];
}

let toastTimer = null;
function mostrarToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 2400);
}

// ==================== MODAL REUTILIZABLE ====================
function abrirModal({ titulo, mensaje = '', bodyEl = null, botones = [] }) {
  const overlay = document.getElementById('modal-overlay');
  document.getElementById('modal-title').textContent = titulo;
  const msgEl = document.getElementById('modal-message');
  msgEl.textContent = mensaje;
  msgEl.style.display = mensaje ? 'block' : 'none';

  const body = document.getElementById('modal-body');
  body.innerHTML = '';
  if (bodyEl) body.appendChild(bodyEl);

  const actions = document.getElementById('modal-actions');
  actions.innerHTML = '';
  for (const b of botones) {
    const btn = document.createElement('button');
    btn.className = `modal-btn ${b.clase || 'modal-btn-cancel'}`;
    btn.textContent = b.texto;
    btn.onclick = () => {
      const mantener = b.onClick ? b.onClick() : false;
      if (!mantener) {
        ocultarTeclado();
        cerrarModal();
      }
    };
    actions.appendChild(btn);
  }
  overlay.classList.remove('hidden');
}

function cerrarModal() {
  document.getElementById('modal-overlay').classList.add('hidden');
}

// ==================== NAVEGACIÓN ====================
async function navegarA(viewId) {
  ocultarTeclado();
  cacheCategorias = await storeGetAll('categorias');
  document.querySelectorAll('.view').forEach((v) => v.classList.remove('active'));
  document.getElementById(viewId).classList.add('active');
  vistaActual = viewId;

  if (viewId === 'view-categorias') await renderCategorias();
  if (viewId === 'view-productos') await renderProductosVista();
  if (viewId === 'view-nueva-lista') await renderNuevaLista();
  if (viewId === 'view-acceder-listas') await renderAccederListas();
  if (viewId === 'view-historial') await renderHistorial();
}

// ==================== 1. LOGIN ====================
function configurarLogin() {
  const txtusu = document.getElementById('txtusu');
  const txtpas = document.getElementById('txtpas');
  const errUsu = document.getElementById('err-usu');
  const errPas = document.getElementById('err-pas');

  document.getElementById('btnent').addEventListener('click', () => {
    ocultarTeclado();
    const nomUsu = txtusu.value;
    const pas = txtpas.value;
    errUsu.textContent = '';
    errPas.textContent = '';

    let valido = true;
    if (!nomUsu) {
      errUsu.textContent = 'El usuario no puede estar vacío';
      valido = false;
    } else if (nomUsu.length > 20) {
      errUsu.textContent = 'Máximo 20 caracteres';
      valido = false;
    } else if (!/^[a-zA-Z0-9]+$/.test(nomUsu)) {
      errUsu.textContent = 'Sin espacios ni caracteres especiales';
      valido = false;
    }

    if (!pas) {
      errPas.textContent = 'La contraseña no puede estar vacía';
      valido = false;
    } else if (!/^[0-9]+$/.test(pas)) {
      errPas.textContent = 'Solo se permiten números';
      valido = false;
    } else if (pas.length > 7) {
      errPas.textContent = 'Máximo 7 números';
      valido = false;
    }

    if (!valido) return;

    if (nomUsu === 'admin' && pas === '123') {
      usuarioActual = {
        nombre: nomUsu,
        email: 'admin@supercompras.cl',
        tipo: 'Administrador',
        contrasena: pas
      };
      document.getElementById('tvusumenu').textContent = `¡Bienvenido, ${usuarioActual.nombre}!`;
      txtusu.value = '';
      txtpas.value = '';
      mostrarToast('Inicio de sesión exitoso');
      navegarA('view-menu');
    } else {
      mostrarToast('Usuario o contraseña incorrectos');
    }
  });
}

// ==================== 2. MENÚ ====================
function configurarMenu() {
  document.getElementById('btncategorias').addEventListener('click', () => navegarA('view-categorias'));
  document.getElementById('btnproductos').addEventListener('click', () => {
    volverANuevaListaTrasProductos = false;
    navegarA('view-productos');
  });
  document.getElementById('btn1').addEventListener('click', () => {
    idListaEditando = null;
    seleccionadosLista = new Set();
    document.getElementById('txtnomlista').value = '';
    navegarA('view-nueva-lista');
  });
  document.getElementById('btn2').addEventListener('click', () => navegarA('view-acceder-listas'));
  document.getElementById('btnhistorial').addEventListener('click', () => navegarA('view-historial'));

  document.getElementById('btn3').addEventListener('click', () => {
    abrirModal({
      titulo: 'Cerrar Sesión',
      mensaje: '¿Está Seguro(a) de Querer Cerrar Sesión?',
      botones: [
        { texto: 'Cancelar', clase: 'modal-btn-cancel' },
        {
          texto: 'Aceptar',
          clase: 'modal-btn-ok',
          onClick: () => {
            usuarioActual = null;
            navegarA('view-login');
          }
        }
      ]
    });
  });

  document.querySelectorAll('.btn-back-menu').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (vistaActual === 'view-productos' && volverANuevaListaTrasProductos) {
        volverANuevaListaTrasProductos = false;
        navegarA('view-nueva-lista');
      } else {
        navegarA('view-menu');
      }
    });
  });
}

// ==================== 3. GESTIONAR CATEGORÍAS ====================
function construirPaleta(contenedor, colorInicial, onPick) {
  let activo = colorInicial;
  function pintar() {
    contenedor.innerHTML = '';
    for (const par of PALETA_COLORES) {
      const sel = par[0].toLowerCase() === activo[0].toLowerCase();
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'swatch' + (sel ? ' selected' : '');
      b.style.background = par[0];
      b.textContent = sel ? '✓' : '';
      b.onclick = () => {
        ocultarTeclado();
        activo = par;
        onPick(par);
        pintar();
      };
      contenedor.appendChild(b);
    }
  }
  pintar();
}

function actualizarPreviewCat() {
  const txt = document.getElementById('txtnomcat').value.trim() || 'Vista previa';
  const prev = document.getElementById('tvPreviewCategoria');
  prev.textContent = txt;
  prev.style.color = colorCatSeleccionado[0];
  prev.style.background = colorCatSeleccionado[1];
  prev.style.borderColor = colorCatSeleccionado[0];
}

function configurarCategorias() {
  const input = document.getElementById('txtnomcat');
  input.addEventListener('input', actualizarPreviewCat);

  construirPaleta(document.getElementById('contenedorPaletaColores'), colorCatSeleccionado, (par) => {
    colorCatSeleccionado = par;
    actualizarPreviewCat();
  });
  actualizarPreviewCat();

  document.getElementById('btnguardarcat').addEventListener('click', async () => {
    const nombre = input.value.trim();
    if (!nombre) {
      mostrarToast('Ingrese el nombre de la categoría');
      return;
    }
    if (cacheCategorias.some((c) => normalizar(c.nombre) === normalizar(nombre))) {
      mostrarToast('Ya existe una categoría con ese nombre');
      return;
    }
    await storeAdd('categorias', {
      nombre,
      colorAcento: colorCatSeleccionado[0],
      colorFondo: colorCatSeleccionado[1]
    });
    input.value = '';
    ocultarTeclado();
    actualizarPreviewCat();
    await renderCategorias();
    mostrarToast(`Categoría '${nombre}' creada`);
  });
}

async function renderCategorias() {
  cacheCategorias = await storeGetAll('categorias');
  const prods = await storeGetAll('productos');
  const conteo = {};
  for (const p of prods) conteo[p.categoria] = (conteo[p.categoria] || 0) + 1;

  const cont = document.getElementById('lvcategorias');
  cont.innerHTML = '';
  for (const cat of cacheCategorias) {
    const row = document.createElement('div');
    row.className = 'list-row';
    const cant = conteo[cat.nombre] || 0;
    row.innerHTML = `
      <div class="color-bar" style="background:${cat.colorAcento}"></div>
      <div class="row-main">
        <span class="cat-pill" style="color:${cat.colorAcento};background:${cat.colorFondo};border-color:${cat.colorAcento};font-size:13px;padding:4px 10px;">
          ${escapeHtml(cat.nombre)}
        </span>
      </div>
      <span style="font-size:13px;font-weight:700;color:var(--text-secondary)">${cant === 1 ? '1 prod.' : cant + ' prod.'}</span>
    `;
    row.onclick = () => abrirModalEditarCategoria(cat);
    cont.appendChild(row);
  }
}

function abrirModalEditarCategoria(cat) {
  ocultarTeclado();
  const wrap = document.createElement('div');
  const inputNom = document.createElement('input');
  inputNom.type = 'text';
  inputNom.value = cat.nombre;
  inputNom.style.marginBottom = '12px';

  const lbl = document.createElement('div');
  lbl.textContent = 'Color:';
  lbl.style.fontSize = '13px';
  lbl.style.fontWeight = '700';
  lbl.style.marginBottom = '6px';

  const palDiv = document.createElement('div');
  palDiv.className = 'palette-row';
  let colorElegido = [cat.colorAcento, cat.colorFondo];
  construirPaleta(palDiv, colorElegido, (p) => { colorElegido = p; });

  wrap.append(inputNom, lbl, palDiv);

  abrirModal({
    titulo: 'Editar Categoría',
    bodyEl: wrap,
    botones: [
      {
        texto: 'Eliminar',
        clase: 'modal-btn-danger',
        onClick: () => {
          if (cacheCategorias.length <= 1) {
            mostrarToast('Debe existir al menos una categoría');
            return false;
          }
          const respaldo =
            cacheCategorias.find((c) => c.id !== cat.id && c.nombre.toLowerCase() === 'otros')?.nombre ||
            cacheCategorias.find((c) => c.id !== cat.id).nombre;
          cerrarModal();
          abrirModal({
            titulo: 'Confirmar Eliminación',
            mensaje: `¿Está Seguro(a) de Querer Eliminar la Categoría ('${cat.nombre}')?`,
            botones: [
              { texto: 'Cancelar', clase: 'modal-btn-cancel' },
              {
                texto: 'Aceptar',
                clase: 'modal-btn-danger',
                onClick: async () => {
                  const prods = await storeGetAll('productos');
                  for (const p of prods) {
                    if (p.categoria === cat.nombre) {
                      p.categoria = respaldo;
                      await storePut('productos', p);
                    }
                  }
                  await storeDelete('categorias', cat.id);
                  await renderCategorias();
                  mostrarToast(`Categoría eliminada (productos movidos a ${respaldo})`);
                }
              }
            ]
          });
          return true;
        }
      },
      { texto: 'Cancelar', clase: 'modal-btn-cancel' },
      {
        texto: 'Guardar',
        clase: 'modal-btn-ok',
        onClick: async () => {
          const nuevoNom = inputNom.value.trim();
          if (!nuevoNom) {
            mostrarToast('El nombre no puede estar vacío');
            return true;
          }
          if (cacheCategorias.some((c) => c.id !== cat.id && normalizar(c.nombre) === normalizar(nuevoNom))) {
            mostrarToast('Ya existe otra categoría con ese nombre');
            return true;
          }
          const nombreAnterior = cat.nombre;
          await storePut('categorias', {
            id: cat.id,
            nombre: nuevoNom,
            colorAcento: colorElegido[0],
            colorFondo: colorElegido[1]
          });
          if (nombreAnterior !== nuevoNom) {
            const prods = await storeGetAll('productos');
            for (const p of prods) {
              if (p.categoria === nombreAnterior) {
                p.categoria = nuevoNom;
                await storePut('productos', p);
              }
            }
          }
          await renderCategorias();
          mostrarToast('Categoría actualizada');
        }
      }
    ]
  });
}

// ==================== 4. GESTIONAR PRODUCTOS ====================
let todosProductosCache = [];

function configurarProductos() {
  const spn = document.getElementById('spncategoria');
  spn.addEventListener('change', () => {
    const [acento] = obtenerColoresCategoria(spn.value);
    spn.style.color = acento;
    ocultarTeclado();
  });

  document.getElementById('txtbuscar').addEventListener('input', () => pintarListaProductos());

  document.getElementById('btnagregar').addEventListener('click', async () => {
    const txtpro = document.getElementById('txtpro');
    const txtprecio = document.getElementById('txtprecio');
    const nombre = txtpro.value.trim();
    const categoria = spn.value || (cacheCategorias[0]?.nombre ?? 'Alimentación');
    const precio = txtprecio.value.trim() === '' ? 0 : Math.max(0, parseInt(txtprecio.value, 10) || 0);

    if (!nombre) {
      mostrarToast('Ingrese el nombre del producto');
      return;
    }

    await storeAdd('productos', { nombre, precio, categoria });
    txtpro.value = '';
    txtprecio.value = '';
    ocultarTeclado();
    await renderProductosVista();
    mostrarToast(`Guardado: ${nombre} [${categoria}] (${formatearPrecio(precio)})`);
  });
}

async function renderProductosVista() {
  cacheCategorias = await storeGetAll('categorias');
  todosProductosCache = (await storeGetAll('productos')).sort((a, b) =>
    a.categoria.localeCompare(b.categoria) || a.nombre.localeCompare(b.nombre)
  );

  // Llenar selector de categorías con sus colores
  const spn = document.getElementById('spncategoria');
  const prevVal = spn.value;
  spn.innerHTML = '';
  for (const c of cacheCategorias) {
    const opt = document.createElement('option');
    opt.value = c.nombre;
    opt.textContent = c.nombre;
    opt.style.color = c.colorAcento;
    opt.style.background = c.colorFondo;
    opt.style.fontWeight = '700';
    spn.appendChild(opt);
  }
  if (cacheCategorias.some((c) => c.nombre === prevVal)) {
    spn.value = prevVal;
  }
  if (spn.value) {
    spn.style.color = obtenerColoresCategoria(spn.value)[0];
  }

  pintarContadoresProductos();
  pintarListaProductos();
}

function pintarContadoresProductos() {
  document.getElementById('tvResumenTotal').textContent =
    `Productos por categoría (Total: ${todosProductosCache.length})`;

  const conteo = new Map();
  for (const c of cacheCategorias) conteo.set(c.nombre, 0);
  for (const p of todosProductosCache) conteo.set(p.categoria, (conteo.get(p.categoria) || 0) + 1);

  const row = document.getElementById('contenedorContadores');
  row.innerHTML = '';
  const txtbuscar = document.getElementById('txtbuscar');

  for (const [cat, cant] of conteo.entries()) {
    const [acento, fondo] = obtenerColoresCategoria(cat);
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'counter-chip';
    chip.textContent = `${cat}: ${cant}`;
    chip.style.color = acento;
    chip.style.background = fondo;
    chip.style.borderColor = acento;
    chip.style.opacity = cant > 0 ? '1' : '0.58';
    chip.onclick = () => {
      if (normalizar(txtbuscar.value) === normalizar(cat)) {
        txtbuscar.value = '';
      } else {
        txtbuscar.value = cat;
      }
      ocultarTeclado();
      pintarListaProductos();
    };
    row.appendChild(chip);
  }
}

function pintarListaProductos() {
  const filtro = normalizar(document.getElementById('txtbuscar').value);
  const cont = document.getElementById('lvlista');
  cont.innerHTML = '';

  const filtrados = todosProductosCache.filter(
    (p) => !filtro || normalizar(p.nombre).includes(filtro) || normalizar(p.categoria).includes(filtro)
  );

  if (filtrados.length === 0) {
    cont.innerHTML = `<div style="text-align:center;padding:24px;color:var(--text-secondary);font-size:14px;">No hay productos que coincidan.</div>`;
    return;
  }

  for (const prod of filtrados) {
    const [acento, fondo] = obtenerColoresCategoria(prod.categoria);
    const row = document.createElement('div');
    row.className = 'list-row';
    row.innerHTML = `
      <div class="color-bar" style="background:${acento}"></div>
      <div class="row-main">
        <div class="row-name">${escapeHtml(prod.nombre)}</div>
        <span class="cat-pill" style="color:${acento};background:${fondo};border-color:${acento}">
          ${escapeHtml(prod.categoria)}
        </span>
      </div>
      <span class="price-badge">${formatearPrecio(prod.precio)}</span>
    `;
    row.onclick = () => abrirModalEditarProducto(prod);
    cont.appendChild(row);
  }
}

function abrirModalEditarProducto(prod) {
  ocultarTeclado();
  const wrap = document.createElement('div');

  const lblCat = document.createElement('div');
  lblCat.textContent = 'Categoría:';
  lblCat.style.fontSize = '13px';
  lblCat.style.fontWeight = '700';
  lblCat.style.marginBottom = '4px';

  const selCat = document.createElement('select');
  selCat.className = 'cat-select';
  selCat.style.marginBottom = '12px';
  for (const c of cacheCategorias) {
    const opt = document.createElement('option');
    opt.value = c.nombre;
    opt.textContent = c.nombre;
    opt.style.color = c.colorAcento;
    opt.style.background = c.colorFondo;
    selCat.appendChild(opt);
  }
  selCat.value = prod.categoria;
  selCat.style.color = obtenerColoresCategoria(prod.categoria)[0];
  selCat.onchange = () => { selCat.style.color = obtenerColoresCategoria(selCat.value)[0]; };

  const lblPre = document.createElement('div');
  lblPre.textContent = 'Precio de referencia ($):';
  lblPre.style.fontSize = '13px';
  lblPre.style.fontWeight = '700';
  lblPre.style.marginBottom = '4px';

  const inputPre = document.createElement('input');
  inputPre.type = 'number';
  inputPre.inputMode = 'numeric';
  inputPre.value = prod.precio;

  wrap.append(lblCat, selCat, lblPre, inputPre);

  abrirModal({
    titulo: prod.nombre,
    bodyEl: wrap,
    botones: [
      {
        texto: 'Eliminar',
        clase: 'modal-btn-danger',
        onClick: async () => {
          await storeDelete('productos', prod.id);
          await renderProductosVista();
          mostrarToast('Producto eliminado');
        }
      },
      { texto: 'Cancelar', clase: 'modal-btn-cancel' },
      {
        texto: 'Guardar',
        clase: 'modal-btn-ok',
        onClick: async () => {
          const nuevoPrecio = Math.max(0, parseInt(inputPre.value, 10) || 0);
          await storePut('productos', { ...prod, precio: nuevoPrecio, categoria: selCat.value });
          await renderProductosVista();
          mostrarToast('Producto actualizado');
        }
      }
    ]
  });
}

// ==================== 5. GESTIONAR LISTAS (CREAR / EDITAR) ====================
function configurarNuevaLista() {
  document.getElementById('btnirproductos').addEventListener('click', () => {
    volverANuevaListaTrasProductos = true;
    navegarA('view-productos');
  });

  document.getElementById('btncrearlista').addEventListener('click', async () => {
    ocultarTeclado();
    const titulo = document.getElementById('txtnomlista').value.trim();
    if (!titulo) {
      mostrarToast('Ingrese el nombre o título de la lista');
      return;
    }
    const ids = Array.from(seleccionadosLista);
    if (ids.length === 0) {
      mostrarToast('Debes marcar al menos un producto para la lista');
      return;
    }

    if (idListaEditando !== null) {
      const listas = await storeGetAll('listas');
      const actual = listas.find((l) => l.id === idListaEditando);
      if (actual) {
        actual.titulo = titulo;
        actual.productoIds = ids;
        await storePut('listas', actual);
        await sincronizarCompraActivaSiExiste(actual.id, ids);
      }
      idListaEditando = null;
      mostrarToast(`Lista '${titulo}' actualizada (${ids.length} prod.)`);
      navegarA('view-acceder-listas');
    } else {
      await storeAdd('listas', {
        titulo,
        fechaCreacion: fechaHoraActual(),
        productoIds: ids
      });
      mostrarToast(`Lista '${titulo}' guardada con ${ids.length} producto(s)`);
      navegarA('view-menu');
    }
  });
}

async function sincronizarCompraActivaSiExiste(idLista, nuevosIds) {
  const compras = await storeGetAll('compras');
  const activa = compras.filter((c) => c.idLista === idLista && !c.finalizada).sort((a, b) => b.id - a.id)[0];
  if (!activa) return;

  const detalles = (await storeGetAll('compra_detalle')).filter((d) => d.idCompra === activa.id);
  const prods = await storeGetAll('productos');
  const nuevosSet = new Set(nuevosIds);
  const existentesSet = new Set(detalles.map((d) => d.idProducto));

  for (const d of detalles) {
    if (!nuevosSet.has(d.idProducto)) {
      await storeDelete('compra_detalle', d.id);
    }
  }
  for (const idProd of nuevosIds) {
    if (!existentesSet.has(idProd)) {
      const p = prods.find((x) => x.id === idProd);
      if (p) {
        await storeAdd('compra_detalle', {
          idCompra: activa.id,
          idProducto: p.id,
          nombreProducto: p.nombre,
          categoriaProducto: p.categoria,
          precioUnitario: p.precio,
          cantidad: 1,
          enCarrito: false
        });
      }
    }
  }
  await recalcularTotalCompra(activa.id);
}

async function renderNuevaLista() {
  const tvTit = document.getElementById('tvTituloNuevaLista');
  const tvSub = document.getElementById('tvSubtituloNuevaLista');
  const btn = document.getElementById('btncrearlista');

  if (idListaEditando !== null) {
    tvTit.textContent = 'Editar Lista';
    tvSub.textContent = 'Modifica el nombre o los productos incluidos';
    btn.textContent = 'Guardar Cambios';
  } else {
    tvTit.textContent = 'Crear Nueva Lista';
    tvSub.textContent = 'Nombra tu lista y agrega los productos';
    btn.textContent = 'Guardar Lista';
  }

  const prods = (await storeGetAll('productos')).sort((a, b) => a.nombre.localeCompare(b.nombre));
  const cont = document.getElementById('contenedorCheckboxes');
  cont.innerHTML = '';

  if (prods.length === 0) {
    cont.innerHTML = `<div class="empty-state">Aún no tienes productos creados.<br/>Pulsa <b>+ Nuevo Producto</b> para agregar tu catálogo.</div>`;
    return;
  }

  const grupos = agruparPorCategorias(prods, (p) => p.categoria);
  for (const [cat, listaCat] of grupos) {
    const [acento, fondo] = obtenerColoresCategoria(cat);
    const fs = document.createElement('fieldset');
    fs.className = 'cat-fieldset';
    fs.style.borderColor = acento;

    const leg = document.createElement('legend');
    leg.textContent = `${cat} (${listaCat.length})`;
    leg.style.color = acento;
    leg.style.background = fondo;
    leg.style.borderColor = acento;
    fs.appendChild(leg);

    for (const p of listaCat) {
      const lbl = document.createElement('label');
      lbl.className = 'checkbox-row';
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.style.accentColor = acento;
      cb.checked = seleccionadosLista.has(p.id);
      cb.onchange = () => {
        ocultarTeclado();
        if (cb.checked) seleccionadosLista.add(p.id);
        else seleccionadosLista.delete(p.id);
      };
      const span = document.createElement('span');
      span.textContent = `${p.nombre}  (${formatearPrecio(p.precio)})`;
      lbl.append(cb, span);
      fs.appendChild(lbl);
    }
    cont.appendChild(fs);
  }
}

// ==================== 6. ACCEDER A LISTAS ====================
async function renderAccederListas() {
  const listas = (await storeGetAll('listas')).sort((a, b) => b.id - a.id);
  const compras = await storeGetAll('compras');
  const cont = document.getElementById('contenedorTarjetasListas');
  cont.innerHTML = '';

  if (listas.length === 0) {
    cont.innerHTML = `<div class="empty-state">Aún no has creado ninguna lista.<br/>Vuelve al menú y selecciona <b>Gestionar Listas</b>.</div>`;
    return;
  }

  for (const lista of listas) {
    const comprasLista = compras.filter((c) => c.idLista === lista.id).sort((a, b) => b.id - a.id);
    const ultima = comprasLista[0];
    const cantProd = (lista.productoIds || []).length;

    const card = document.createElement('div');
    card.className = 'big-card';
    card.innerHTML = `
      <div class="card-top">
        <div class="icon-badge-sm" style="margin-right:0">
          <svg viewBox="0 0 24 24" class="cart-svg"><path d="M7 18c-1.1 0-1.99.9-1.99 2S5.9 22 7 22s2-.9 2-2-.9-2-2-2zM1 2v2h2l3.6 7.59-1.35 2.45c-.16.28-.25.61-.25.96 0 1.1.9 2 2 2h12v-2H7.42c-.14 0-.25-.11-.25-.25l.03-.12.9-1.63h7.45c.75 0 1.41-.41 1.75-1.03l3.58-6.49A.996.996 0 0 0 20 4H5.21l-.94-2H1zm16 16c-1.1 0-1.99.9-1.99 2s.89 2 1.99 2 2-.9 2-2-.9-2-2-2z"/></svg>
        </div>
        <div style="flex:1;min-width:0">
          <div class="card-title">${escapeHtml(lista.titulo)}</div>
          <div class="card-sub">Creada: ${escapeHtml(lista.fechaCreacion)}</div>
        </div>
        <span class="badge-green">${cantProd === 1 ? '1 prod.' : cantProd + ' prod.'}</span>
      </div>
      <div class="card-divider"></div>
      <div class="card-stats">
        <div>
          <div class="stat-label">Última visita al supermercado</div>
          <div class="stat-val">${ultima ? escapeHtml(ultima.fechaHora) : 'Sin compras aún'}</div>
        </div>
        <div style="text-align:right">
          <div class="stat-label">Último total</div>
          <div class="stat-total">${formatearPrecio(ultima ? ultima.total : 0)}</div>
        </div>
      </div>
      <div class="card-footer">
        <span class="card-hint">Toca para comprar →</span>
        <div class="card-actions-inline">
          <button class="btn-text-teal" data-act="editar">Editar</button>
          <button class="btn-text-red" data-act="eliminar">Eliminar</button>
        </div>
      </div>
    `;

    // Pulsación larga para editar
    let pressTimer = null;
    card.addEventListener('touchstart', () => {
      pressTimer = setTimeout(() => abrirEdicionLista(lista), 650);
    }, { passive: true });
    card.addEventListener('touchend', () => clearTimeout(pressTimer));
    card.addEventListener('touchmove', () => clearTimeout(pressTimer));

    card.addEventListener('click', (e) => {
      const act = e.target.getAttribute('data-act');
      if (act === 'editar') {
        e.stopPropagation();
        abrirEdicionLista(lista);
      } else if (act === 'eliminar') {
        e.stopPropagation();
        abrirModalEliminarLista(lista);
      } else {
        iniciarOVerCompra(lista);
      }
    });

    cont.appendChild(card);
  }
}

function abrirEdicionLista(lista) {
  idListaEditando = lista.id;
  seleccionadosLista = new Set(lista.productoIds || []);
  document.getElementById('txtnomlista').value = lista.titulo;
  navegarA('view-nueva-lista');
}

function abrirModalEliminarLista(lista) {
  const wrap = document.createElement('div');
  const inputClave = document.createElement('input');
  inputClave.type = 'password';
  inputClave.inputMode = 'numeric';
  inputClave.maxLength = 7;
  inputClave.placeholder = 'Ingresa tu contraseña';
  const err = document.createElement('small');
  err.className = 'field-error';
  wrap.append(inputClave, err);

  abrirModal({
    titulo: 'Confirmar eliminación',
    mensaje: `Para eliminar '${lista.titulo}' y su historial asociado, ingresa la clave de tu usuario:`,
    bodyEl: wrap,
    botones: [
      { texto: 'Cancelar', clase: 'modal-btn-cancel' },
      {
        texto: 'Eliminar',
        clase: 'modal-btn-danger',
        onClick: async () => {
          const clave = inputClave.value.trim();
          const esperada = usuarioActual?.contrasena || '123';
          if (!clave) {
            err.textContent = 'Debes ingresar tu contraseña';
            return true;
          }
          if (clave !== esperada) {
            err.textContent = 'Contraseña incorrecta';
            inputClave.value = '';
            return true;
          }
          // Eliminar lista y sus compras asociadas
          const compras = (await storeGetAll('compras')).filter((c) => c.idLista === lista.id);
          const detalles = await storeGetAll('compra_detalle');
          for (const c of compras) {
            for (const d of detalles.filter((x) => x.idCompra === c.id)) {
              await storeDelete('compra_detalle', d.id);
            }
            await storeDelete('compras', c.id);
          }
          await storeDelete('listas', lista.id);
          cerrarModal();
          await renderAccederListas();
          mostrarToast(`Lista '${lista.titulo}' eliminada`);
          return true;
        }
      }
    ]
  });
}

// ==================== 7. COMPRAR LISTA (SUPERMERCADO) ====================
function configurarComprar() {
  document.getElementById('btnAlternarTodo').addEventListener('click', () => {
    const hayAlgunaExpandida = Object.values(categoriasExpandidas).some(Boolean);
    const nuevo = !hayAlgunaExpandida;
    for (const k of Object.keys(categoriasExpandidas)) categoriasExpandidas[k] = nuevo;
    pintarItemsCompra();
  });

  document.getElementById('btnfinalizar').addEventListener('click', async () => {
    const total = await recalcularTotalCompra(compraActivaId);
    abrirModal({
      titulo: 'Finalizar Compra',
      mensaje: `Se guardará esta compra con fecha ${compraFechaHora} y un total de ${formatearPrecio(total)}.\n\nLa próxima vez que abras esta lista, todos los productos volverán a estar listos (en rojo) para reutilizarla.`,
      botones: [
        { texto: 'Seguir comprando', clase: 'modal-btn-cancel' },
        {
          texto: 'Finalizar',
          clase: 'modal-btn-ok',
          onClick: async () => {
            const prods = await storeGetAll('productos');
            for (const item of itemsCompraActual) {
              const p = prods.find((x) => x.id === item.idProducto);
              if (p) {
                item.nombreProducto = p.nombre;
                item.categoriaProducto = p.categoria;
                await storePut('compra_detalle', item);
              }
            }
            const compras = await storeGetAll('compras');
            const c = compras.find((x) => x.id === compraActivaId);
            if (c) {
              c.finalizada = true;
              c.total = total;
              await storePut('compras', c);
            }
            mostrarToast(`Compra guardada: ${formatearPrecio(total)}`);
            navegarA('view-acceder-listas');
          }
        }
      ]
    });
  });
}

async function iniciarOVerCompra(lista) {
  listaCompraActiva = lista;
  const compras = await storeGetAll('compras');
  let activa = compras.filter((c) => c.idLista === lista.id && !c.finalizada).sort((a, b) => b.id - a.id)[0];

  if (!activa) {
    const fechaHora = fechaHoraActual();
    const idCompra = await storeAdd('compras', {
      idLista: lista.id,
      tituloLista: lista.titulo,
      fechaHora,
      total: 0,
      finalizada: false
    });
    const prods = await storeGetAll('productos');
    for (const idProd of lista.productoIds || []) {
      const p = prods.find((x) => x.id === idProd);
      if (p) {
        await storeAdd('compra_detalle', {
          idCompra,
          idProducto: p.id,
          nombreProducto: p.nombre,
          categoriaProducto: p.categoria,
          precioUnitario: p.precio,
          cantidad: 1,
          enCarrito: false
        });
      }
    }
    activa = { id: idCompra, fechaHora };
  }

  compraActivaId = activa.id;
  compraFechaHora = activa.fechaHora;
  categoriasExpandidas = {};

  document.getElementById('tvTituloCompra').textContent = lista.titulo;
  document.getElementById('tvFechaHoraCompra').textContent = `Uso: ${compraFechaHora}`;

  await navegarA('view-comprar');
  await cargarItemsCompra();
}

async function cargarItemsCompra() {
  const allDet = await storeGetAll('compra_detalle');
  const prods = await storeGetAll('productos');
  itemsCompraActual = allDet
    .filter((d) => d.idCompra === compraActivaId)
    .map((d) => {
      const p = prods.find((x) => x.id === d.idProducto);
      return {
        ...d,
        nombreProducto: p ? p.nombre : d.nombreProducto,
        categoriaProducto: p ? p.categoria : d.categoriaProducto,
        cantidad: d.cantidad || 1
      };
    })
    .sort((a, b) => a.nombreProducto.localeCompare(b.nombreProducto));

  for (const it of itemsCompraActual) {
    if (categoriasExpandidas[it.categoriaProducto] === undefined) {
      categoriasExpandidas[it.categoriaProducto] = true;
    }
  }
  pintarItemsCompra();
}

async function recalcularTotalCompra(idCompra) {
  const dets = (await storeGetAll('compra_detalle')).filter((d) => d.idCompra === idCompra);
  const total = dets.filter((d) => d.enCarrito).reduce((s, d) => s + d.precioUnitario * (d.cantidad || 1), 0);
  const compras = await storeGetAll('compras');
  const c = compras.find((x) => x.id === idCompra);
  if (c) {
    c.total = total;
    await storePut('compras', c);
  }
  return total;
}

function pintarItemsCompra() {
  const cont = document.getElementById('contenedorCategoriasCompra');
  cont.innerHTML = '';

  const btnTodo = document.getElementById('btnAlternarTodo');
  if (itemsCompraActual.length === 0) {
    btnTodo.classList.add('hidden');
    cont.innerHTML = `<div class="empty-state">Esta lista no tiene productos asociados.</div>`;
    actualizarResumenCompra();
    return;
  }

  btnTodo.classList.remove('hidden');
  const hayExpandida = Object.values(categoriasExpandidas).some(Boolean);
  btnTodo.textContent = hayExpandida ? '▲ Contraer todo' : '▼ Expandir todo';

  const grupos = agruparPorCategorias(itemsCompraActual, (it) => it.categoriaProducto);
  for (const [cat, itemsCat] of grupos) {
    const [acento, fondo] = obtenerColoresCategoria(cat);
    const expandida = categoriasExpandidas[cat] !== false;
    const enCarritoCat = itemsCat.filter((i) => i.enCarrito).length;
    const pendientesCat = itemsCat.length - enCarritoCat;
    const flecha = expandida ? '▼' : '▶';
    const check = pendientesCat === 0 ? ' ✓' : '';

    const fs = document.createElement('fieldset');
    fs.className = 'cat-fieldset';
    fs.style.borderColor = acento;

    const leg = document.createElement('legend');
    leg.textContent = `${flecha} ${cat}  (${enCarritoCat}/${itemsCat.length})${check}`;
    leg.style.color = acento;
    leg.style.background = fondo;
    leg.style.borderColor = acento;
    leg.onclick = () => {
      categoriasExpandidas[cat] = !expandida;
      pintarItemsCompra();
    };
    fs.appendChild(leg);

    if (!expandida) {
      const res = document.createElement('div');
      res.className = 'collapsed-summary';
      res.textContent = `${pendientesCat} pendiente(s), ${enCarritoCat} en carrito — Toca para expandir`;
      res.onclick = () => {
        categoriasExpandidas[cat] = true;
        pintarItemsCompra();
      };
      fs.appendChild(res);
    } else {
      for (const item of itemsCat) {
        const div = document.createElement('div');
        div.className = `compra-item ${item.enCarrito ? 'verde' : 'rojo'}`;
        div.innerHTML = `
          <div>
            <div class="compra-item-name">${escapeHtml(item.nombreProducto)}</div>
            <div class="compra-item-status">${item.enCarrito ? '✓ Añadido al carrito' : '• Pendiente (tocar para añadir)'}</div>
          </div>
          <span class="price-badge" data-edit="1">${item.cantidad}x ${formatearPrecio(item.precioUnitario)}</span>
        `;
        div.addEventListener('click', async (e) => {
          if (e.target.getAttribute('data-edit')) {
            e.stopPropagation();
            abrirModalEditarItemCompra(item);
            return;
          }
          item.enCarrito = !item.enCarrito;
          await storePut('compra_detalle', item);
          await recalcularTotalCompra(compraActivaId);
          pintarItemsCompra();
        });
        fs.appendChild(div);
      }
    }
    cont.appendChild(fs);
  }
  actualizarResumenCompra();
}

function actualizarResumenCompra() {
  const enCarrito = itemsCompraActual.filter((i) => i.enCarrito).length;
  const totalDinero = itemsCompraActual
    .filter((i) => i.enCarrito)
    .reduce((s, i) => s + i.precioUnitario * (i.cantidad || 1), 0);

  document.getElementById('tvProgresoCarrito').textContent = `En carrito: ${enCarrito} / ${itemsCompraActual.length}`;
  document.getElementById('tvTotalCarrito').textContent = `Total: ${formatearPrecio(totalDinero)}`;
}

function abrirModalEditarItemCompra(item) {
  const wrap = document.createElement('div');
  const lblP = document.createElement('div');
  lblP.textContent = 'Precio unitario ($):';
  lblP.style.fontSize = '13px';
  lblP.style.fontWeight = '700';
  lblP.style.marginBottom = '4px';

  const inpP = document.createElement('input');
  inpP.type = 'number';
  inpP.inputMode = 'numeric';
  inpP.value = item.precioUnitario;
  inpP.style.marginBottom = '12px';

  const lblC = document.createElement('div');
  lblC.textContent = 'Cantidad:';
  lblC.style.fontSize = '13px';
  lblC.style.fontWeight = '700';
  lblC.style.marginBottom = '4px';

  const inpC = document.createElement('input');
  inpC.type = 'number';
  inpC.inputMode = 'numeric';
  inpC.min = 1;
  inpC.value = item.cantidad || 1;

  wrap.append(lblP, inpP, lblC, inpC);

  abrirModal({
    titulo: item.nombreProducto,
    mensaje: 'Actualiza el precio unitario y la cantidad llevada:',
    bodyEl: wrap,
    botones: [
      { texto: 'Cancelar', clase: 'modal-btn-cancel' },
      {
        texto: 'Guardar',
        clase: 'modal-btn-ok',
        onClick: async () => {
          item.precioUnitario = Math.max(0, parseInt(inpP.value, 10) || 0);
          item.cantidad = Math.max(1, parseInt(inpC.value, 10) || 1);
          await storePut('compra_detalle', item);
          // Actualizar también precio de referencia en catálogo
          const prods = await storeGetAll('productos');
          const p = prods.find((x) => x.id === item.idProducto);
          if (p) {
            p.precio = item.precioUnitario;
            await storePut('productos', p);
          }
          await recalcularTotalCompra(compraActivaId);
          pintarItemsCompra();
        }
      }
    ]
  });
}

// ==================== 8. HISTORIAL Y BOLETA ====================
function configurarHistorial() {
  document.getElementById('txtBuscarHistorial').addEventListener('input', (e) => {
    pintarTarjetasHistorial(e.target.value);
  });
  document.getElementById('btnVolverHistorial').addEventListener('click', () => {
    navegarA('view-historial');
  });
}

async function renderHistorial() {
  const compras = (await storeGetAll('compras')).sort((a, b) => b.id - a.id);
  const listas = await storeGetAll('listas');
  const detalles = await storeGetAll('compra_detalle');

  historialTodos = compras.map((c) => {
    const l = listas.find((x) => x.id === c.idLista);
    const dets = detalles.filter((d) => d.idCompra === c.id);
    return {
      ...c,
      tituloLista: l ? l.titulo : c.tituloLista || 'Lista',
      productosComprados: dets.filter((d) => d.enCarrito).length,
      totalProductos: dets.length
    };
  });

  comparacionPorCompra = {};
  for (let i = 0; i < historialTodos.length; i++) {
    const act = historialTodos[i];
    const ant = historialTodos.slice(i + 1).find((x) => x.idLista === act.idLista);
    if (ant) {
      const diff = act.total - ant.total;
      if (diff > 0) {
        comparacionPorCompra[act.id] = {
          texto: `▲ +${formatearPrecio(diff)} más que la compra anterior`,
          clase: 'comp-up'
        };
      } else if (diff < 0) {
        comparacionPorCompra[act.id] = {
          texto: `▼ -${formatearPrecio(-diff)} menos que la compra anterior`,
          clase: 'comp-down'
        };
      } else {
        comparacionPorCompra[act.id] = {
          texto: '= Mismo costo que la compra anterior',
          clase: 'comp-neutral'
        };
      }
    } else {
      comparacionPorCompra[act.id] = {
        texto: '★ Primera compra registrada de esta lista',
        clase: 'comp-neutral'
      };
    }
  }

  pintarTarjetasHistorial(document.getElementById('txtBuscarHistorial').value);
}

function pintarTarjetasHistorial(textoBusqueda) {
  const filtro = normalizar(textoBusqueda);
  const filtrados = !filtro
    ? historialTodos
    : historialTodos.filter((reg) => {
        const estado = reg.finalizada ? 'finalizada' : 'en curso';
        const comp = comparacionPorCompra[reg.id]?.texto || '';
        const todo = `${reg.tituloLista} ${reg.fechaHora} ${estado} ${reg.total} ${formatearPrecio(reg.total)} ${reg.productosComprados}/${reg.totalProductos} ${comp}`;
        return normalizar(todo).includes(filtro);
      });

  const barra = document.getElementById('barraResumenHistorial');
  const cont = document.getElementById('contenedorTarjetasHistorial');
  cont.innerHTML = '';

  if (filtrados.length === 0) {
    barra.classList.add('hidden');
    cont.innerHTML = `<div class="empty-state">${
      historialTodos.length === 0
        ? 'Aún no hay compras registradas.<br/>Accede a una lista y marca tus productos en el supermercado.'
        : `No se encontraron compras que coincidan con '${escapeHtml(textoBusqueda)}'.`
    }</div>`;
    return;
  }

  barra.classList.remove('hidden');
  const prom = Math.round(filtrados.reduce((s, r) => s + r.total, 0) / filtrados.length);
  document.getElementById('tvCantidadVisitas').textContent =
    `Mostrando: ${filtrados.length === 1 ? '1 compra' : filtrados.length + ' compras'}`;
  document.getElementById('tvPromedioGasto').textContent = `Promedio: ${formatearPrecio(prom)}`;

  for (const reg of filtrados) {
    const comp = comparacionPorCompra[reg.id];
    const card = document.createElement('div');
    card.className = 'big-card';
    card.innerHTML = `
      <div class="card-top" style="justify-content:space-between">
        <div class="card-title" style="font-size:17px">${escapeHtml(reg.tituloLista)}</div>
        <span class="${reg.finalizada ? 'badge-green' : 'badge-amber'}">${reg.finalizada ? '✓ Finalizada' : '• En curso'}</span>
      </div>
      <div class="card-divider"></div>
      <div class="card-stats">
        <div>
          <div class="stat-val">Fecha y hora: ${escapeHtml(reg.fechaHora)}</div>
          <div class="card-sub">En carrito: ${reg.productosComprados} / ${reg.totalProductos} prod.</div>
        </div>
        <div style="text-align:right">
          <div class="stat-label">Total gastado</div>
          <div class="stat-total">${formatearPrecio(reg.total)}</div>
        </div>
      </div>
      <div class="comp-banner ${comp.clase}">${escapeHtml(comp.texto)}</div>
      <div class="card-footer">
        <span class="card-hint-teal">Toca para ver boleta →</span>
        <button class="btn-text-red" data-del="1">Eliminar</button>
      </div>
    `;

    card.addEventListener('click', (e) => {
      ocultarTeclado();
      if (e.target.getAttribute('data-del')) {
        e.stopPropagation();
        iniciarEliminarCompraHistorial(reg);
      } else {
        abrirBoleta(reg);
      }
    });
    cont.appendChild(card);
  }
}

function iniciarEliminarCompraHistorial(reg) {
  const numBoleta = String(reg.id).padStart(5, '0');
  abrirModal({
    titulo: 'Confirmar Eliminación',
    mensaje: `¿Está Seguro(a) de Querer Eliminar La Compra (N° ${numBoleta} — ${reg.fechaHora})?`,
    botones: [
      { texto: 'Cancelar', clase: 'modal-btn-cancel' },
      {
        texto: 'Aceptar',
        clase: 'modal-btn-danger',
        onClick: () => {
          cerrarModal();
          abrirSegundaCapaEliminarCompra(reg, numBoleta);
          return true;
        }
      }
    ]
  });
}

function abrirSegundaCapaEliminarCompra(reg, numBoleta) {
  const wrap = document.createElement('div');
  const inp = document.createElement('input');
  inp.type = 'text';
  inp.placeholder = 'Ingresa tu nombre de usuario';
  const err = document.createElement('small');
  err.className = 'field-error';
  wrap.append(inp, err);

  abrirModal({
    titulo: 'Verificación de Seguridad',
    mensaje: `Escribe tu nombre de usuario para confirmar definitivamente la eliminación de la compra N° ${numBoleta}:`,
    bodyEl: wrap,
    botones: [
      { texto: 'Cancelar', clase: 'modal-btn-cancel' },
      {
        texto: 'Eliminar',
        clase: 'modal-btn-danger',
        onClick: async () => {
          const val = inp.value.trim();
          const esperado = usuarioActual?.nombre || 'admin';
          if (!val) {
            err.textContent = 'Debes ingresar tu nombre de usuario';
            return true;
          }
          if (val !== esperado) {
            err.textContent = 'Nombre de usuario incorrecto';
            inp.value = '';
            return true;
          }
          const dets = (await storeGetAll('compra_detalle')).filter((d) => d.idCompra === reg.id);
          for (const d of dets) await storeDelete('compra_detalle', d.id);
          await storeDelete('compras', reg.id);
          cerrarModal();
          await renderHistorial();
          mostrarToast(`Compra N° ${numBoleta} eliminada`);
          return true;
        }
      }
    ]
  });
}

async function abrirBoleta(reg) {
  await navegarA('view-boleta');
  const num = String(reg.id).padStart(5, '0');
  document.getElementById('tvBoletaLista').textContent = reg.tituloLista;
  document.getElementById('tvBoletaNumeroFecha').textContent = `N° ${num}  |  ${reg.fechaHora}`;

  const est = document.getElementById('tvBoletaEstado');
  est.textContent = reg.finalizada ? '✓ FINALIZADA' : '• EN CURSO';
  est.className = reg.finalizada ? 'badge-green' : 'badge-amber';

  const dets = (await storeGetAll('compra_detalle'))
    .filter((d) => d.idCompra === reg.id && d.enCarrito)
    .sort((a, b) => (a.categoriaProducto || '').localeCompare(b.categoriaProducto || '') || (a.nombreProducto || '').localeCompare(b.nombreProducto || ''));

  const cont = document.getElementById('contenedorLineasBoleta');
  cont.innerHTML = '';

  if (dets.length === 0) {
    cont.innerHTML = `<div style="text-align:center;padding:18px 0;color:var(--text-secondary);font-size:13px;">No se marcaron productos en el carrito durante esta visita.</div>`;
    document.getElementById('tvBoletaArticulos').textContent = '0 (0 unid.)';
    document.getElementById('tvBoletaTotalFinal').textContent = formatearPrecio(reg.total);
    return;
  }

  let totalUnid = 0;
  let totalMonto = 0;
  for (const d of dets) {
    const cant = d.cantidad || 1;
    const neto = d.precioUnitario * cant;
    totalUnid += cant;
    totalMonto += neto;
    const [acento, fondo] = obtenerColoresCategoria(d.categoriaProducto);

    const row = document.createElement('div');
    row.className = 'boleta-row';
    row.innerHTML = `
      <div class="col-prod">
        <div style="font-size:14px;font-weight:800;color:var(--text-primary)">${escapeHtml(d.nombreProducto)}</div>
        <div style="margin-top:2px;display:flex;align-items:center;flex-wrap:wrap">
          <span class="cat-pill" style="color:${acento};background:${fondo};border-color:${acento};font-size:10px;padding:1px 6px;">
            ${escapeHtml(d.categoriaProducto)}
          </span>
          ${cant > 1 ? `<span class="boleta-unit">(${formatearPrecio(d.precioUnitario)} c/u)</span>` : ''}
        </div>
      </div>
      <div class="col-cant">${cant}</div>
      <div class="col-neto">${formatearPrecio(neto)}</div>
    `;
    cont.appendChild(row);
  }

  document.getElementById('tvBoletaArticulos').textContent = `${dets.length} (${totalUnid} unid.)`;
  document.getElementById('tvBoletaTotalFinal').textContent = formatearPrecio(totalMonto);
}

// ==================== HELPERS ====================
function agruparPorCategorias(lista, getCat) {
  const orden = cacheCategorias.map((c) => c.nombre);
  const mapa = new Map();
  for (const cat of orden) {
    const sub = lista.filter((x) => getCat(x) === cat);
    if (sub.length > 0) mapa.set(cat, sub);
  }
  for (const item of lista) {
    const c = getCat(item);
    if (!mapa.has(c)) mapa.set(c, lista.filter((x) => getCat(x) === c));
  }
  return mapa;
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// ==================== INICIO ====================
window.addEventListener('DOMContentLoaded', async () => {
  await abrirDB();
  cacheCategorias = await storeGetAll('categorias');

  configurarLogin();
  configurarMenu();
  configurarCategorias();
  configurarProductos();
  configurarNuevaLista();
  configurarComprar();
  configurarHistorial();

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
});
