// Páginas HTML con CSS y JS inline: sin CDNs ni fuentes externas,
// para que la app funcione entera en el plan gratuito de Cloudflare.
// Todo dato que viene de la API se escapa antes de interpolarlo en HTML.

export function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const CSS = `
  * { box-sizing: border-box; }
  body { font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
         margin: 0; padding: 16px; background: #f4f6f8; color: #1c2733; }
  main { max-width: 960px; margin: 0 auto; }
  h1 { font-size: 1.5rem; margin: 8px 0 16px; }
  h2 { font-size: 1.15rem; margin: 0 0 12px; }
  section { background: #fff; border: 1px solid #d9e1e8; border-radius: 10px;
            padding: 16px; margin-bottom: 16px; }
  label { display: block; font-weight: 600; margin: 12px 0 4px; }
  input, select, textarea { width: 100%; padding: 10px; font-size: 1rem;
    border: 1px solid #b9c6d2; border-radius: 8px; background: #fff; }
  textarea { min-height: 90px; }
  button, .boton { display: inline-block; padding: 10px 18px; font-size: 1rem;
    border: 0; border-radius: 8px; background: #1463b8; color: #fff;
    cursor: pointer; text-decoration: none; margin-top: 14px; }
  button.secundario, .boton.secundario { background: #e8eef4; color: #1c2733; }
  button.peligro { background: #b3261e; }
  button.pequeno { padding: 6px 12px; font-size: .9rem; margin-top: 0; }
  button:disabled { opacity: .5; cursor: default; }
  .info { background: #eef4fb; border-radius: 8px; padding: 12px; margin-top: 12px; }
  .disclaimer { background: #fff8e1; border: 1px solid #e6cf7a; border-radius: 8px;
                padding: 12px; margin-top: 16px; white-space: pre-wrap; }
  .errores { background: #fdecea; border: 1px solid #e5a09c; border-radius: 8px;
             padding: 12px 12px 12px 32px; margin-top: 14px; }
  .exito { background: #e6f4ea; border: 1px solid #8fce9f; border-radius: 8px;
           padding: 12px; margin-top: 14px; }
  .oculto { display: none; }
  .tabla { overflow-x: auto; margin-top: 12px; }
  table { border-collapse: collapse; width: 100%; font-size: .95rem; }
  th, td { border-bottom: 1px solid #e1e8ef; padding: 8px; text-align: left;
           vertical-align: top; }
  .checks label { display: inline-flex; align-items: center; gap: 6px;
                  font-weight: 400; margin: 6px 14px 6px 0; }
  .checks input { width: auto; }
  .almacenes-tools { display: flex; flex-wrap: wrap; align-items: center;
                     gap: 8px; margin: 8px 0; }
  .almacenes-tools input[type="search"] { flex: 1 1 220px; width: auto; }
  .almacenes-tools button { margin-top: 0; }
  .almacenes-contador { font-weight: 600; }
  .almacenes-ayuda { color: #52616e; font-size: .9rem; margin: 0 0 8px; }
  .almacenes-lista { display: grid;
                     grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
                     gap: 2px 14px; max-height: 260px; overflow-y: auto;
                     border: 1px solid #d9e1e8; border-radius: 8px;
                     padding: 8px 12px; }
  .almacenes-lista label { display: flex; align-items: flex-start; gap: 6px;
                           font-weight: 400; margin: 4px 0; }
  .almacenes-lista input { margin-top: 3px; flex: none; }
  .almacenes-lista .sin-resultados { color: #52616e; margin: 4px 0; }
  .etiqueta-restringido { display: inline-block; background: #fff3cd;
                          border: 1px solid #e6cf7a; border-radius: 999px;
                          padding: 2px 10px; font-size: .88rem;
                          white-space: nowrap; }
  .fila { display: flex; flex-wrap: wrap; gap: 12px; }
  .fila > div { flex: 1 1 180px; }
  .acciones { white-space: nowrap; }
  .cabecera { display: flex; flex-wrap: wrap; align-items: center;
              justify-content: space-between; gap: 8px; }
`;

