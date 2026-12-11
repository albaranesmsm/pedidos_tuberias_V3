// Páginas HTML con CSS y JS inline: sin CDNs ni fuentes externas,
// para que la app funcione entera en el plan gratuito de Cloudflare.
// Diseño corporativo Mahou San Miguel: cabecera blanca con el logo
// oficial embebido (src/logo.js, data URI), rojo Mahou #ED1C24 como
// acento, texto negro/gris y tarjetas claras con sombra suave.
// Todo dato que viene de la API se escapa antes de interpolarlo en HTML.

import { LOGO_MAHOU_DATA_URI } from "./logo.js";

export function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const CSS = `
  :root {
    --mahou-rojo: #ED1C24;
    --mahou-rojo-oscuro: #c8102e;
    --tinta: #191919;
    --gris: #5a5a5a;
    --borde: #e3e3e3;
    --fondo: #f7f5f2;
  }
  * { box-sizing: border-box; }
  body { font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
         margin: 0; padding: 0 16px 32px; background: var(--fondo);
         color: var(--tinta); }
  main { max-width: 960px; margin: 0 auto; }
  .marca { background: #fff; margin: 0 -16px 20px; padding: 14px 16px;
           border-bottom: 3px solid var(--mahou-rojo);
           box-shadow: 0 2px 10px rgba(25, 25, 25, .06); }
  .marca-interior { max-width: 960px; margin: 0 auto; display: flex;
                    flex-wrap: wrap; align-items: center; gap: 8px 18px; }
  .marca img { height: 40px; width: auto; display: block; }
  .marca .marca-titulo { font-weight: 700; letter-spacing: .04em;
                         text-transform: uppercase; font-size: .95rem; }
  .marca .marca-subtitulo { color: var(--gris); font-size: .9rem; }
  h1 { font-size: 1.5rem; margin: 8px 0 16px; letter-spacing: .01em; }
  h2 { font-size: 1.15rem; margin: 0 0 12px; }
  section { background: #fff; border: 1px solid var(--borde);
            border-radius: 14px; padding: 18px; margin-bottom: 16px;
            box-shadow: 0 2px 12px rgba(25, 25, 25, .05); }
  label { display: block; font-weight: 600; margin: 12px 0 4px; }
  input, select, textarea { width: 100%; padding: 10px; font-size: 1rem;
    border: 1px solid #c9c9c9; border-radius: 10px; background: #fff;
    color: var(--tinta); }
  input:focus, select:focus, textarea:focus {
    outline: 2px solid rgba(237, 28, 36, .35); border-color: var(--mahou-rojo); }
  textarea { min-height: 90px; }
  button, .boton { display: inline-block; padding: 10px 18px; font-size: 1rem;
    font-weight: 600; border: 0; border-radius: 10px;
    background: var(--mahou-rojo); color: #fff;
    cursor: pointer; text-decoration: none; margin-top: 14px; }
  button:hover, .boton:hover { background: var(--mahou-rojo-oscuro); }
  button.secundario, .boton.secundario { background: #f0ece8; color: var(--tinta); }
  button.secundario:hover, .boton.secundario:hover { background: #e4ddd4; }
  button.peligro { background: #8f1d1d; }
  button.pequeno { padding: 6px 12px; font-size: .9rem; margin-top: 0; }
  button:disabled { opacity: .5; cursor: default; }
  a { color: var(--mahou-rojo-oscuro); }
  .info { background: #fdf3f3; border: 1px solid #f3c2c4; border-radius: 10px;
          padding: 12px; margin-top: 12px; }
  .disclaimer { background: #fff8e1; border: 1px solid #e6cf7a;
                border-radius: 10px; padding: 12px; margin-top: 16px;
                white-space: pre-wrap; }
  .errores { background: #fdecea; border: 1px solid #e5a09c;
             border-radius: 10px; padding: 12px 12px 12px 32px; margin-top: 14px; }
  .exito { background: #e6f4ea; border: 1px solid #8fce9f;
           border-radius: 10px; padding: 12px; margin-top: 14px; }
  .oculto { display: none !important; }
  .tabla { overflow-x: auto; margin-top: 12px; }
  table { border-collapse: collapse; width: 100%; font-size: .95rem; }
  th, td { border-bottom: 1px solid var(--borde); padding: 8px;
           text-align: left; vertical-align: top; }
  th { text-transform: uppercase; font-size: .78rem; letter-spacing: .05em;
       color: var(--gris); }
  .checks label { display: inline-flex; align-items: center; gap: 6px;
                  font-weight: 400; margin: 6px 14px 6px 0; }
  .checks input { width: auto; }
  .almacenes-tools { display: flex; flex-wrap: wrap; align-items: center;
                     gap: 8px; margin: 8px 0; }
  .almacenes-tools input[type="search"] { flex: 1 1 220px; width: auto; }
  .almacenes-tools button { margin-top: 0; }
  .almacenes-contador { font-weight: 600; }
  .almacenes-ayuda { color: var(--gris); font-size: .9rem; margin: 0 0 8px; }
  .almacenes-lista { display: grid;
                     grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
                     gap: 2px 14px; max-height: 260px; overflow-y: auto;
                     border: 1px solid var(--borde); border-radius: 10px;
                     padding: 8px 12px; }
  .almacenes-lista label { display: flex; align-items: flex-start; gap: 6px;
                           font-weight: 400; margin: 4px 0; }
  .almacenes-lista input { margin-top: 3px; flex: none; }
  .almacenes-lista .sin-resultados { color: var(--gris); margin: 4px 0; }
  .etiqueta-restringido { display: inline-block; background: #fff3cd;
                          border: 1px solid #e6cf7a; border-radius: 999px;
                          padding: 2px 10px; font-size: .88rem;
                          white-space: nowrap; }
  .estado { display: inline-block; border-radius: 999px; padding: 2px 10px;
            font-size: .88rem; font-weight: 600; white-space: nowrap;
            border: 1px solid transparent; }
  .estado-gris { background: #eeeeee; border-color: #cfcfcf; color: #444; }
  .estado-azul { background: #e3eefc; border-color: #a9c6f2; color: #17457e; }
  .estado-verde { background: #e0f2e4; border-color: #93cf9f; color: #14532d; }
  .estado-rojo { background: #fde3e4; border-color: #f0a3a8; color: #8f1d1d; }
  .codigo-pedido { font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
                   font-weight: 700; white-space: nowrap; }
  .codigo-pedido-grande { font-size: 1.35rem; color: var(--mahou-rojo-oscuro); }
  .fila { display: flex; flex-wrap: wrap; gap: 12px; }
  .fila > div { flex: 1 1 180px; }
  .acciones { white-space: nowrap; }
  .acciones .boton, .acciones button { margin: 2px 4px 2px 0; }
  .cabecera { display: flex; flex-wrap: wrap; align-items: center;
              justify-content: space-between; gap: 8px; }
  .login { max-width: 420px; margin: 24px auto; }
  .login button { width: 100%; }
  .pestanas { display: flex; gap: 8px; margin: 16px 0 4px; flex-wrap: wrap; }
  .pestanas button { margin-top: 0; background: #f0ece8; color: var(--tinta);
                     border-radius: 999px; }
  .pestanas button.activa { background: var(--mahou-rojo); color: #fff; }
  .articulo { display: flex; flex-wrap: wrap; align-items: center;
              justify-content: space-between; gap: 8px 16px;
              border-bottom: 1px solid var(--borde); padding: 12px 0; }
  .articulo .datos { flex: 1 1 240px; min-width: 0; }
  .articulo .descripcion { font-weight: 600; }
  .articulo .detalle { color: var(--gris); font-size: .92rem; margin-top: 2px; }
  .articulo.seleccionado { background: #fdf3f3; border-radius: 10px;
                           padding-left: 8px; padding-right: 8px; }
  .cantidad-control { display: flex; align-items: center; gap: 6px; flex: none; }
  .cantidad-control button { margin-top: 0; padding: 8px 14px; }
  .cantidad-control input { width: 96px; text-align: center; }
  .resumen-bar { position: sticky; bottom: 0; display: flex; flex-wrap: wrap;
                 align-items: center; justify-content: space-between; gap: 8px;
                 background: #fff; border: 1px solid var(--borde);
                 border-top: 3px solid var(--mahou-rojo); border-radius: 14px;
                 padding: 12px 16px; margin-bottom: 16px;
                 box-shadow: 0 -2px 12px rgba(25, 25, 25, .08); }
  .resumen-bar button { margin-top: 0; }
  .resumen-texto { font-weight: 600; }
  .pedido-card { border: 1px solid var(--borde); border-radius: 12px;
                 padding: 14px; margin-top: 12px; background: #fff; }
  .pedido-card .cabecera { align-items: flex-start; }
  .pedido-meta { color: var(--gris); font-size: .92rem; margin-top: 4px; }
  .pedido-estado-desc { color: var(--gris); font-size: .92rem; margin-top: 6px; }
  .leyenda-estados { color: var(--gris); font-size: .92rem; }
  .leyenda-estados li { margin: 4px 0; }
  .salud-grid { display: grid; gap: 12px;
                grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
                margin-top: 12px; }
  .salud-card { border: 1px solid var(--borde); border-radius: 12px;
                padding: 14px; background: #fff; }
  .salud-card .salud-numero { font-size: 1.8rem; font-weight: 800;
                              line-height: 1; }
  .salud-card .salud-etiqueta { color: var(--gris); font-size: .9rem;
                                margin-top: 6px; }
  .salud-card.con-incidencias { border-color: #f0a3a8; background: #fdf3f3; }
  .salud-card.con-incidencias .salud-numero { color: var(--mahou-rojo-oscuro); }
  .salud-ok { color: #14532d; font-weight: 600; }
  .modal-fondo { position: fixed; inset: 0; z-index: 50;
                 background: rgba(25, 25, 25, .55); display: flex;
                 align-items: flex-end; justify-content: center;
                 padding: 12px; }
  .modal { background: #fff; border-radius: 16px; width: 100%;
           max-width: 640px; max-height: calc(100vh - 24px);
           max-height: calc(100dvh - 24px); overflow-y: auto;
           padding: 20px; box-shadow: 0 12px 40px rgba(25, 25, 25, .3);
           border-top: 4px solid var(--mahou-rojo); }
  @media (min-width: 640px) { .modal-fondo { align-items: center; } }
  .modal h2 { margin-bottom: 4px; }
  .modal .modal-subtitulo { color: var(--gris); margin: 0 0 8px; }
  .modal-acciones { display: flex; flex-wrap: wrap; gap: 10px;
                    justify-content: space-between; margin-top: 16px; }
  .modal-acciones button { margin-top: 0; flex: 1 1 200px; }
  .carrito-linea { display: flex; flex-wrap: wrap; align-items: center;
                   justify-content: space-between; gap: 8px 12px;
                   border-bottom: 1px solid var(--borde); padding: 10px 0; }
  .carrito-referencia { font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
                        font-weight: 700; flex: 1 1 140px; min-width: 0;
                        overflow-wrap: anywhere; }
  .carrito-controles { display: flex; align-items: center; gap: 6px; flex: none; }
  .carrito-controles button { margin-top: 0; padding: 8px 14px; }
  .carrito-controles input { width: 88px; text-align: center; }
  .carrito-eliminar { color: var(--mahou-rojo-oscuro); }
  .carrito-total { display: flex; justify-content: space-between; gap: 12px;
                   font-weight: 700; padding: 12px 0 2px; }
  .carrito-vacio { color: var(--gris); padding: 12px 0; }
  .opciones-incidencia label { display: flex; align-items: center; gap: 10px;
                               font-weight: 500; border: 1px solid var(--borde);
                               border-radius: 10px; padding: 12px; margin: 8px 0;
                               cursor: pointer; }
  .opciones-incidencia input { width: auto; flex: none; }
  .contador-texto { color: var(--gris); font-size: .9rem; text-align: right;
                    margin-top: 4px; }
  .etiqueta-incidencia { display: inline-block; background: #fde3e4;
                         border: 1px solid #f0a3a8; border-radius: 999px;
                         padding: 2px 10px; font-size: .88rem; font-weight: 600;
                         color: #8f1d1d; white-space: nowrap; }
`;

