import { test } from "node:test";
import assert from "node:assert/strict";
import { adminPage } from "../src/pages.js";

test("el selector de almacenes tiene buscador, botones masivos y contador", () => {
  const html = adminPage("PETICIÓN DE MATERIALES");
  assert.match(html, /id="m-almacen-buscar" type="search"/);
  assert.match(html, /id="m-marcar-todos"[^>]*>Marcar todos</);
  assert.match(html, /id="m-desmarcar-todos"[^>]*>Desmarcar todos</);
  assert.match(html, /id="m-invertir"[^>]*>Invertir</);
  assert.match(html, /id="m-almacenes-contador"/);
  assert.match(html, /actúan solo sobre los almacenes/);
  assert.match(html, /almacenes permitidos/);
  // Lista con scroll propio y rejilla.
  assert.match(html, /\.almacenes-lista \{[^}]*max-height: 260px; overflow-y: auto;/s);
  assert.match(html, /grid-template-columns: repeat\(auto-fill, minmax\(240px, 1fr\)\)/);
});

test("la tabla de materiales resume los almacenes permitidos", () => {
  const html = adminPage("PETICIÓN DE MATERIALES");
  assert.match(html, /"Todos \(" \+ almacenes\.length \+ "\)"/);
  assert.match(html, /etiqueta-restringido/);
  assert.match(html, /Restringido · /);
  assert.match(html, /title="' \+\s*esc\(m\.almacenes\.join\(", "\)\)/);
});

test("el guardado de material sigue enviando los almacenes marcados", () => {
  const html = adminPage("PETICIÓN DE MATERIALES");
  assert.match(html, /#m-almacenes input:checked/);
  assert.match(html, /almacenes: seleccionados/);
});

test("la página pública pide almacén y contraseña y permite varios artículos", async () => {
  const { publicPage } = await import("../src/pages.js");
  const html = publicPage("PETICIÓN DE MATERIALES");
  assert.match(html, /id="form-login-almacen"/);
  assert.match(html, /id="login-almacen"[^>]*maxlength="4"/);
  assert.match(html, /id="login-password" type="password"/);
  assert.match(html, />Entrar</);
  assert.match(html, /\/api\/almacen\/login/);
  assert.match(html, /\/api\/almacen\/sesion/);
  assert.match(html, /\/api\/almacen\/logout/);
  assert.match(html, /Salir \/ cambiar almacén/);
  assert.match(html, /id="buscar-articulo" type="search"/);
  assert.match(html, /id="lista-articulos"/);
  assert.match(html, /data-sumar/);
  assert.match(html, /data-restar/);
  assert.match(html, /id="resumen"/);
  assert.match(html, /id="confirmar"[^>]*disabled>Confirmar pedido</);
  assert.match(html, /lineas: seleccionadas\(\)\.map/);
  assert.match(html, /id="otro-pedido"[^>]*>Hacer otro pedido</);
  // El almacén ya no se elige en un desplegable ni se manda en el pedido.
  assert.doesNotMatch(html, /<select id="almacen">/);
});

test("el panel permite cambiar la contraseña de almacenes y muestra el grupo", () => {
  const html = adminPage("PETICIÓN DE MATERIALES");
  assert.match(html, /Contraseña de almacenes/);
  assert.match(html, /id="form-almacen-password"/);
  assert.match(html, /\/api\/admin\/almacen-password/);
  assert.match(html, /<th>Pedido<\/th>/);
  assert.match(html, /p\.grupo/);
});

test("la página pública avisa de si el correo del pedido se envió", async () => {
  const { publicPage } = await import("../src/pages.js");
  const html = publicPage("PETICIÓN DE MATERIALES");
  assert.match(html, /id="exito-correo"/);
  assert.match(html, /datos\.mensaje/);
});

test("el panel reenvía y descarga el Excel por pedido y configura el destinatario", () => {
  const html = adminPage("PETICIÓN DE MATERIALES");
  assert.match(html, /Correo de pedidos/);
  assert.match(html, /id="form-correo-destinatario"/);
  assert.match(html, /\/api\/admin\/correo-destinatario/);
  assert.match(html, /data-reenviar-pedido/);
  assert.match(html, />Reenviar correo<\/button>/);
  assert.match(html, />Descargar Excel<\/a>/);
  assert.match(html, /\/excel">Descargar Excel/);
  assert.match(html, /correo sin enviar/);
  assert.match(html, /p\.email_error/);
  assert.match(html, /p\.email_enviado_at/);
});

test("diseño corporativo Mahou: logo embebido y rojo corporativo", async () => {
  const { publicPage } = await import("../src/pages.js");
  for (const html of [publicPage("PETICIÓN DE MATERIALES"), adminPage("PETICIÓN DE MATERIALES")]) {
    assert.match(html, /<img src="data:image\/png;base64,iVBORw0K/);
    assert.match(html, /alt="Mahou San Miguel"/);
    assert.match(html, /--mahou-rojo: #ED1C24/);
    assert.match(html, /class="marca"/);
    // Sin CDNs ni fuentes externas.
    assert.doesNotMatch(html, /https?:\/\/(?!example)/);
  }
});

test("la página pública tiene pestañas, mis pedidos y código en el éxito", async () => {
  const { publicPage } = await import("../src/pages.js");
  const html = publicPage("PETICIÓN DE MATERIALES");
  assert.match(html, /id="tab-nuevo"[^>]*>Nuevo pedido</);
  assert.match(html, /id="tab-mis-pedidos"[^>]*>Mis pedidos</);
  assert.match(html, /id="vista-mis-pedidos"/);
  assert.match(html, /\/api\/almacen\/pedidos/);
  assert.match(html, /data-detalle-pedido/);
  assert.match(html, /id="exito-codigo"/);
  assert.match(html, /datos\.codigo_pedido/);
  assert.match(html, /id="ver-mis-pedidos"[^>]*>Ver mis pedidos</);
  // Leyenda de estados con etiquetas de color.
  assert.match(html, /estado estado-gris">Pendiente de envío</);
  assert.match(html, /estado estado-azul">Enviado</);
  assert.match(html, /estado estado-verde">Confirmado</);
  assert.match(html, /estado estado-rojo">Incidencia</);
  // La OA del RPA se enseña en la tarjeta y en el detalle por línea.
  assert.match(html, /p\.oas/);
  assert.match(html, /<strong>OA: /);
  assert.match(html, /<th>OA<\/th><th>Resultado<\/th>/);
  assert.match(html, /l\.oa/);
  assert.match(html, /l\.resultado_rpa/);
});

test("el panel muestra salud, código de pedido y botones RPA", () => {
  const html = adminPage("PETICIÓN DE MATERIALES");
  assert.match(html, /Salud de los pedidos/);
  assert.match(html, /id="resumen-salud"/);
  assert.match(html, /\/api\/admin\/salud/);
  assert.match(html, /Sin confirmación \+48 h/);
  assert.match(html, /p\.codigo_pedido/);
  assert.match(html, /data-rpa-ok/);
  assert.match(html, />Marcar confirmado<\/button>/);
  assert.match(html, /data-rpa-incidencia/);
  assert.match(html, />Marcar incidencia<\/button>/);
  assert.match(html, /\/rpa"/);
  assert.match(html, /etiquetaEstado\(p\)/);
  // OA y resultado del RPA por línea en la tabla de pedidos.
  assert.match(html, /<th>OA<\/th>/);
  assert.match(html, /<th>Resultado<\/th>/);
  assert.match(html, /p\.oa/);
  assert.match(html, /p\.resultado_rpa/);
});

test("revisión tipo carrito: referencia y cantidad editables, eliminar y totales", async () => {
  const { publicPage } = await import("../src/pages.js");
  const html = publicPage("PETICIÓN DE MATERIALES");
  // Modal de revisión accesible.
  assert.match(html, /id="modal-revision"/);
  assert.match(html, /role="dialog" aria-modal="true"/);
  assert.match(html, />Comprueba tu pedido</);
  assert.match(html, /Tu carrito para el/);
  assert.match(html, /id="revision-volver"[^>]*>\s*Volver y modificar</);
  assert.match(html, /id="revision-confirmar"[^>]*>\s*Confirmar y enviar pedido</);
  // Solo referencia y cantidad por línea: sin descripción/proveedor/OB
  // en el pintado del carrito.
  const pintar = html.slice(
    html.indexOf("function pintarRevision()"),
    html.indexOf("function mostrarRevision()"),
  );
  assert.match(pintar, /carrito-referencia/);
  assert.match(pintar, /esc\(m\.codigo\)/);
  assert.doesNotMatch(pintar, /m\.descripcion|m\.proveedor|m\.ob/);
  // Cantidad editable con -/+ e input, eliminar fila y totales.
  assert.match(html, /data-revision-sumar/);
  assert.match(html, /data-revision-restar/);
  assert.match(html, /data-revision-cantidad/);
  assert.match(html, /data-revision-eliminar/);
  assert.match(html, />Eliminar<\/button>/);
  assert.match(html, /id="revision-total"/);
  assert.match(html, /Tu carrito está vacío/);
  // Sin líneas no se puede confirmar.
  assert.match(
    html,
    /revision-confirmar"\)\.disabled = elegidos\.length === 0/,
  );
  // «Confirmar pedido» solo abre la revisión; el envío va en el
  // botón final del carrito.
  const confirmar = html.slice(
    html.indexOf('getElementById("confirmar").addEventListener'),
    html.indexOf('getElementById("revision-volver")'),
  );
  assert.match(confirmar, /mostrarRevision\(\)/);
  assert.doesNotMatch(confirmar, /api\("\/api\/orders"/);
  const enviar = html.slice(
    html.indexOf('getElementById("revision-confirmar").addEventListener'),
    html.indexOf("var incidenciaCodigoPedido"),
  );
  assert.match(enviar, /api\("\/api\/orders"/);
  assert.match(enviar, /validarSeleccion\(\)/);
});

test("abrir incidencia desde Mis pedidos con contacto obligatorio", async () => {
  const { publicPage } = await import("../src/pages.js");
  const html = publicPage("PETICIÓN DE MATERIALES");
  assert.match(html, /data-abrir-incidencia/);
  assert.match(html, />Abrir incidencia<\/button>/);
  assert.match(html, /etiqueta-incidencia">Incidencia abierta/);
  assert.match(html, /id="modal-incidencia"/);
  for (const opcion of [
    "Retraso en el pedido",
    "Incidencia con el sistema",
    "Cancelar pedido",
    "Otras consultas",
  ]) {
    assert.ok(html.includes(opcion), opcion);
  }
  assert.match(html, /id="incidencia-texto" maxlength="50"/);
  assert.match(html, /id="incidencia-contador"[^>]*>0 \/ 50</);
  assert.match(html, /id="incidencia-email" type="email"[^>]*required/);
  assert.match(html, /Correo de contacto/);
  assert.match(html, /id="incidencia-telefono" type="tel"[^>]*required/);
  assert.match(html, /Teléfono de contacto/);
  assert.match(html, /id="incidencia-enviar" type="submit">Enviar incidencia</);
  assert.match(html, /\/incidencias"/);
  assert.match(html, /contacto_email: contactoEmail/);
  assert.match(html, /contacto_telefono: contactoTelefono/);
  // La regex del correo debe llegar escapada al navegador: sin escapar,
  // \s se convierte en «s» y rechaza correos válidos con esa letra.
  assert.ok(html.includes(String.raw`/^[^\s@]+@[^\s@]+\.[^\s@]+$/`));
});

test("el panel lista incidencias con contacto y configura su correo", () => {
  const html = adminPage("PETICIÓN DE MATERIALES");
  assert.match(html, /<h2>Incidencias<\/h2>/);
  assert.match(html, /id="tabla-incidencias"/);
  assert.match(html, /\/api\/admin\/incidencias/);
  assert.match(html, /data-resolver-incidencia/);
  assert.match(html, />Marcar resuelta<\/button>/);
  assert.match(html, /i\.contacto_email/);
  assert.match(html, /i\.contacto_telefono/);
  assert.match(html, /id="form-correo-incidencias"/);
  assert.match(html, /id="ci-email" type="email"/);
  assert.match(html, /\/api\/admin\/correo-incidencias/);
  assert.match(html, /Vacío = correo de pedidos/);
  assert.match(html, /"incidencias_abiertas", "Incidencias abiertas"/);
});
