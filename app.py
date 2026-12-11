"""PETICIÓN DE MATERIALES (tuberías y químicos).

Interfaz Streamlit. La lógica de datos y validación vive en core.py.
"""

from __future__ import annotations

import csv
import hmac
import io
import os

import streamlit as st

import core

DB_PATH = os.environ.get("PEDIDOS_DB_PATH", "config.db")


def _admin_credentials() -> tuple[str, str] | None:
    try:
        admin = st.secrets["admin"]
        return str(admin["user"]), str(admin["password"])
    except Exception:
        return None


def login_admin() -> None:
    st.subheader("Login administrador")
    credenciales = _admin_credentials()
    if credenciales is None:
        st.error(
            "Falta la configuración de administrador en secrets "
            "([admin] user/password). Revisa el README."
        )
        return
    usuario = st.text_input("Usuario")
    contrasena = st.text_input("Contraseña", type="password")
    if st.button("Entrar"):
        usuario_ok, contrasena_ok = credenciales
        if hmac.compare_digest(usuario, usuario_ok) and hmac.compare_digest(
            contrasena, contrasena_ok
        ):
            st.session_state.admin = True
            st.rerun()
        else:
            st.error("Credenciales incorrectas")


def _mostrar_errores(errores: list[str]) -> None:
    for error in errores:
        st.error(error)


def _csv_bytes(filas: list[dict]) -> bytes:
    if not filas:
        return b""
    salida = io.StringIO()
    writer = csv.DictWriter(salida, fieldnames=list(filas[0].keys()))
    writer.writeheader()
    writer.writerows(filas)
    return salida.getvalue().encode("utf-8-sig")


def admin_direcciones() -> None:
    st.markdown("### Direcciones (almacenes)")
    direcciones = core.list_direcciones(DB_PATH)
    codigos = [d["codigo"] for d in direcciones]
    seleccion = st.selectbox(
        "Editar almacén existente",
        ["(nuevo)"] + codigos,
        key="direccion_seleccion",
    )
    actual = next((d for d in direcciones if d["codigo"] == seleccion), None)
    with st.form("direccion_form"):
        codigo = st.text_input(
            "Código almacén (4 dígitos)",
            value=actual["codigo"] if actual else "",
            disabled=actual is not None,
        )
        descripcion = st.text_input(
            "Descripción almacén",
            value=actual["descripcion"] if actual else "",
        )
        guardar = st.form_submit_button("Guardar dirección")
    if guardar:
        errores = core.save_direccion(
            actual["codigo"] if actual else codigo, descripcion, DB_PATH
        )
        if errores:
            _mostrar_errores(errores)
        else:
            st.success("Dirección guardada")
            st.rerun()
    if actual and st.button(f"Eliminar almacén {actual['codigo']}", type="secondary"):
        core.delete_direccion(actual["codigo"], DB_PATH)
        st.success("Almacén eliminado")
        st.rerun()
    if direcciones:
        st.dataframe(direcciones, use_container_width=True, hide_index=True)
    else:
        st.info("Todavía no hay almacenes. Crea el primero para poder dar de alta materiales.")


def admin_materiales() -> None:
    st.markdown("### Materiales")
    direcciones = core.list_direcciones(DB_PATH)
    if not direcciones:
        st.warning("Primero crea al menos un almacén en la pestaña Direcciones.")
        return
    materiales = core.list_materiales(DB_PATH)
    codigos = [m["codigo"] for m in materiales]
    seleccion = st.selectbox(
        "Editar material existente",
        ["(nuevo)"] + codigos,
        key="material_seleccion",
    )
    actual = next((m for m in materiales if m["codigo"] == seleccion), None)
    almacenes_codigos = [d["codigo"] for d in direcciones]
    with st.form("material_form"):
        codigo = st.text_input(
            "Código material",
            value=actual["codigo"] if actual else "",
            disabled=actual is not None,
        )
        descripcion = st.text_input(
            "Descripción", value=actual["descripcion"] if actual else ""
        )
        proveedor = st.text_input(
            "Proveedor", value=actual["proveedor"] if actual else ""
        )
        ob = st.text_input("OB Value", value=actual["ob_value"] if actual else "")
        multiplo = st.number_input(
            "Múltiplo", min_value=1, step=1,
            value=int(actual["multiplo"]) if actual else 1,
        )
        maximo = st.number_input(
            "Máximo", min_value=1, step=1,
            value=int(actual["maximo"]) if actual else 1,
        )
        bloqueado = st.checkbox(
            "Bloqueado", value=bool(actual["bloqueado"]) if actual else False
        )
        almacenes = st.multiselect(
            "Almacenes permitidos",
            almacenes_codigos,
            default=[a for a in (actual["almacenes"] if actual else []) if a in almacenes_codigos],
        )
        guardar = st.form_submit_button("Guardar material")
    if guardar:
        errores = core.save_material(
            actual["codigo"] if actual else codigo,
            descripcion,
            proveedor,
            ob,
            int(multiplo),
            int(maximo),
            bloqueado,
            almacenes,
            DB_PATH,
        )
        if errores:
            _mostrar_errores(errores)
        else:
            st.success("Material guardado correctamente")
            st.rerun()
    if actual and st.button(f"Eliminar material {actual['codigo']}", type="secondary"):
        core.delete_material(actual["codigo"], DB_PATH)
        st.success("Material eliminado")
        st.rerun()
    st.subheader("Materiales configurados")
    if materiales:
        filas = [
            {**m, "almacenes": ", ".join(m["almacenes"])} for m in materiales
        ]
        st.dataframe(filas, use_container_width=True, hide_index=True)
        st.download_button(
            "Descargar materiales (CSV)",
            data=_csv_bytes(filas),
            file_name="materiales.csv",
            mime="text/csv",
        )
    else:
        st.info("Todavía no hay materiales configurados.")