function layout(title, bodyHtml, script, subtitulo = "") {
  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>${CSS}</style>
</head>
<body>
<header class="marca">
  <div class="marca-interior">
    <img src="${LOGO_MAHOU_DATA_URI}" alt="Mahou San Miguel">
    <div>
      <div class="marca-titulo">Petición de materiales</div>
      ${subtitulo ? `<div class="marca-subtitulo">${escapeHtml(subtitulo)}</div>` : ""}
    </div>
  </div>
</header>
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
var ESTADOS_ETIQUETAS = {
  pendiente: ["Pendiente de envío", "gris"],
  enviado: ["Enviado", "azul"],
  entregado: ["Entregado", "verde"],
  incidencia_correo: ["Incidencia de correo", "rojo"],
  confirmado_rpa: ["Confirmado", "verde"],
  incidencia_rpa: ["Incidencia", "rojo"]
};
function etiquetaEstado(pedido) {
  var clave = pedido.estado_visible || pedido.estado || "pendiente";
  var datos = ESTADOS_ETIQUETAS[clave] || ESTADOS_ETIQUETAS.pendiente;
  var etiqueta = pedido.estado_etiqueta || datos[0];
  var color = pedido.estado_color || datos[1];
  var titulo = pedido.estado_descripcion
    ? ' title="' + esc(pedido.estado_descripcion) + '"' : "";
  return '<span class="estado estado-' + esc(color) + '"' + titulo + ">" +
    esc(etiqueta) + "</span>";
}
function fechaBonita(fecha) {
  if (!fecha) return "";
  return String(fecha).replace("T", " ").replace(/\\+00:00$/, "").slice(0, 16);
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
//
// Flujo: primero se entra con nº de almacén y la contraseña común; después
// se eligen varios artículos con sus cantidades y se confirma el pedido
// entero de una vez. El almacén nunca se manda en el pedido: sale de la
// sesión (cookie) en el servidor.

export function publicPage(appName) {
  const body = `
<h1>${escapeHtml(appName)}</h1>

<section id="entrar" class="login oculto">
  <div id="mensaje-login"></div>
  <form id="form-login-almacen">
    <label for="login-almacen">Nº de almacén</label>
    <input id="login-almacen" inputmode="numeric" autocomplete="username"
           maxlength="4" pattern="[0-9]{4}" placeholder="4 cifras" required>
    <label for="login-password">Contraseña</label>
    <input id="login-password" type="password" autocomplete="current-password" required>
    <button type="submit">Entrar</button>
  </form>
</section>

<div id="pedido" class="oculto">
  <section>
    <div class="cabecera">
      <h2 id="almacen-actual"></h2>
      <button id="salir-almacen" type="button" class="secundario pequeno">
        Salir / cambiar almacén</button>
    </div>
    <div class="pestanas" role="tablist">
      <button id="tab-nuevo" type="button" class="activa">Nuevo pedido</button>
      <button id="tab-mis-pedidos" type="button">Mis pedidos</button>
    </div>
    <div id="mensaje"></div>
    <div id="vista-nuevo">
      <div id="disclaimer" class="disclaimer oculto"></div>
      <label for="buscar-articulo">Buscar artículo</label>
      <input id="buscar-articulo" type="search"
             placeholder="Por descripción o referencia">
      <div id="lista-articulos"></div>
    </div>
    <div id="vista-mis-pedidos" class="oculto">
      <p>Estos son los pedidos de tu almacén y en qué punto está cada uno.
         Guarda el <strong>código de pedido</strong>: es la referencia
         para cualquier consulta.</p>
      <ul class="leyenda-estados">
        <li><span class="estado estado-gris">Pendiente de envío</span>
            registrado, el correo aún no ha salido.</li>
        <li><span class="estado estado-azul">Enviado</span>
            correo enviado con el Excel, esperando confirmación.</li>
        <li><span class="estado estado-verde">Entregado</span>
            el correo llegó a destino, esperando confirmación del RPA.</li>
        <li><span class="estado estado-verde">Confirmado</span>
            el RPA ejecutó la orden correctamente.</li>
        <li><span class="estado estado-rojo">Incidencia</span>
            algo falló en el correo o en la ejecución; mira el detalle.</li>
      </ul>
      <div id="lista-mis-pedidos"></div>
    </div>
  </section>
  <div id="barra-resumen" class="resumen-bar">
    <span id="resumen" class="resumen-texto">Sin artículos seleccionados</span>
    <button id="confirmar" type="button" disabled>Confirmar pedido</button>
  </div>
</div>

<div id="modal-revision" class="modal-fondo oculto">
  <div class="modal" role="dialog" aria-modal="true"
       aria-labelledby="revision-titulo">
    <h2 id="revision-titulo" tabindex="-1">Comprueba tu pedido</h2>
    <p class="modal-subtitulo">Tu carrito para el
      <strong id="revision-almacen"></strong>. Revisa las referencias y
      cantidades antes de confirmar: puedes cambiarlas o eliminar
      líneas aquí mismo.</p>
    <div id="mensaje-revision"></div>
    <div id="revision-lineas"></div>
    <div id="revision-total" class="carrito-total"></div>
    <div class="modal-acciones">
      <button id="revision-volver" type="button" class="secundario">
        Volver y modificar</button>
      <button id="revision-confirmar" type="button">
        Confirmar y enviar pedido</button>
    </div>
  </div>
</div>

<div id="modal-incidencia" class="modal-fondo oculto">
  <div class="modal" role="dialog" aria-modal="true"
       aria-labelledby="incidencia-titulo">
    <h2 id="incidencia-titulo" tabindex="-1">Abrir incidencia</h2>
    <p class="modal-subtitulo">Pedido
      <strong id="incidencia-pedido" class="codigo-pedido"></strong>.
      Elige el motivo y envía la incidencia.</p>
    <div id="mensaje-incidencia"></div>
    <form id="form-incidencia">
      <div class="opciones-incidencia" role="radiogroup"
           aria-label="Tipo de incidencia">
        <label><input type="radio" name="tipo-incidencia" value="retraso">
          Retraso en el pedido</label>
        <label><input type="radio" name="tipo-incidencia" value="sistema">
          Incidencia con el sistema</label>
        <label><input type="radio" name="tipo-incidencia" value="cancelar">
          Cancelar pedido</label>
        <label><input type="radio" name="tipo-incidencia" value="otras">
          Otras consultas</label>
      </div>
      <div id="incidencia-texto-bloque" class="oculto">
        <label for="incidencia-texto">Tu consulta</label>
        <textarea id="incidencia-texto" maxlength="50" rows="2"
          placeholder="Máximo 50 caracteres"></textarea>
        <div id="incidencia-contador" class="contador-texto">0 / 50</div>
      </div>
      <label for="incidencia-email">Correo de contacto</label>
      <input id="incidencia-email" type="email" autocomplete="email"
             placeholder="tu.correo@ejemplo.es" required>
      <label for="incidencia-telefono">Teléfono de contacto</label>
      <input id="incidencia-telefono" type="tel" autocomplete="tel"
             inputmode="tel" placeholder="612 345 678" required>
      <div class="modal-acciones">
        <button id="incidencia-cancelar" type="button" class="secundario">
          Cancelar</button>
        <button id="incidencia-enviar" type="submit">Enviar incidencia</button>
      </div>
    </form>
  </div>
</div>

<section id="exito" class="oculto">
  <div class="exito"><strong>Pedido registrado.</strong>
    <span id="exito-almacen"></span><br>
    Código de pedido:
    <span id="exito-codigo" class="codigo-pedido codigo-pedido-grande"></span>
    <span id="exito-estado"></span><br>
    <span id="exito-correo"></span><br>
    Guarda el código: con él puedes seguir el estado en «Mis pedidos»
    y es la referencia para cualquier consulta.</div>
  <div class="tabla"><table id="tabla-exito"></table></div>
  <button id="otro-pedido" type="button">Hacer otro pedido</button>
  <button id="ver-mis-pedidos" type="button" class="secundario">Ver mis pedidos</button>
</section>

<p><a href="/admin">Acceso administradores</a></p>`;

  const script = `
var catalogo = { almacen: null, materiales: [], disclaimer: "" };
var cantidades = {}; // codigo -> cantidad elegida (>0 solo si cuenta)
var divMensaje = document.getElementById("mensaje");
var divMensajeLogin = document.getElementById("mensaje-login");

function normalizarTexto(texto) {
  return String(texto || "").toLowerCase()
    .normalize("NFD").replace(/[\\u0300-\\u036f]/g, "");
}

function mostrar(id) {
  ["entrar", "pedido", "exito"].forEach(function (seccion) {
    document.getElementById(seccion).className =
      seccion === id ? (seccion === "entrar" ? "login" : "") : "oculto";
  });
}

function mostrarVista(vista) {
  var esNuevo = vista === "nuevo";
  document.getElementById("vista-nuevo").className = esNuevo ? "" : "oculto";
  document.getElementById("vista-mis-pedidos").className = esNuevo ? "oculto" : "";
  document.getElementById("barra-resumen").className =
    esNuevo ? "resumen-bar" : "resumen-bar oculto";
  document.getElementById("tab-nuevo").className = esNuevo ? "activa" : "";
  document.getElementById("tab-mis-pedidos").className = esNuevo ? "" : "activa";
}

function pintarMisPedidos(pedidos) {
  var lista = document.getElementById("lista-mis-pedidos");
  if (!pedidos.length) {
    lista.innerHTML = "<p>Tu almacén todavía no ha hecho ningún pedido.</p>";
    return;
  }
  lista.innerHTML = pedidos.map(function (p) {
    var detalleRpa = p.rpa_detalle
      ? '<div class="pedido-estado-desc">Detalle RPA: ' + esc(p.rpa_detalle) + "</div>"
      : "";
    var oas = (p.oas && p.oas.length)
      ? '<div class="pedido-estado-desc"><strong>OA: ' +
        esc(p.oas.join(", ")) + "</strong></div>"
      : "";
    var errorCorreo = p.estado_visible === "incidencia_correo" && p.email_error
      ? '<div class="pedido-estado-desc">' + esc(p.email_error) + "</div>"
      : "";
    var etiquetaIncidencia = p.incidencia_abierta
      ? ' <span class="etiqueta-incidencia">Incidencia abierta' +
        (p.incidencias_abiertas > 1 ? " (" + esc(p.incidencias_abiertas) + ")" : "") +
        "</span>"
      : "";
    var boton = p.codigo_pedido
      ? '<div class="acciones">' +
        '<button type="button" class="secundario pequeno" data-detalle-pedido="' +
        esc(p.codigo_pedido) + '">Ver detalle</button> ' +
        '<button type="button" class="secundario pequeno" data-abrir-incidencia="' +
        esc(p.codigo_pedido) + '">Abrir incidencia</button></div>'
      : "";
    return '<article class="pedido-card"><div class="cabecera"><div>' +
      '<span class="codigo-pedido">' + esc(p.referencia) + "</span> " +
      etiquetaEstado(p) + etiquetaIncidencia +
      '<div class="pedido-meta">' + esc(fechaBonita(p.fecha)) + " · " +
      esc(p.total_lineas) + (p.total_lineas === 1 ? " artículo" : " artículos") +
      " · " + esc(p.total_unidades) + " unidades</div></div>" +
      boton + "</div>" +
      '<div class="pedido-estado-desc">' + esc(p.estado_descripcion || "") + "</div>" +
      oas + detalleRpa + errorCorreo +
      '<div id="detalle-' + esc(p.referencia) + '"></div></article>';
  }).join("");
}

async function cargarMisPedidos() {
  var datos = await api("/api/almacen/pedidos");
  pintarMisPedidos(datos.pedidos);
}

document.getElementById("tab-nuevo").addEventListener("click", function () {
  mostrarVista("nuevo");
});
document.getElementById("tab-mis-pedidos").addEventListener("click", async function () {
  mostrarVista("mis");
  divMensaje.className = ""; divMensaje.innerHTML = "";
  try {
    await cargarMisPedidos();
  } catch (err) {
    if (err.status === 401) volverAlLogin("Tu sesión ha caducado. Vuelve a entrar.");
    else mostrarErrores(divMensaje, err.errores || ["No se han podido cargar tus pedidos."]);
  }
});
document.getElementById("lista-mis-pedidos").addEventListener("click", async function (ev) {
  if (ev.target.dataset.abrirIncidencia) {
    abrirModalIncidencia(ev.target.dataset.abrirIncidencia, ev.target);
    return;
  }
  var codigo = ev.target.dataset.detallePedido;
  if (!codigo) return;
  var destino = document.getElementById("detalle-" + codigo);
  if (!destino) return;
  if (destino.innerHTML) { destino.innerHTML = ""; return; }
  try {
    var datos = await api("/api/almacen/pedidos/" + encodeURIComponent(codigo));
    destino.innerHTML = '<div class="tabla"><table>' +
      "<tr><th>Artículo</th><th>Descripción</th><th>Proveedor</th><th>OB</th>" +
      "<th>Cantidad</th><th>OA</th><th>Resultado</th></tr>" +
      datos.pedido.lineas.map(function (l) {
        return "<tr><td>" + esc(l.codigo) + "</td><td>" + esc(l.descripcion) +
          "</td><td>" + esc(l.proveedor) + "</td><td>" + esc(l.ob) +
          "</td><td>" + esc(l.cantidad) + "</td><td>" +
          esc(l.oa || "—") + "</td><td>" + esc(l.resultado_rpa || "—") +
          "</td></tr>";
      }).join("") + "</table></div>";
  } catch (err) {
    mostrarErrores(divMensaje, err.errores || ["No se ha podido cargar el detalle."]);
  }
});

function seleccionadas() {
  return catalogo.materiales.filter(function (m) {
    return Number(cantidades[m.codigo]) > 0;
  });
}

function actualizarResumen() {
  var elegidos = seleccionadas();
  var unidades = elegidos.reduce(function (total, m) {
    return total + Number(cantidades[m.codigo]);
  }, 0);
  document.getElementById("resumen").textContent = elegidos.length
    ? elegidos.length + (elegidos.length === 1 ? " artículo" : " artículos") +
      " · " + unidades + (unidades === 1 ? " unidad" : " unidades")
    : "Sin artículos seleccionados";
  document.getElementById("confirmar").disabled = elegidos.length === 0;
}

function pintarArticulos() {
  var busqueda = normalizarTexto(
    document.getElementById("buscar-articulo").value
  ).trim();
  var visibles = catalogo.materiales.filter(function (m) {
    return !busqueda ||
      normalizarTexto(m.codigo + " " + m.descripcion).indexOf(busqueda) !== -1;
  });
  var lista = document.getElementById("lista-articulos");
  if (!catalogo.materiales.length) {
    lista.innerHTML = "<p>Este almacén no tiene artículos disponibles.</p>";
    return;
  }
  if (!visibles.length) {
    lista.innerHTML = "<p>Ningún artículo coincide con la búsqueda.</p>";
    return;
  }
  lista.innerHTML = visibles.map(function (m) {
    var cantidad = Number(cantidades[m.codigo]) || 0;
    return '<div class="articulo' + (cantidad > 0 ? " seleccionado" : "") +
      '" data-articulo="' + esc(m.codigo) + '">' +
      '<div class="datos"><div class="descripcion">' + esc(m.descripcion) + "</div>" +
      '<div class="detalle">Ref: ' + esc(m.codigo) +
      " · Proveedor: " + esc(m.proveedor) +
      (m.ob ? " · OB: " + esc(m.ob) : "") + "<br>" +
      "En múltiplos de " + esc(m.multiplo) + ", máximo " + esc(m.maximo) +
      "</div></div>" +
      '<div class="cantidad-control">' +
      '<button type="button" class="secundario" data-restar="' + esc(m.codigo) +
      '" aria-label="Quitar ' + esc(m.multiplo) + ' de ' + esc(m.descripcion) + '">−</button>' +
      '<input type="number" inputmode="numeric" min="0" max="' + esc(m.maximo) +
      '" step="' + esc(m.multiplo) + '" value="' + cantidad +
      '" data-cantidad="' + esc(m.codigo) +
      '" aria-label="Cantidad de ' + esc(m.descripcion) + '">' +
      '<button type="button" class="secundario" data-sumar="' + esc(m.codigo) +
      '" aria-label="Añadir ' + esc(m.multiplo) + ' de ' + esc(m.descripcion) + '">+</button>' +
      "</div></div>";
  }).join("");
}

function materialPorCodigo(codigo) {
  return catalogo.materiales.find(function (m) { return m.codigo === codigo; });
}

function fijarCantidad(codigo, valor) {
  var m = materialPorCodigo(codigo);
  if (!m) return;
  var cantidad = Math.round(Number(valor) || 0);
  if (cantidad < 0) cantidad = 0;
  if (cantidad > m.maximo) cantidad = m.maximo;
  cantidades[codigo] = cantidad;
  var input = document.querySelector('[data-cantidad="' + codigo + '"]');
  if (input && Number(input.value) !== cantidad) input.value = cantidad;
  var fila = document.querySelector('[data-articulo="' + codigo + '"]');
  if (fila) fila.className = "articulo" + (cantidad > 0 ? " seleccionado" : "");
  actualizarResumen();
}

document.getElementById("lista-articulos").addEventListener("click", function (ev) {
  var sumar = ev.target.dataset.sumar;
  var restar = ev.target.dataset.restar;
  if (sumar) {
    var m1 = materialPorCodigo(sumar);
    fijarCantidad(sumar, (Number(cantidades[sumar]) || 0) + m1.multiplo);
  } else if (restar) {
    var m2 = materialPorCodigo(restar);
    fijarCantidad(restar, (Number(cantidades[restar]) || 0) - m2.multiplo);
  }
});

document.getElementById("lista-articulos").addEventListener("input", function (ev) {
  var codigo = ev.target.dataset.cantidad;
  if (!codigo) return;
  // Mientras teclea no se corrige el valor; se valida al confirmar.
  cantidades[codigo] = Number(ev.target.value) || 0;
  var fila = document.querySelector('[data-articulo="' + codigo + '"]');
  if (fila) {
    fila.className = "articulo" + (cantidades[codigo] > 0 ? " seleccionado" : "");
  }
  actualizarResumen();
});

document.getElementById("buscar-articulo").addEventListener("input", pintarArticulos);

function validarSeleccion() {
  var errores = [];
  seleccionadas().forEach(function (m) {
    var cantidad = Number(cantidades[m.codigo]);
    if (!Number.isInteger(cantidad)) {
      errores.push(m.descripcion + " (" + m.codigo + "): la cantidad debe ser un número entero.");
    } else if (cantidad > m.maximo) {
      errores.push(m.descripcion + " (" + m.codigo + "): la cantidad máxima permitida es " + m.maximo + ".");
    } else if (cantidad % m.multiplo !== 0) {
      errores.push(m.descripcion + " (" + m.codigo + "): la cantidad debe ser múltiplo de " + m.multiplo + ".");
    }
  });
  return errores;
}

async function cargarCatalogo() {
  catalogo = await api("/api/catalog");
  cantidades = {};
  document.getElementById("almacen-actual").textContent =
    "Almacén " + catalogo.almacen.codigo + " - " + catalogo.almacen.descripcion;
  var d = document.getElementById("disclaimer");
  if (catalogo.disclaimer) {
    d.className = "disclaimer";
    d.textContent = catalogo.disclaimer;
  } else {
    d.className = "disclaimer oculto";
    d.textContent = "";
  }
  document.getElementById("buscar-articulo").value = "";
  divMensaje.className = ""; divMensaje.innerHTML = "";
  pintarArticulos();
  actualizarResumen();
  mostrarVista("nuevo");
  mostrar("pedido");
}

function volverAlLogin(mensaje) {
  catalogo = { almacen: null, materiales: [], disclaimer: "" };
  cantidades = {};
  document.getElementById("login-password").value = "";
  if (mensaje) mostrarErrores(divMensajeLogin, [mensaje]);
  else { divMensajeLogin.className = ""; divMensajeLogin.innerHTML = ""; }
  mostrar("entrar");
}

document.getElementById("form-login-almacen").addEventListener("submit", async function (ev) {
  ev.preventDefault();
  divMensajeLogin.className = ""; divMensajeLogin.innerHTML = "";
  try {
    await api("/api/almacen/login", {
      method: "POST",
      body: JSON.stringify({
        almacen: document.getElementById("login-almacen").value.trim(),
        password: document.getElementById("login-password").value
      })
    });
    await cargarCatalogo();
  } catch (err) {
    mostrarErrores(divMensajeLogin, err.errores || ["No se ha podido entrar."]);
  }
});

document.getElementById("salir-almacen").addEventListener("click", async function () {
  try { await api("/api/almacen/logout", { method: "POST", body: "{}" }); } catch (e) {}
  volverAlLogin("");
});

// ----- Revisión tipo carrito antes de confirmar -----
// Al pulsar «Confirmar pedido» no se envía nada: se abre el carrito
// con solo referencia y cantidad por línea, editable (-/+ o input,
// respetando múltiplo y máximo al enviar) y con botón eliminar.
// «Volver y modificar» regresa conservando las cantidades; solo
// «Confirmar y enviar pedido» manda el pedido de verdad.
var ultimoFoco = null;

function abrirModal(id, foco) {
  ultimoFoco = foco || document.activeElement;
  document.getElementById(id).className = "modal-fondo";
  var titulo = document.querySelector("#" + id + " h2");
  if (titulo) titulo.focus();
}
function cerrarModal(id) {
  document.getElementById(id).className = "modal-fondo oculto";
  if (ultimoFoco && ultimoFoco.focus) ultimoFoco.focus();
}

function pintarRevision() {
  if (!catalogo.almacen) return;
  var elegidos = seleccionadas();
  document.getElementById("revision-almacen").textContent =
    "almacén " + catalogo.almacen.codigo + " - " + catalogo.almacen.descripcion;
  var contenedor = document.getElementById("revision-lineas");
  if (!elegidos.length) {
    contenedor.innerHTML =
      '<p class="carrito-vacio">Tu carrito está vacío. ' +
      "Vuelve atrás y elige al menos un artículo.</p>";
  } else {
    contenedor.innerHTML = elegidos.map(function (m) {
      var cantidad = Number(cantidades[m.codigo]) || 0;
      return '<div class="carrito-linea" data-linea-revision="' + esc(m.codigo) + '">' +
        '<span class="carrito-referencia">' + esc(m.codigo) + "</span>" +
        '<span class="carrito-controles">' +
        '<button type="button" class="secundario" data-revision-restar="' + esc(m.codigo) +
        '" aria-label="Quitar ' + esc(m.multiplo) + ' de ' + esc(m.codigo) + '">−</button>' +
        '<input type="number" inputmode="numeric" min="0" max="' + esc(m.maximo) +
        '" step="' + esc(m.multiplo) + '" value="' + cantidad +
        '" data-revision-cantidad="' + esc(m.codigo) +
        '" aria-label="Cantidad de ' + esc(m.codigo) + '">' +
        '<button type="button" class="secundario" data-revision-sumar="' + esc(m.codigo) +
        '" aria-label="Añadir ' + esc(m.multiplo) + ' de ' + esc(m.codigo) + '">+</button>' +
        '<button type="button" class="secundario carrito-eliminar" data-revision-eliminar="' +
        esc(m.codigo) + '" aria-label="Eliminar ' + esc(m.codigo) +
        ' del pedido">Eliminar</button>' +
        "</span></div>";
    }).join("");
  }
  var unidades = elegidos.reduce(function (total, m) {
    return total + (Number(cantidades[m.codigo]) || 0);
  }, 0);
  document.getElementById("revision-total").innerHTML =
    "<span>Total</span><span>" + elegidos.length +
    (elegidos.length === 1 ? " artículo" : " artículos") + " · " +
    unidades + (unidades === 1 ? " unidad" : " unidades") + "</span>";
  document.getElementById("revision-confirmar").disabled = elegidos.length === 0;
}

function mostrarRevision() {
  var divRevision = document.getElementById("mensaje-revision");
  divRevision.className = ""; divRevision.innerHTML = "";
  pintarRevision();
  abrirModal("modal-revision", document.getElementById("confirmar"));
}

document.getElementById("confirmar").addEventListener("click", function () {
  divMensaje.className = ""; divMensaje.innerHTML = "";
  var errores = validarSeleccion();
  if (errores.length) { mostrarErrores(divMensaje, errores); return; }
  mostrarRevision();
});

document.getElementById("revision-volver").addEventListener("click", function () {
  // Las cantidades quedan como están en el carrito y en la lista.
  pintarArticulos();
  actualizarResumen();
  cerrarModal("modal-revision");
});

document.getElementById("revision-lineas").addEventListener("click", function (ev) {
  var sumar = ev.target.dataset.revisionSumar;
  var restar = ev.target.dataset.revisionRestar;
  var eliminar = ev.target.dataset.revisionEliminar;
  if (sumar) {
    var m1 = materialPorCodigo(sumar);
    fijarCantidad(sumar, (Number(cantidades[sumar]) || 0) + m1.multiplo);
    pintarRevision();
  } else if (restar) {
    var m2 = materialPorCodigo(restar);
    fijarCantidad(restar, (Number(cantidades[restar]) || 0) - m2.multiplo);
    pintarRevision();
  } else if (eliminar) {
    fijarCantidad(eliminar, 0);
    pintarRevision();
  }
});

document.getElementById("revision-lineas").addEventListener("input", function (ev) {
  var codigo = ev.target.dataset.revisionCantidad;
  if (!codigo) return;
  // Mientras teclea no se corrige; se valida al confirmar y enviar.
  cantidades[codigo] = Number(ev.target.value) || 0;
  actualizarResumen();
  var elegidos = seleccionadas();
  var unidades = elegidos.reduce(function (total, m) {
    return total + (Number(cantidades[m.codigo]) || 0);
  }, 0);
  document.getElementById("revision-total").innerHTML =
    "<span>Total</span><span>" + elegidos.length +
    (elegidos.length === 1 ? " artículo" : " artículos") + " · " +
    unidades + (unidades === 1 ? " unidad" : " unidades") + "</span>";
  document.getElementById("revision-confirmar").disabled = elegidos.length === 0;
});

document.getElementById("revision-confirmar").addEventListener("click", async function () {
  var divRevision = document.getElementById("mensaje-revision");
  divRevision.className = ""; divRevision.innerHTML = "";
  if (!seleccionadas().length) {
    mostrarErrores(divRevision, ["Tu carrito está vacío: elige al menos un artículo."]);
    return;
  }
  var errores = validarSeleccion();
  if (errores.length) { mostrarErrores(divRevision, errores); return; }
  var botonEnviar = document.getElementById("revision-confirmar");
  var botonVolver = document.getElementById("revision-volver");
  botonEnviar.disabled = true;
  botonVolver.disabled = true;
  try {
    var datos = await api("/api/orders", {
      method: "POST",
      body: JSON.stringify({
        lineas: seleccionadas().map(function (m) {
          return { codigo: m.codigo, cantidad: Number(cantidades[m.codigo]) };
        })
      })
    });
    cerrarModal("modal-revision");
    document.getElementById("exito-almacen").textContent =
      "Almacén " + datos.almacen + " - " + datos.descripcion + ".";
    document.getElementById("exito-codigo").textContent = datos.codigo_pedido || "";
    document.getElementById("exito-estado").innerHTML = etiquetaEstado(datos);
    document.getElementById("exito-correo").textContent = datos.mensaje || "";
    document.getElementById("tabla-exito").innerHTML =
      "<tr><th>Artículo</th><th>Descripción</th><th>Cantidad</th></tr>" +
      datos.lineas.map(function (l) {
        return "<tr><td>" + esc(l.codigo) + "</td><td>" + esc(l.descripcion) +
          "</td><td>" + esc(l.cantidad) + "</td></tr>";
      }).join("");
    cantidades = {};
    mostrar("exito");
  } catch (err) {
    if (err.status === 401) {
      cerrarModal("modal-revision");
      volverAlLogin("Tu sesión ha caducado. Vuelve a entrar.");
      return;
    }
    mostrarErrores(divRevision, err.errores || ["No se ha podido registrar el pedido."]);
  } finally {
    botonVolver.disabled = false;
    pintarRevision();
  }
});

// ----- Abrir incidencia desde «Mis pedidos» -----
var incidenciaCodigoPedido = null;

function tipoIncidenciaElegido() {
  var elegido = document.querySelector(
    'input[name="tipo-incidencia"]:checked'
  );
  return elegido ? elegido.value : "";
}

function actualizarFormularioIncidencia() {
  var esOtras = tipoIncidenciaElegido() === "otras";
  document.getElementById("incidencia-texto-bloque").className =
    esOtras ? "" : "oculto";
  var texto = document.getElementById("incidencia-texto");
  texto.required = esOtras;
  document.getElementById("incidencia-contador").textContent =
    texto.value.length + " / 50";
}

function abrirModalIncidencia(codigo, foco) {
  incidenciaCodigoPedido = codigo;
  document.getElementById("incidencia-pedido").textContent = codigo;
  var divIncidencia = document.getElementById("mensaje-incidencia");
  divIncidencia.className = ""; divIncidencia.innerHTML = "";
  document.getElementById("form-incidencia").reset();
  actualizarFormularioIncidencia();
  abrirModal("modal-incidencia", foco);
}

document.getElementById("form-incidencia").addEventListener("change", actualizarFormularioIncidencia);
document.getElementById("incidencia-texto").addEventListener("input", actualizarFormularioIncidencia);

document.getElementById("incidencia-cancelar").addEventListener("click", function () {
  cerrarModal("modal-incidencia");
});

document.getElementById("form-incidencia").addEventListener("submit", async function (ev) {
  ev.preventDefault();
  var divIncidencia = document.getElementById("mensaje-incidencia");
  divIncidencia.className = ""; divIncidencia.innerHTML = "";
  var tipo = tipoIncidenciaElegido();
  var texto = document.getElementById("incidencia-texto").value.trim();
  if (!tipo) {
    mostrarErrores(divIncidencia, ["Elige un tipo de incidencia."]);
    return;
  }
  if (tipo === "otras" && !texto) {
    mostrarErrores(divIncidencia, ["Escribe tu consulta (máximo 50 caracteres)."]);
    return;
  }
  if (tipo === "otras" && texto.length > 50) {
    mostrarErrores(divIncidencia, ["La consulta no puede superar los 50 caracteres."]);
    return;
  }
  var contactoEmail = document.getElementById("incidencia-email").value.trim();
  var contactoTelefono = document.getElementById("incidencia-telefono").value.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactoEmail)) {
    mostrarErrores(divIncidencia, ["Escribe un correo de contacto válido."]);
    return;
  }
  if (!/^(\\+34|0034)?[6789]\\d{8}$/.test(contactoTelefono.replace(/[\\s.-]/g, ""))) {
    mostrarErrores(divIncidencia, [
      "Escribe un teléfono de contacto válido (9 dígitos, con prefijo +34 si quieres)."
    ]);
    return;
  }
  var boton = document.getElementById("incidencia-enviar");
  boton.disabled = true;
  try {
    var datos = await api(
      "/api/almacen/pedidos/" + encodeURIComponent(incidenciaCodigoPedido) + "/incidencias",
      {
        method: "POST",
        body: JSON.stringify({
          tipo: tipo,
          contacto_email: contactoEmail,
          contacto_telefono: contactoTelefono,
          ...(tipo === "otras" ? { texto: texto } : {})
        })
      }
    );
    cerrarModal("modal-incidencia");
    divMensaje.className = "exito";
    divMensaje.textContent = datos.mensaje;
    await cargarMisPedidos();
  } catch (err) {
    if (err.status === 401) {
      cerrarModal("modal-incidencia");
      volverAlLogin("Tu sesión ha caducado. Vuelve a entrar.");
      return;
    }
    mostrarErrores(divIncidencia, err.errores || ["No se ha podido registrar la incidencia."]);
  } finally {
    boton.disabled = false;
  }
});

document.addEventListener("keydown", function (ev) {
  if (ev.key !== "Escape") return;
  if (document.getElementById("modal-revision").className.indexOf("oculto") === -1) {
    pintarArticulos();
    actualizarResumen();
    cerrarModal("modal-revision");
  }
  if (document.getElementById("modal-incidencia").className.indexOf("oculto") === -1) {
    cerrarModal("modal-incidencia");
  }
});

document.getElementById("otro-pedido").addEventListener("click", async function () {
  try {
    await cargarCatalogo();
  } catch (err) {
    volverAlLogin("Tu sesión ha caducado. Vuelve a entrar.");
  }
});

document.getElementById("ver-mis-pedidos").addEventListener("click", async function () {
  try {
    await cargarCatalogo();
    mostrarVista("mis");
    await cargarMisPedidos();
  } catch (err) {
    volverAlLogin("Tu sesión ha caducado. Vuelve a entrar.");
  }
});

(async function iniciar() {
  try {
    await api("/api/almacen/sesion");
    await cargarCatalogo();
  } catch (err) {
    volverAlLogin("");
  }
})();
`;

  return layout(appName, body, script, "Tuberías y químicos");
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
    <h2>Salud de los pedidos</h2>
    <p>Resumen de incidencias para detectar problemas sin revisar
       pedido a pedido: correos que no han salido o han rebotado,
       incidencias del RPA y pedidos enviados que llevan más de
       48 horas sin confirmación.</p>
    <div id="resumen-salud"></div>
    <div id="lista-salud"></div>
  </section>

  <section>
    <h2>Pedidos</h2>
    <p>Cada pedido tiene un <strong>código único</strong>
       (MSM-AAAAMMDD-AAAA-NNNN) que viaja en la web, en el correo y en
       el Excel. Al confirmarse se envía el correo con el Excel adjunto
       y queda como <strong>enviado</strong>; el webhook de Brevo lo
       pasa a <strong>entregado</strong> o a
       <strong>incidencia de correo</strong> si rebota, y la respuesta
       del RPA lo deja <strong>confirmado</strong> o con
       <strong>incidencia</strong>. Si el correo no sale, queda
       <strong>pendiente</strong> y se puede reenviar desde aquí.
       Mientras no haya integración automática con la bandeja de
       confirmaciones, la respuesta del RPA se puede registrar a mano
       con los botones de cada pedido.</p>
    <a class="boton secundario" href="/api/admin/orders.csv">Descargar pedidos (CSV)</a>
    <div class="tabla"><table id="tabla-pedidos"></table></div>
  </section>

  <section>
    <h2>Incidencias</h2>
    <p>Incidencias que los almacenes abren desde «Mis pedidos»
       (retraso, incidencia con el sistema, cancelar pedido u otras
       consultas), con el correo y el teléfono de contacto de quien
       las abre. Al abrirse se avisa por correo al destinatario de
       incidencias; aquí se marcan resueltas cuando estén atendidas.</p>
    <div class="tabla"><table id="tabla-incidencias"></table></div>
  </section>

  <section>
    <h2>Correo de pedidos</h2>
    <p>Dirección a la que se envía el correo con el Excel de cada pedido
       confirmado. La que guardes aquí manda sobre la variable
       <code>EMAIL_TO</code> del Worker.</p>
    <form id="form-correo-destinatario">
      <label for="cd-email">Correo destinatario</label>
      <input id="cd-email" type="email" required>
      <button type="submit">Guardar destinatario</button>
    </form>
    <form id="form-correo-incidencias">
      <label for="ci-email">Correo de incidencias</label>
      <p>Dirección a la que se avisa cuando un almacén abre una
         incidencia. Déjalo vacío para usar el correo destinatario de
         los pedidos (<span id="ci-efectivo"></span>).</p>
      <input id="ci-email" type="email"
             placeholder="Vacío = correo de pedidos">
      <button type="submit">Guardar correo de incidencias</button>
    </form>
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

  <section>
    <h2>Contraseña de almacenes</h2>
    <p>Es la contraseña común con la que entra cada almacén en la página
       de petición (con su número de almacén). Al cambiarla, la anterior
       deja de funcionar al momento para entrar; las sesiones de almacén
       ya abiertas siguen hasta que caduquen (12 horas).</p>
    <form id="form-almacen-password">
      <div class="fila">
        <div><label for="ap-password">Contraseña nueva</label>
          <input id="ap-password" type="password" autocomplete="new-password"
                 minlength="6" required></div>
        <div><label for="ap-password2">Repite la contraseña</label>
          <input id="ap-password2" type="password" autocomplete="new-password"
                 minlength="6" required></div>
      </div>
      <button type="submit">Cambiar contraseña de almacenes</button>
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
    api("/api/admin/disclaimer"),
    api("/api/admin/correo-destinatario"),
    api("/api/admin/salud"),
    api("/api/admin/incidencias"),
    api("/api/admin/correo-incidencias")
  ]);
  pintarSalud(datos[5]);
  pintarPedidos(datos[0].pedidos);
  pintarIncidencias(datos[6].incidencias);
  materiales = datos[1].materiales;
  almacenes = datos[2].almacenes;
  document.getElementById("d-texto").value = datos[3].disclaimer || "";
  document.getElementById("cd-email").value = datos[4].email_to || "";
  document.getElementById("ci-email").value = datos[7].email_incidencias || "";
  document.getElementById("ci-efectivo").textContent = datos[7].email_efectivo || "";
  pintarMateriales();
  pintarAlmacenes();
  pintarChecksMaterial([]);
  if (yo.role === "superadmin") {
    document.getElementById("seccion-admins").className = "";
    var admins = await api("/api/admin/admins");
    pintarAdmins(admins.admins);
  }
}