function layout(title, bodyHtml, script) {
  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>${CSS}</style>
</head>
<body>
<main>
${bodyHtml}
</main>
<script>
"use strict";
function esc(v) {
  return String(v == null ? "" : v)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
function mostrarErrores(el, errores) {
  el.className = "errores";
  el.innerHTML = errores.map(function (e) { return "<li>" + esc(e) + "</li>"; }).join("");
}
async function api(ruta, opciones) {
  opciones = opciones || {};
  opciones.headers = Object.assign(
    { "Content-Type": "application/json", "X-Requested-With": "fetch" },
    opciones.headers || {}
  );
  var res = await fetch(ruta, opciones);
  var datos = null;
  try { datos = await res.json(); } catch (e) { datos = null; }
  if (!res.ok) {
    var err = new Error("api");
    err.status = res.status;
    err.errores = (datos && datos.errores) || ["Ha ocurrido un error inesperado."];
    err.datos = datos;
    throw err;
  }
  return datos;
}
${script}
</script>
</body>
</html>`;
}

// ---------------- Página pública de petición ----------------

export function publicPage(appName) {
  const body = `
<h1>${escapeHtml(appName)}</h1>
<section>
  <div id="mensaje"></div>
  <label for="almacen">Almacén</label>
  <select id="almacen"></select>
  <label for="material">Material</label>
  <select id="material"></select>
  <div id="info" class="info oculto"></div>
  <label for="cantidad">Cantidad</label>
  <input id="cantidad" type="number" inputmode="numeric" min="1" step="1">
  <div id="disclaimer" class="disclaimer oculto"></div>
  <button id="confirmar" type="button">Confirmar pedido</button>
</section>
<p><a href="/admin">Acceso administradores</a></p>`;

  const script = `
var catalogo = { almacenes: [], materiales: [], disclaimer: "" };
var selAlmacen = document.getElementById("almacen");
var selMaterial = document.getElementById("material");
var inputCantidad = document.getElementById("cantidad");
var divInfo = document.getElementById("info");
var divMensaje = document.getElementById("mensaje");

function materialActual() {
  return catalogo.materiales.find(function (m) { return m.codigo === selMaterial.value; }) || null;
}

function pintarMateriales() {
  var almacen = selAlmacen.value;
  var disponibles = catalogo.materiales.filter(function (m) {
    return m.almacenes.indexOf(almacen) !== -1;
  });
  selMaterial.innerHTML = disponibles.length
    ? disponibles.map(function (m) {
        return '<option value="' + esc(m.codigo) + '">' + esc(m.codigo) + " - " + esc(m.descripcion) + "</option>";
      }).join("")
    : '<option value="">Sin materiales para este almacén</option>';
  pintarInfo();
}

function pintarInfo() {
  var m = materialActual();
  if (!m) { divInfo.className = "info oculto"; divInfo.innerHTML = ""; return; }
  divInfo.className = "info";
  divInfo.innerHTML =
    "<strong>" + esc(m.descripcion) + "</strong><br>" +
    "Proveedor: " + esc(m.proveedor) + "<br>" +
    "Cantidad en múltiplos de " + esc(m.multiplo) + ", máximo " + esc(m.maximo) + ".";
  inputCantidad.min = m.multiplo;
  inputCantidad.max = m.maximo;
  inputCantidad.step = m.multiplo;
  if (!inputCantidad.value) inputCantidad.value = m.multiplo;
}

selAlmacen.addEventListener("change", pintarMateriales);
selMaterial.addEventListener("change", pintarInfo);

document.getElementById("confirmar").addEventListener("click", async function () {
  divMensaje.className = ""; divMensaje.innerHTML = "";
  try {
    var datos = await api("/api/orders", {
      method: "POST",
      body: JSON.stringify({
        almacen: selAlmacen.value,
        codigo_material: selMaterial.value,
        cantidad: Number(inputCantidad.value)
      })
    });
    divMensaje.className = "exito";
    divMensaje.textContent = "Pedido registrado con el número " + datos.id + ". Gracias.";
  } catch (err) {
    mostrarErrores(divMensaje, err.errores || ["No se ha podido registrar el pedido."]);
  }
});

(async function cargar() {
  try {
    catalogo = await api("/api/catalog");
  } catch (err) {
    mostrarErrores(divMensaje, err.errores || ["No se ha podido cargar el catálogo."]);
    return;
  }
  selAlmacen.innerHTML = catalogo.almacenes.length
    ? catalogo.almacenes.map(function (a) {
        return '<option value="' + esc(a.codigo) + '">' + esc(a.codigo) + " - " + esc(a.descripcion) + "</option>";
      }).join("")
    : '<option value="">Todavía no hay almacenes configurados</option>';
  if (catalogo.disclaimer) {
    var d = document.getElementById("disclaimer");
    d.className = "disclaimer";
    d.textContent = catalogo.disclaimer;
  }
  pintarMateriales();
})();
`;

  return layout(appName, body, script);
}

// ---------------- Página de administración ----------------

export function adminPage(appName, { googleEnabled = false } = {}) {
  const body = `
<div class="cabecera">
  <h1>Panel de Administración</h1>
  <span id="sesion" class="oculto">
    <span id="quien"></span>
    <button id="salir" type="button" class="secundario pequeno">Cerrar sesión</button>
  </span>
</div>
<div id="mensaje"></div>

<section id="entrar" class="oculto">
  <p>Entra con tu correo y contraseña de administrador.</p>
  <form id="form-login">
    <label for="login-email">Correo electrónico</label>
    <input id="login-email" type="email" autocomplete="username" required>
    <label for="login-password">Contraseña</label>
    <input id="login-password" type="password" autocomplete="current-password" required>
    <button type="submit">Entrar</button>
  </form>
  ${googleEnabled ? '<p><a class="boton secundario" href="/auth/login">Entrar con Google</a></p>' : ""}
  <p>¿Primera vez o has olvidado la contraseña? Pide a un superadministrador
     un enlace de activación.</p>
</section>

<section id="sinacceso" class="oculto">
  <p>Tu cuenta no tiene acceso de administrador. Pide a un superadministrador que añada tu correo.</p>
</section>

<div id="panel" class="oculto">
  <section>
    <h2>Pedidos</h2>
    <a class="boton secundario" href="/api/admin/orders.csv">Descargar pedidos (CSV)</a>
    <div class="tabla"><table id="tabla-pedidos"></table></div>
  </section>

  <section>
    <h2>Materiales</h2>
    <a class="boton secundario" href="/api/admin/materials.csv">Descargar materiales (CSV)</a>
    <form id="form-material">
      <div class="fila">
        <div><label for="m-codigo">Código</label><input id="m-codigo" required></div>
        <div><label for="m-descripcion">Descripción</label><input id="m-descripcion" required></div>
        <div><label for="m-proveedor">Proveedor</label><input id="m-proveedor" required></div>
        <div><label for="m-ob">OB</label><input id="m-ob"></div>
        <div><label for="m-multiplo">Múltiplo</label><input id="m-multiplo" type="number" min="1" step="1" value="1" required></div>
        <div><label for="m-maximo">Máximo</label><input id="m-maximo" type="number" min="1" step="1" value="1" required></div>
      </div>
      <label>Almacenes permitidos</label>
      <div class="almacenes-tools">
        <input id="m-almacen-buscar" type="search"
               placeholder="Buscar por código o descripción"
               aria-label="Buscar almacén por código o descripción">
        <button type="button" id="m-marcar-todos" class="secundario pequeno">Marcar todos</button>
        <button type="button" id="m-desmarcar-todos" class="secundario pequeno">Desmarcar todos</button>
        <button type="button" id="m-invertir" class="secundario pequeno">Invertir</button>
        <span id="m-almacenes-contador" class="almacenes-contador"></span>
      </div>
      <p class="almacenes-ayuda">Los botones actúan solo sobre los almacenes
         visibles tras buscar; sin búsqueda, sobre todos. Para restringir un
         artículo a unos pocos almacenes: pulsa «Desmarcar todos», busca cada
         almacén y márcalo.</p>
      <div id="m-almacenes" class="checks almacenes-lista"></div>
      <div class="checks"><label><input id="m-bloqueado" type="checkbox"> Bloqueado</label></div>
      <button type="submit">Guardar material</button>
      <button type="button" id="m-nuevo" class="secundario">Nuevo</button>
    </form>
    <div class="tabla"><table id="tabla-materiales"></table></div>
  </section>

  <section>
    <h2>Almacenes</h2>
    <form id="form-almacen">
      <div class="fila">
        <div><label for="a-codigo">Código (4 dígitos)</label><input id="a-codigo" required maxlength="4"></div>
        <div><label for="a-descripcion">Descripción</label><input id="a-descripcion" required></div>
      </div>
      <button type="submit">Guardar almacén</button>
      <button type="button" id="a-nuevo" class="secundario">Nuevo</button>
    </form>
    <div class="tabla"><table id="tabla-almacenes"></table></div>
  </section>

  <section>
    <h2>Disclaimer</h2>
    <form id="form-disclaimer">
      <label for="d-texto">Texto que se muestra al pedir</label>
      <textarea id="d-texto"></textarea>
      <button type="submit">Guardar disclaimer</button>
    </form>
  </section>

  <section id="seccion-admins" class="oculto">
    <h2>Administradores</h2>
    <form id="form-admin">
      <div class="fila">
        <div><label for="ad-email">Correo electrónico</label><input id="ad-email" type="email" required></div>
        <div><label for="ad-role">Rol</label>
          <select id="ad-role">
            <option value="admin">Administrador</option>
            <option value="superadmin">Superadministrador</option>
          </select>
        </div>
      </div>
      <button type="submit">Añadir administrador</button>
    </form>
    <div id="invitacion" class="info oculto">
      <p><strong>Enlace de activación para <span id="invitacion-email"></span></strong></p>
      <p>Pásaselo a esa persona (por ejemplo, por WhatsApp o correo) para que
         cree su contraseña. Caduca en 7 días, solo sirve una vez y
         <strong>solo se muestra ahora</strong>: si se pierde, genera otro
         con el botón de la tabla.</p>
      <label for="invitacion-url">Enlace</label>
      <input id="invitacion-url" readonly>
      <button type="button" id="invitacion-copiar" class="secundario">Copiar enlace</button>
    </div>
    <div class="tabla"><table id="tabla-admins"></table></div>
  </section>
</div>
<p><a href="/">Volver a la petición de materiales</a></p>`;

  const script = `
var yo = null;
var almacenes = [];
var materiales = [];
var divMensaje = document.getElementById("mensaje");

function aviso(texto) {
  divMensaje.className = "exito";
  divMensaje.textContent = texto;
}
function fallo(err) {
  mostrarErrores(divMensaje, err.errores || ["Ha ocurrido un error inesperado."]);
}

async function cargarPanel() {
  var datos = await Promise.all([
    api("/api/admin/pedidos"),
    api("/api/admin/materiales"),
    api("/api/admin/almacenes"),
    api("/api/admin/disclaimer")
  ]);
  pintarPedidos(datos[0].pedidos);
  materiales = datos[1].materiales;
  almacenes = datos[2].almacenes;
  document.getElementById("d-texto").value = datos[3].disclaimer || "";
  pintarMateriales();
  pintarAlmacenes();
  pintarChecksMaterial([]);
  if (yo.role === "superadmin") {
    document.getElementById("seccion-admins").className = "";
    var admins = await api("/api/admin/admins");
    pintarAdmins(admins.admins);
  }
}

function pintarPedidos(pedidos) {
  var html = "<tr><th>Nº</th><th>Fecha</th><th>Almacén</th><th>Material</th>" +
    "<th>Descripción</th><th>Proveedor</th><th>OB</th><th>Cantidad</th><th>Estado</th></tr>";
  html += pedidos.map(function (p) {
    return "<tr><td>" + esc(p.id) + "</td><td>" + esc(String(p.fecha).replace("T", " ").slice(0, 16)) +
      "</td><td>" + esc(p.almacen) + "</td><td>" + esc(p.codigo_material) + "</td><td>" +
      esc(p.descripcion) + "</td><td>" + esc(p.proveedor) + "</td><td>" + esc(p.ob_value) +
      "</td><td>" + esc(p.cantidad) + "</td><td>" + esc(p.estado) + "</td></tr>";
  }).join("");
  document.getElementById("tabla-pedidos").innerHTML =
    pedidos.length ? html : "<tr><td>Todavía no hay pedidos.</td></tr>";
}

function normalizarTexto(texto) {
  return String(texto || "").toLowerCase()
    .normalize("NFD").replace(/[\\u0300-\\u036f]/g, "");
}

function checksAlmacenes(soloVisibles) {
  var selector = "#m-almacenes label" + (soloVisibles ? ":not(.oculto)" : "") + " input";
  return Array.prototype.slice.call(document.querySelectorAll(selector));
}

function actualizarContadorAlmacenes() {
  var marcados = checksAlmacenes(false).filter(function (c) { return c.checked; }).length;
  document.getElementById("m-almacenes-contador").textContent =
    marcados + " de " + almacenes.length + " almacenes permitidos";
}

function aplicarFiltroAlmacenes() {
  var busqueda = normalizarTexto(document.getElementById("m-almacen-buscar").value).trim();
  var visibles = 0;
  Array.prototype.forEach.call(
    document.querySelectorAll("#m-almacenes label[data-busqueda]"),
    function (label) {
      var coincide = !busqueda || label.dataset.busqueda.indexOf(busqueda) !== -1;
      label.className = coincide ? "" : "oculto";
      if (coincide) visibles++;
    }
  );
  var sinResultados = document.getElementById("m-almacenes-sin-resultados");
  if (sinResultados) sinResultados.className = visibles ? "sin-resultados oculto" : "sin-resultados";
  actualizarContadorAlmacenes();
}

function pintarChecksMaterial(seleccionados) {
  document.getElementById("m-almacenes").innerHTML = almacenes.length
    ? almacenes.map(function (a) {
        var checked = seleccionados.indexOf(a.codigo) !== -1 ? " checked" : "";
        var busqueda = normalizarTexto(a.codigo + " " + a.descripcion);
        return '<label data-busqueda="' + esc(busqueda) + '"><input type="checkbox" value="' +
          esc(a.codigo) + '"' + checked + "> " +
          esc(a.codigo) + " - " + esc(a.descripcion) + "</label>";
      }).join("") +
      '<p id="m-almacenes-sin-resultados" class="sin-resultados oculto">' +
      "Ningún almacén coincide con la búsqueda.</p>"
    : "Primero crea un almacén.";
  aplicarFiltroAlmacenes();
}

function pintarMateriales() {
  var html = "<tr><th>Código</th><th>Descripción</th><th>Proveedor</th><th>OB</th>" +
    "<th>Múltiplo</th><th>Máximo</th><th>Bloqueado</th><th>Almacenes</th><th></th></tr>";
  html += materiales.map(function (m) {
    var resumenAlmacenes;
    if (almacenes.length && m.almacenes.length >= almacenes.length) {
      resumenAlmacenes = "Todos (" + almacenes.length + ")";
    } else if (!m.almacenes.length) {
      resumenAlmacenes = '<span class="etiqueta-restringido">Ninguno</span>';
    } else {
      resumenAlmacenes = '<span class="etiqueta-restringido" title="' +
        esc(m.almacenes.join(", ")) + '">Restringido · ' + m.almacenes.length +
        (m.almacenes.length === 1 ? " almacén" : " almacenes") + "</span>";
    }
    return "<tr><td>" + esc(m.codigo) + "</td><td>" + esc(m.descripcion) + "</td><td>" +
      esc(m.proveedor) + "</td><td>" + esc(m.ob_value) + "</td><td>" + esc(m.multiplo) +
      "</td><td>" + esc(m.maximo) + "</td><td>" + (m.bloqueado ? "Sí" : "No") + "</td><td>" +
      resumenAlmacenes + '</td><td class="acciones">' +
      '<button type="button" class="secundario pequeno" data-editar-material="' + esc(m.codigo) + '">Editar</button> ' +
      '<button type="button" class="peligro pequeno" data-borrar-material="' + esc(m.codigo) + '">Eliminar</button>' +
      "</td></tr>";
  }).join("");
  document.getElementById("tabla-materiales").innerHTML =
    materiales.length ? html : "<tr><td>Todavía no hay materiales.</td></tr>";
}

function pintarAlmacenes() {
  var html = "<tr><th>Código</th><th>Descripción</th><th></th></tr>";
  html += almacenes.map(function (a) {
    return "<tr><td>" + esc(a.codigo) + "</td><td>" + esc(a.descripcion) +
      '</td><td class="acciones">' +
      '<button type="button" class="secundario pequeno" data-editar-almacen="' + esc(a.codigo) + '">Editar</button> ' +
      '<button type="button" class="peligro pequeno" data-borrar-almacen="' + esc(a.codigo) + '">Eliminar</button>' +
      "</td></tr>";
  }).join("");
  document.getElementById("tabla-almacenes").innerHTML =
    almacenes.length ? html : "<tr><td>Todavía no hay almacenes.</td></tr>";
}

function pintarAdmins(admins) {
  var html = "<tr><th>Correo</th><th>Rol</th><th>Contraseña</th><th>Desde</th><th></th></tr>";
  html += admins.map(function (a) {
    var propio = yo && a.email === yo.email;
    return "<tr><td>" + esc(a.email) + "</td><td>" + esc(a.role) + "</td><td>" +
      (a.has_password ? "Activada" : "Pendiente de activar") + "</td><td>" +
      esc(String(a.created_at).replace("T", " ").slice(0, 16)) + '</td><td class="acciones">' +
      '<button type="button" class="secundario pequeno" data-invite-admin="' + esc(a.email) +
      '" data-tiene-password="' + (a.has_password ? "1" : "") + '">' +
      (a.has_password ? "Restablecer contraseña" : "Enlace de activación") + "</button> " +
      '<button type="button" class="peligro pequeno" data-borrar-admin="' + esc(a.email) + '"' +
      (propio ? " disabled" : "") + ">Eliminar</button></td></tr>";
  }).join("");
  document.getElementById("tabla-admins").innerHTML = html;
}

function mostrarInvitacion(email, url) {
  document.getElementById("invitacion-email").textContent = email;
  document.getElementById("invitacion-url").value = url;
  document.getElementById("invitacion").className = "info";
  document.getElementById("invitacion").scrollIntoView({ behavior: "smooth" });
}

function limpiarMaterial() {
  document.getElementById("form-material").reset();
  document.getElementById("m-codigo").readOnly = false;
  document.getElementById("m-multiplo").value = 1;
  document.getElementById("m-maximo").value = 1;
  pintarChecksMaterial([]);
}
function limpiarAlmacen() {
  document.getElementById("form-almacen").reset();
  document.getElementById("a-codigo").readOnly = false;
}

document.getElementById("m-almacen-buscar").addEventListener("input", aplicarFiltroAlmacenes);
document.getElementById("m-almacenes").addEventListener("change", actualizarContadorAlmacenes);
document.getElementById("m-marcar-todos").addEventListener("click", function () {
  checksAlmacenes(true).forEach(function (c) { c.checked = true; });
  actualizarContadorAlmacenes();
});
document.getElementById("m-desmarcar-todos").addEventListener("click", function () {
  checksAlmacenes(true).forEach(function (c) { c.checked = false; });
  actualizarContadorAlmacenes();
});
document.getElementById("m-invertir").addEventListener("click", function () {
  checksAlmacenes(true).forEach(function (c) { c.checked = !c.checked; });
  actualizarContadorAlmacenes();
});

document.getElementById("m-nuevo").addEventListener("click", limpiarMaterial);
document.getElementById("a-nuevo").addEventListener("click", limpiarAlmacen);

document.getElementById("form-material").addEventListener("submit", async function (ev) {
  ev.preventDefault();
  var seleccionados = Array.prototype.slice
    .call(document.querySelectorAll("#m-almacenes input:checked"))
    .map(function (c) { return c.value; });
  try {
    await api("/api/admin/materiales", {
      method: "POST",
      body: JSON.stringify({
        codigo: document.getElementById("m-codigo").value,
        descripcion: document.getElementById("m-descripcion").value,
        proveedor: document.getElementById("m-proveedor").value,
        ob_value: document.getElementById("m-ob").value,
        multiplo: Number(document.getElementById("m-multiplo").value),
        maximo: Number(document.getElementById("m-maximo").value),
        bloqueado: document.getElementById("m-bloqueado").checked,
        almacenes: seleccionados
      })
    });
    aviso("Material guardado.");
    await cargarPanel();
    limpiarMaterial();
  } catch (err) { fallo(err); }
});

document.getElementById("form-almacen").addEventListener("submit", async function (ev) {
  ev.preventDefault();
  try {
    await api("/api/admin/almacenes", {
      method: "POST",
      body: JSON.stringify({
        codigo: document.getElementById("a-codigo").value,
        descripcion: document.getElementById("a-descripcion").value
      })
    });
    aviso("Almacén guardado.");
    await cargarPanel();
    limpiarAlmacen();
  } catch (err) { fallo(err); }
});

document.getElementById("form-disclaimer").addEventListener("submit", async function (ev) {
  ev.preventDefault();
  try {
    await api("/api/admin/disclaimer", {
      method: "PUT",
      body: JSON.stringify({ texto: document.getElementById("d-texto").value })
    });
    aviso("Disclaimer guardado.");
  } catch (err) { fallo(err); }
});

document.getElementById("form-admin").addEventListener("submit", async function (ev) {
  ev.preventDefault();
  try {
    var datos = await api("/api/admin/admins", {
      method: "POST",
      body: JSON.stringify({
        email: document.getElementById("ad-email").value,
        role: document.getElementById("ad-role").value
      })
    });
    aviso("Administrador guardado.");
    document.getElementById("form-admin").reset();
    await cargarPanel();
    if (datos.invite_url) mostrarInvitacion(datos.email, datos.invite_url);
  } catch (err) { fallo(err); }
});

document.getElementById("invitacion-copiar").addEventListener("click", async function () {
  var input = document.getElementById("invitacion-url");
  input.select();
  try {
    await navigator.clipboard.writeText(input.value);
    aviso("Enlace copiado.");
  } catch (e) {
    document.execCommand("copy");
    aviso("Enlace copiado.");
  }
});

document.getElementById("form-login").addEventListener("submit", async function (ev) {
  ev.preventDefault();
  try {
    await api("/auth/password-login", {
      method: "POST",
      body: JSON.stringify({
        email: document.getElementById("login-email").value,
        password: document.getElementById("login-password").value
      })
    });
    window.location.href = "/admin";
  } catch (err) { fallo(err); }
});

document.getElementById("panel").addEventListener("click", async function (ev) {
  var t = ev.target;
  try {
    if (t.dataset.editarMaterial) {
      var m = materiales.find(function (x) { return x.codigo === t.dataset.editarMaterial; });
      if (!m) return;
      document.getElementById("m-codigo").value = m.codigo;
      document.getElementById("m-codigo").readOnly = true;
      document.getElementById("m-descripcion").value = m.descripcion;
      document.getElementById("m-proveedor").value = m.proveedor;
      document.getElementById("m-ob").value = m.ob_value;
      document.getElementById("m-multiplo").value = m.multiplo;
      document.getElementById("m-maximo").value = m.maximo;
      document.getElementById("m-bloqueado").checked = !!m.bloqueado;
      document.getElementById("m-almacen-buscar").value = "";
      pintarChecksMaterial(m.almacenes);
      window.scrollTo(0, 0);
    } else if (t.dataset.borrarMaterial) {
      if (!confirm("¿Eliminar el material " + t.dataset.borrarMaterial + "?")) return;
      await api("/api/admin/materiales/" + encodeURIComponent(t.dataset.borrarMaterial), { method: "DELETE" });
      aviso("Material eliminado.");
      await cargarPanel();
    } else if (t.dataset.editarAlmacen) {
      var a = almacenes.find(function (x) { return x.codigo === t.dataset.editarAlmacen; });
      if (!a) return;
      document.getElementById("a-codigo").value = a.codigo;
      document.getElementById("a-codigo").readOnly = true;
      document.getElementById("a-descripcion").value = a.descripcion;
    } else if (t.dataset.borrarAlmacen) {
      if (!confirm("¿Eliminar el almacén " + t.dataset.borrarAlmacen + "?")) return;
      await api("/api/admin/almacenes/" + encodeURIComponent(t.dataset.borrarAlmacen), { method: "DELETE" });
      aviso("Almacén eliminado.");
      await cargarPanel();
    } else if (t.dataset.inviteAdmin) {
      var emailInv = t.dataset.inviteAdmin;
      var propioInv = yo && emailInv === yo.email;
      var textoConfirm = t.dataset.tienePassword
        ? "¿Restablecer la contraseña de " + emailInv + "? Su contraseña actual " +
          "y sus sesiones abiertas dejarán de funcionar."
        : "¿Generar un enlace de activación nuevo para " + emailInv +
          "? El enlace anterior dejará de funcionar.";
      if (propioInv) {
        textoConfirm += " Es tu propia cuenta: copia el enlace que se mostrará " +
          "y ábrelo para crear tu contraseña nueva, porque tu sesión actual se cerrará.";
      }
      if (!confirm(textoConfirm)) return;
      var inv = await api("/api/admin/admins/" + encodeURIComponent(emailInv) + "/invite", {
        method: "POST",
        body: "{}"
      });
      aviso("Enlace generado para " + emailInv + ".");
      if (!propioInv) await cargarPanel();
      mostrarInvitacion(inv.email, inv.invite_url);
    } else if (t.dataset.borrarAdmin) {
      if (!confirm("¿Quitar el acceso a " + t.dataset.borrarAdmin + "?")) return;
      await api("/api/admin/admins/" + encodeURIComponent(t.dataset.borrarAdmin), { method: "DELETE" });
      aviso("Administrador eliminado.");
      await cargarPanel();
    }
  } catch (err) { fallo(err); }
});

document.getElementById("salir").addEventListener("click", async function () {
  try { await api("/auth/logout", { method: "POST", body: "{}" }); } catch (e) {}
  window.location.href = "/admin";
});

(async function iniciar() {
  if (new URLSearchParams(window.location.search).get("error") === "login") {
    mostrarErrores(divMensaje, ["No se ha podido completar el acceso. Inténtalo de nuevo."]);
  }
  try {
    yo = await api("/api/admin/me");
  } catch (err) {
    if (err.status === 403) {
      document.getElementById("sinacceso").className = "";
      document.getElementById("sesion").className = "";
      if (err.datos && err.datos.email) {
        document.getElementById("quien").textContent = err.datos.email;
      }
    } else {
      document.getElementById("entrar").className = "";
    }
    return;
  }
  document.getElementById("sesion").className = "";
  document.getElementById("quien").textContent = yo.email + " (" + yo.role + ")";
  document.getElementById("panel").className = "";
  try { await cargarPanel(); } catch (err) { fallo(err); }
})();
`;

  return layout(`Panel de Administración - ${appName}`, body, script);
}

// ---------------- Página de activación de contraseña ----------------

export function setupPage(appName, { valid = false, email = "" } = {}) {
  const body = valid
    ? `
<h1>Crear tu contraseña</h1>
<section>
  <div id="mensaje"></div>
  <p>Estás activando el acceso de administrador para
     <strong>${escapeHtml(email)}</strong>. Elige una contraseña de al
     menos 10 caracteres.</p>
  <form id="form-setup">
    <label for="setup-password">Contraseña nueva</label>
    <input id="setup-password" type="password" autocomplete="new-password"
           minlength="10" required>
    <label for="setup-password2">Repite la contraseña</label>
    <input id="setup-password2" type="password" autocomplete="new-password"
           minlength="10" required>
    <button type="submit">Guardar contraseña y entrar</button>
  </form>
</section>`
    : `
<h1>Enlace no válido</h1>
<section>
  <p>Este enlace de activación no es válido o ha caducado. Pide a un
     superadministrador que te genere uno nuevo.</p>
  <p><a href="/admin">Ir al acceso de administradores</a></p>
</section>`;

  const script = valid
    ? `
var divMensaje = document.getElementById("mensaje");
document.getElementById("form-setup").addEventListener("submit", async function (ev) {
  ev.preventDefault();
  try {
    await api("/auth/setup", {
      method: "POST",
      body: JSON.stringify({
        token: new URLSearchParams(window.location.search).get("token") || "",
        password: document.getElementById("setup-password").value,
        password_confirm: document.getElementById("setup-password2").value
      })
    });
    window.location.href = "/admin";
  } catch (err) {
    mostrarErrores(divMensaje, err.errores || ["No se ha podido guardar la contraseña."]);
  }
});
`
    : "";

  return layout(`Crear tu contraseña - ${appName}`, body, script);
}