def admin_disclaimer() -> None:
    st.markdown("### Disclaimer")
    texto_actual = core.get_disclaimer(DB_PATH)
    with st.form("disclaimer_form"):
        texto = st.text_area("Texto del disclaimer", value=texto_actual, height=100)
        guardar = st.form_submit_button("Guardar disclaimer")
    if guardar:
        errores = core.save_disclaimer(texto, DB_PATH)
        if errores:
            _mostrar_errores(errores)
        else:
            st.success("Disclaimer guardado")
            st.rerun()
    st.markdown("**Texto actual del disclaimer:**")
    st.info(texto_actual if texto_actual else "No hay texto guardado.")


def admin_pedidos() -> None:
    st.markdown("### Pedidos registrados")
    pedidos = core.list_pedidos(DB_PATH)
    if not pedidos:
        st.info("Todavía no hay pedidos registrados.")
        return
    st.dataframe(pedidos, use_container_width=True, hide_index=True)
    st.download_button(
        "Descargar pedidos (CSV)",
        data=_csv_bytes(pedidos),
        file_name="pedidos.csv",
        mime="text/csv",
    )


def admin_panel() -> None:
    st.title("Panel de Administración")
    if st.button("Cerrar sesión"):
        st.session_state.admin = False
        st.rerun()
    tab_dir, tab_mat, tab_disc, tab_ped = st.tabs(
        ["Direcciones", "Materiales", "Disclaimer", "Pedidos"]
    )
    with tab_dir:
        admin_direcciones()
    with tab_mat:
        admin_materiales()
    with tab_disc:
        admin_disclaimer()
    with tab_ped:
        admin_pedidos()


def app_usuario() -> None:
    st.title("PETICIÓN DE MATERIALES")
    direcciones = core.list_direcciones(DB_PATH)
    if not direcciones:
        st.warning(
            "La app todavía no está configurada: falta dar de alta los almacenes "
            "en el panel de administración."
        )
        return
    opciones = {d["codigo"]: d["descripcion"] for d in direcciones}
    almacen = st.selectbox(
        "Almacén",
        list(opciones.keys()),
        format_func=lambda x: f"{x} - {opciones[x]}",
    )
    disclaimer = core.get_disclaimer(DB_PATH)
    if disclaimer.strip():
        st.info(disclaimer)

    codigo = core.normalize_code(st.text_input("Código material"))
    if not codigo:
        return
    material = core.get_material(codigo, DB_PATH)
    if material is None:
        st.error("Material inexistente")
        return
    if material["bloqueado"]:
        st.error("Material bloqueado")
        return
    if almacen not in material["almacenes"]:
        st.error("Material no permitido para este almacén")
        return

    st.success(material["descripcion"])
    st.caption(f"Proveedor: {material['proveedor']} | OB: {material['ob_value']}")
    multiplo = int(material["multiplo"])
    maximo = int(material["maximo"])
    with st.form("pedido_form"):
        cantidad = st.number_input(
            "Cantidad", min_value=multiplo, max_value=maximo, step=multiplo
        )
        confirmar = st.form_submit_button("Confirmar pedido")
    errores = core.validate_cantidad(int(cantidad), multiplo, maximo)
    if errores:
        _mostrar_errores(errores)
        return
    st.info("Cantidad válida ✅")
    if confirmar:
        pedido_id, errores = core.crear_pedido(
            almacen, codigo, int(cantidad), DB_PATH
        )
        if errores:
            _mostrar_errores(errores)
        else:
            st.success(
                f"Pedido registrado con el número {pedido_id}: "
                f"{int(cantidad)} × {material['descripcion']} para el almacén {almacen}."
            )


def main() -> None:
    st.set_page_config(page_title="PETICIÓN DE MATERIALES", layout="wide")
    core.init_db(DB_PATH)
    if "admin" not in st.session_state:
        st.session_state.admin = False
    menu = st.sidebar.radio("Menú", ["App", "Admin"])
    if menu == "Admin":
        if not st.session_state.admin:
            login_admin()
        else:
            admin_panel()
    else:
        app_usuario()


if __name__ == "__main__":
    main()