function accionesPedido(grupo) {
  if (!grupo) return "";
  return '<a class="boton secundario pequeno" href="/api/admin/pedidos/' +
    encodeURIComponent(grupo) + '/excel">Descargar Excel</a> ' +
    '<button type="button" class="secundario pequeno" data-reenviar-pedido="' +
    esc(grupo) + '">Reenviar correo</button> ' +
    '<button type="button" class="secundario pequeno" data-rpa-ok="' +
    esc(grupo) + '">Marcar confirmado</button> ' +
    '<button type="button" class="secundario pequeno" data-rpa-incidencia="' +
    esc(grupo) + '">Marcar incidencia</button>';
}

function pintarSalud(salud) {
  var categorias = [
    ["pendientes_sin_enviar", "Pendientes sin enviar"],
    ["con_error_correo", "Con error de correo"],
    ["rebotados", "Rebotados"],
    ["incidencias_rpa", "Incidencias RPA"],
    ["incidencias_abiertas", "Incidencias abiertas"],
    ["sin_confirmacion_48h", "Sin confirmación +48 h"]
  ];
  document.getElementById("resumen-salud").innerHTML =
    '<div class="salud-grid">' + categorias.map(function (c) {
      var numero = (salud.resumen && salud.resumen[c[0]]) || 0;
      return '<div class="salud-card' + (numero ? " con-incidencias" : "") + '">' +
        '<div class="salud-numero">' + esc(numero) + "</div>" +
        '<div class="salud-etiqueta">' + esc(c[1]) + "</div></div>";
    }).join("") + "</div>";
  // Pedidos afectados, sin repetir los que salen en varias categorías.
  var vistos = {};
  var afectados = [];
  categorias.forEach(function (c) {
    ((salud.pedidos && salud.pedidos[c[0]]) || []).forEach(function (p) {
      var clave = p.grupo || p.referencia;
      if (!vistos[clave]) {
        vistos[clave] = true;
        afectados.push({ categoria: c[1], pedido: p });
      }
    });
  });
  document.getElementById("lista-salud").innerHTML = afectados.length
    ? afectados.map(function (a) {
        var p = a.pedido;
        return '<article class="pedido-card"><div class="cabecera"><div>' +
          '<span class="codigo-pedido">' + esc(p.referencia) + "</span> " +
          etiquetaEstado(p) +
          '<div class="pedido-meta">Almacén ' + esc(p.almacen) + " · " +
          esc(fechaBonita(p.fecha)) + " · " + esc(a.categoria) + "</div></div>" +
          '<div class="acciones">' + accionesPedido(p.grupo) + "</div></div>" +
          (p.email_error
            ? '<div class="pedido-estado-desc">' + esc(p.email_error) + "</div>" : "") +
          (p.rpa_detalle
            ? '<div class="pedido-estado-desc">Detalle RPA: ' + esc(p.rpa_detalle) + "</div>" : "") +
          "</article>";
      }).join("")
    : '<p class="salud-ok">Sin incidencias: todos los pedidos están ' +
      "enviados o confirmados.</p>";
}

function pintarPedidos(pedidos) {
  var html = "<tr><th>Nº</th><th>Pedido</th><th>Fecha</th><th>Almacén</th><th>Material</th>" +
    "<th>Descripción</th><th>Proveedor</th><th>OB</th><th>Cantidad</th><th>OA</th>" +
    "<th>Resultado</th><th>Estado</th><th></th></tr>";
  var gruposVistos = {};
  html += pedidos.map(function (p) {
    var referencia = p.codigo_pedido
      ? '<span class="codigo-pedido">' + esc(p.codigo_pedido) + "</span>"
      : (p.grupo
          ? '<span title="' + esc(p.grupo) + '">' + esc(String(p.grupo).slice(0, 8)) + "</span>"
          : "—");
    var estado = etiquetaEstado(p);
    if (p.email_entregado_at) {
      estado += "<br><small>Entregado " + esc(fechaBonita(p.email_entregado_at)) + "</small>";
    } else if (p.email_enviado_at) {
      estado += "<br><small>Enviado " + esc(fechaBonita(p.email_enviado_at)) + "</small>";
    }
    if (p.rpa_at) {
      estado += "<br><small>RPA " + esc(fechaBonita(p.rpa_at)) + "</small>";
    }
    if (p.rpa_detalle) {
      estado += '<br><small title="' + esc(p.rpa_detalle) + '">' +
        esc(String(p.rpa_detalle).slice(0, 60)) + "</small>";
    } else if (p.email_error) {
      estado += '<br><span class="etiqueta-restringido" title="' + esc(p.email_error) +
        '">correo sin enviar</span>';
    }
    // Las acciones son por pedido (grupo): solo en su primera línea.
    var acciones = "";
    if (p.grupo && !gruposVistos[p.grupo]) {
      gruposVistos[p.grupo] = true;
      acciones = accionesPedido(p.grupo);
    }
    return "<tr><td>" + esc(p.id) + "</td><td>" + referencia + "</td><td>" +
      esc(fechaBonita(p.fecha)) +
      "</td><td>" + esc(p.almacen) + "</td><td>" + esc(p.codigo_material) + "</td><td>" +
      esc(p.descripcion) + "</td><td>" + esc(p.proveedor) + "</td><td>" + esc(p.ob_value) +
      "</td><td>" + esc(p.cantidad) + "</td><td>" + esc(p.oa || "—") +
      "</td><td>" + esc(p.resultado_rpa || "—") + "</td><td>" + estado +
      '</td><td class="acciones">' + acciones + "</td></tr>";
  }).join("");
  document.getElementById("tabla-pedidos").innerHTML =
    pedidos.length ? html : "<tr><td>Todavía no hay pedidos.</td></tr>";
}

function normalizarTexto(texto) {
  return String(texto || "").toLowerCase()
    .normalize("NFD").replace(/[\\u0300-\\u036f]/g, "");
}

function pintarIncidencias(incidencias) {
  var html = "<tr><th>Fecha</th><th>Pedido</th><th>Almacén</th><th>Tipo</th>" +
    "<th>Texto</th><th>Contacto</th><th>Estado</th><th>Aviso</th><th></th></tr>";
  html += incidencias.map(function (i) {
    var estado = i.estado === "abierta"
      ? '<span class="estado estado-rojo">Abierta</span>'
      : '<span class="estado estado-verde">Resuelta</span>' +
        (i.resuelta_at ? "<br><small>" + esc(fechaBonita(i.resuelta_at)) + "</small>" : "");
    var aviso = i.email_enviado_at
      ? "Enviado<br><small>" + esc(fechaBonita(i.email_enviado_at)) + "</small>"
      : '<span class="etiqueta-restringido" title="' + esc(i.email_error || "") +
        '">correo sin enviar</span>';
    var accion = i.estado === "abierta"
      ? '<button type="button" class="secundario pequeno" data-resolver-incidencia="' +
        esc(i.id) + '">Marcar resuelta</button>'
      : "";
    return "<tr><td>" + esc(fechaBonita(i.created_at)) + "</td><td>" +
      '<span class="codigo-pedido">' + esc(i.codigo_pedido) + "</span></td><td>" +
      esc(i.almacen) + "</td><td>" + esc(i.tipo_etiqueta || i.tipo) + "</td><td>" +
      esc(i.texto || "—") + "</td><td>" +
      esc(i.contacto_email || "—") + "<br>" + esc(i.contacto_telefono || "—") +
      "</td><td>" + estado + "</td><td>" + aviso +
      '</td><td class="acciones">' + accion + "</td></tr>";
  }).join("");
  document.getElementById("tabla-incidencias").innerHTML =
    incidencias.length ? html : "<tr><td>Todavía no hay incidencias.</td></tr>";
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

document.getElementById("form-almacen-password").addEventListener("submit", async function (ev) {
  ev.preventDefault();
  try {
    await api("/api/admin/almacen-password", {
      method: "POST",
      body: JSON.stringify({
        password: document.getElementById("ap-password").value,
        password_confirm: document.getElementById("ap-password2").value
      })
    });
    aviso("Contraseña de almacenes cambiada.");
    document.getElementById("form-almacen-password").reset();
  } catch (err) { fallo(err); }
});

document.getElementById("form-correo-destinatario").addEventListener("submit", async function (ev) {
  ev.preventDefault();
  try {
    var datos = await api("/api/admin/correo-destinatario", {
      method: "POST",
      body: JSON.stringify({ email_to: document.getElementById("cd-email").value })
    });
    aviso("Los pedidos se enviarán a " + datos.email_to + ".");
  } catch (err) { fallo(err); }
});

document.getElementById("form-correo-incidencias").addEventListener("submit", async function (ev) {
  ev.preventDefault();
  try {
    var datos = await api("/api/admin/correo-incidencias", {
      method: "POST",
      body: JSON.stringify({
        email_incidencias: document.getElementById("ci-email").value.trim()
      })
    });
    document.getElementById("ci-efectivo").textContent = datos.email_efectivo || "";
    aviso(datos.email_incidencias
      ? "Las incidencias se avisarán a " + datos.email_incidencias + "."
      : "Las incidencias se avisarán al correo de pedidos (" +
        datos.email_efectivo + ").");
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
    if (t.dataset.reenviarPedido) {
      t.disabled = true;
      var reenvio = await api(
        "/api/admin/pedidos/" + encodeURIComponent(t.dataset.reenviarPedido) + "/reenviar",
        { method: "POST", body: "{}" }
      );
      if (reenvio.correo_enviado) aviso(reenvio.mensaje);
      else mostrarErrores(divMensaje, [reenvio.mensaje]);
      await cargarPanel();
    } else if (t.dataset.rpaOk || t.dataset.rpaIncidencia) {
      var grupoRpa = t.dataset.rpaOk || t.dataset.rpaIncidencia;
      var resultadoRpa = t.dataset.rpaOk ? "ok" : "incidencia";
      var detalleRpa = window.prompt(
        resultadoRpa === "ok"
          ? "Detalle de la confirmación del RPA (opcional):"
          : "Describe la incidencia que ha devuelto el RPA:",
        ""
      );
      if (detalleRpa === null) return; // Cancelado: no se marca nada.
      var marcado = await api(
        "/api/admin/pedidos/" + encodeURIComponent(grupoRpa) + "/rpa",
        {
          method: "POST",
          body: JSON.stringify({ resultado: resultadoRpa, detalle: detalleRpa })
        }
      );
      aviso(marcado.mensaje);
      await cargarPanel();
    } else if (t.dataset.resolverIncidencia) {
      t.disabled = true;
      var resuelta = await api(
        "/api/admin/incidencias/" +
          encodeURIComponent(t.dataset.resolverIncidencia) + "/resolver",
        { method: "POST", body: "{}" }
      );
      aviso(resuelta.mensaje);
      await cargarPanel();
    } else if (t.dataset.editarMaterial) {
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

  return layout(`Panel de Administración - ${appName}`, body, script, "Panel de administración");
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

  return layout(`Crear tu contraseña - ${appName}`, body, script, "Acceso de administradores");
}
