"""Lógica de datos y validación de la app de petición de materiales.

Este módulo no depende de Streamlit, así que se puede probar con tests
normales sin levantar la interfaz.
"""

from __future__ import annotations

import os
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Iterator

DEFAULT_DB_PATH = os.environ.get("PEDIDOS_DB_PATH", "config.db")


def normalize_code(value: str | None) -> str:
    """Normaliza un código: sin espacios extremos y en mayúsculas."""
    return (value or "").strip().upper()


def validate_direccion(codigo: str, descripcion: str) -> list[str]:
    errores: list[str] = []
    if len(codigo) != 4 or not codigo.isdigit():
        errores.append("El código de almacén debe tener exactamente 4 dígitos.")
    if not descripcion.strip():
        errores.append("La descripción del almacén es obligatoria.")
    return errores


def validate_material(
    codigo: str,
    descripcion: str,
    proveedor: str,
    multiplo: int,
    maximo: int,
    almacenes: list[str],
) -> list[str]:
    errores: list[str] = []
    if not codigo:
        errores.append("El código de material es obligatorio.")
    if not descripcion.strip():
        errores.append("La descripción del material es obligatoria.")
    if not proveedor.strip():
        errores.append("El proveedor es obligatorio.")
    if multiplo < 1:
        errores.append("El múltiplo debe ser al menos 1.")
    if maximo < 1:
        errores.append("El máximo debe ser al menos 1.")
    elif multiplo >= 1 and maximo < multiplo:
        errores.append("El máximo no puede ser menor que el múltiplo.")
    if not almacenes:
        errores.append("Selecciona al menos un almacén permitido.")
    return errores


def validate_cantidad(cantidad: int, multiplo: int, maximo: int) -> list[str]:
    errores: list[str] = []
    if multiplo < 1 or maximo < multiplo:
        return ["El material está mal configurado: revisa múltiplo y máximo en el panel de administración."]
    if cantidad < multiplo:
        errores.append(f"La cantidad mínima es {multiplo}.")
    if cantidad > maximo:
        errores.append(f"La cantidad máxima permitida es {maximo}.")
    if cantidad % multiplo != 0:
        errores.append(f"La cantidad debe ser múltiplo de {multiplo}.")
    return errores


@contextmanager
def connect(db_path: str | Path = DEFAULT_DB_PATH) -> Iterator[sqlite3.Connection]:
    """Abre una conexión por operación, con claves foráneas y WAL.

    Antes había una conexión y un cursor globales compartidos entre todas
    las sesiones de Streamlit, lo que puede mezclar operaciones cuando
    varios usuarios usan la app a la vez.
    """
    conn = sqlite3.connect(str(db_path), timeout=30)
    conn.row_factory = sqlite3.Row
    try:
        conn.execute("PRAGMA foreign_keys = ON")
        conn.execute("PRAGMA journal_mode = WAL")
        conn.execute("PRAGMA busy_timeout = 30000")
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db(db_path: str | Path = DEFAULT_DB_PATH) -> None:
    with connect(db_path) as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS materiales (
                codigo TEXT PRIMARY KEY,
                descripcion TEXT NOT NULL,
                proveedor TEXT NOT NULL,
                ob_value TEXT NOT NULL DEFAULT '',
                multiplo INTEGER NOT NULL CHECK (multiplo >= 1),
                maximo INTEGER NOT NULL CHECK (maximo >= multiplo),
                bloqueado INTEGER NOT NULL DEFAULT 0
            );
            CREATE TABLE IF NOT EXISTS direcciones (
                codigo TEXT PRIMARY KEY,
                descripcion TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS materiales_almacenes (
                codigo_material TEXT NOT NULL
                    REFERENCES materiales(codigo) ON DELETE CASCADE,
                almacen TEXT NOT NULL
                    REFERENCES direcciones(codigo) ON DELETE CASCADE,
                PRIMARY KEY (codigo_material, almacen)
            );
            CREATE TABLE IF NOT EXISTS disclaimers (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                texto TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS pedidos (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                fecha TEXT NOT NULL,
                almacen TEXT NOT NULL,
                codigo_material TEXT NOT NULL,
                descripcion TEXT NOT NULL,
                proveedor TEXT NOT NULL,
                ob_value TEXT NOT NULL DEFAULT '',
                cantidad INTEGER NOT NULL CHECK (cantidad >= 1),
                estado TEXT NOT NULL DEFAULT 'pendiente'
            );
            CREATE INDEX IF NOT EXISTS idx_pedidos_fecha ON pedidos(fecha);
            """
        )
        # Migración suave para bases creadas con la versión anterior, donde
        # materiales_almacenes no tenía clave primaria: limpia duplicados y
        # relaciones huérfanas antes de crear el índice único.
        conn.execute(
            """
            DELETE FROM materiales_almacenes
            WHERE rowid NOT IN (
                SELECT MIN(rowid) FROM materiales_almacenes
                GROUP BY codigo_material, almacen
            )
            """
        )
        conn.execute(
            """
            DELETE FROM materiales_almacenes
            WHERE codigo_material NOT IN (SELECT codigo FROM materiales)
               OR almacen NOT IN (SELECT codigo FROM direcciones)
            """
        )
        conn.execute(
            """
            CREATE UNIQUE INDEX IF NOT EXISTS idx_materiales_almacenes_unico
            ON materiales_almacenes(codigo_material, almacen)
            """
        )


def list_direcciones(db_path: str | Path = DEFAULT_DB_PATH) -> list[dict]:
    with connect(db_path) as conn:
        rows = conn.execute(
            "SELECT codigo, descripcion FROM direcciones ORDER BY codigo"
        ).fetchall()
    return [dict(r) for r in rows]


def save_direccion(codigo: str, descripcion: str, db_path: str | Path = DEFAULT_DB_PATH) -> list[str]:
    codigo = normalize_code(codigo)
    descripcion = descripcion.strip()
    errores = validate_direccion(codigo, descripcion)
    if errores:
        return errores
    with connect(db_path) as conn:
        conn.execute(
            """
            INSERT INTO direcciones (codigo, descripcion) VALUES (?, ?)
            ON CONFLICT(codigo) DO UPDATE SET descripcion = excluded.descripcion
            """,
            (codigo, descripcion),
        )
    return []


def delete_direccion(codigo: str, db_path: str | Path = DEFAULT_DB_PATH) -> None:
    with connect(db_path) as conn:
        conn.execute("DELETE FROM materiales_almacenes WHERE almacen = ?", (normalize_code(codigo),))
        conn.execute("DELETE FROM direcciones WHERE codigo = ?", (normalize_code(codigo),))


def list_materiales(db_path: str | Path = DEFAULT_DB_PATH) -> list[dict]:
    with connect(db_path) as conn:
        rows = conn.execute("SELECT * FROM materiales ORDER BY codigo").fetchall()
        materiales = []
        for row in rows:
            material = dict(row)
            material["almacenes"] = [
                r[0]
                for r in conn.execute(
                    "SELECT almacen FROM materiales_almacenes WHERE codigo_material = ? ORDER BY almacen",
                    (material["codigo"],),
                ).fetchall()
            ]
            materiales.append(material)
    return materiales


def get_material(codigo: str, db_path: str | Path = DEFAULT_DB_PATH) -> dict | None:
    codigo = normalize_code(codigo)
    with connect(db_path) as conn:
        row = conn.execute("SELECT * FROM materiales WHERE codigo = ?", (codigo,)).fetchone()
        if row is None:
            return None
        material = dict(row)
        material["almacenes"] = [
            r[0]
            for r in conn.execute(
                "SELECT almacen FROM materiales_almacenes WHERE codigo_material = ? ORDER BY almacen",
                (codigo,),
            ).fetchall()
        ]
    return material


def save_material(
    codigo: str,
    descripcion: str,
    proveedor: str,
    ob_value: str,
    multiplo: int,
    maximo: int,
    bloqueado: bool,
    almacenes: list[str],
    db_path: str | Path = DEFAULT_DB_PATH,
) -> list[str]:
    codigo = normalize_code(codigo)
    almacenes = sorted({normalize_code(a) for a in almacenes if normalize_code(a)})
    errores = validate_material(codigo, descripcion, proveedor, multiplo, maximo, almacenes)
    if errores:
        return errores
    with connect(db_path) as conn:
        existentes = {
            r[0] for r in conn.execute("SELECT codigo FROM direcciones").fetchall()
        }
        desconocidos = [a for a in almacenes if a not in existentes]
        if desconocidos:
            return [f"Almacenes no existentes: {', '.join(desconocidos)}."]
        conn.execute(
            """
            INSERT INTO materiales
                (codigo, descripcion, proveedor, ob_value, multiplo, maximo, bloqueado)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(codigo) DO UPDATE SET
                descripcion = excluded.descripcion,
                proveedor = excluded.proveedor,
                ob_value = excluded.ob_value,
                multiplo = excluded.multiplo,
                maximo = excluded.maximo,
                bloqueado = excluded.bloqueado
            """,
            (
                codigo,
                descripcion.strip(),
                proveedor.strip(),
                ob_value.strip(),
                int(multiplo),
                int(maximo),
                int(bloqueado),
            ),
        )
        conn.execute("DELETE FROM materiales_almacenes WHERE codigo_material = ?", (codigo,))
        conn.executemany(
            "INSERT INTO materiales_almacenes (codigo_material, almacen) VALUES (?, ?)",
            [(codigo, a) for a in almacenes],
        )
    return []


def delete_material(codigo: str, db_path: str | Path = DEFAULT_DB_PATH) -> None:
    with connect(db_path) as conn:
        conn.execute(
            "DELETE FROM materiales_almacenes WHERE codigo_material = ?",
            (normalize_code(codigo),),
        )
        conn.execute("DELETE FROM materiales WHERE codigo = ?", (normalize_code(codigo),))


def get_disclaimer(db_path: str | Path = DEFAULT_DB_PATH) -> str:
    with connect(db_path) as conn:
        row = conn.execute(
            "SELECT texto FROM disclaimers ORDER BY id DESC LIMIT 1"
        ).fetchone()
    return row[0] if row else ""


def save_disclaimer(texto: str, db_path: str | Path = DEFAULT_DB_PATH) -> list[str]:
    texto = texto.strip()
    if not texto:
        return ["El texto del disclaimer no puede estar vacío."]
    with connect(db_path) as conn:
        row = conn.execute("SELECT id FROM disclaimers ORDER BY id DESC LIMIT 1").fetchone()
        if row:
            # Actualiza el vigente en vez de acumular una fila por guardado.
            conn.execute("UPDATE disclaimers SET texto = ? WHERE id = ?", (texto, row[0]))
        else:
            conn.execute("INSERT INTO disclaimers (texto) VALUES (?)", (texto,))
    return []


def crear_pedido(
    almacen: str,
    codigo_material: str,
    cantidad: int,
    db_path: str | Path = DEFAULT_DB_PATH,
) -> tuple[int | None, list[str]]:
    """Valida y registra un pedido. Devuelve (id, errores)."""
    almacen = normalize_code(almacen)
    material = get_material(codigo_material, db_path)
    if material is None:
        return None, ["Material inexistente."]
    if material["bloqueado"]:
        return None, ["Material bloqueado."]
    if almacen not in material["almacenes"]:
        return None, ["Material no permitido para este almacén."]
    errores = validate_cantidad(int(cantidad), int(material["multiplo"]), int(material["maximo"]))
    if errores:
        return None, errores
    fecha = datetime.now(timezone.utc).isoformat(timespec="seconds")
    with connect(db_path) as conn:
        cur = conn.execute(
            """
            INSERT INTO pedidos
                (fecha, almacen, codigo_material, descripcion, proveedor, ob_value, cantidad)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (
                fecha,
                almacen,
                material["codigo"],
                material["descripcion"],
                material["proveedor"],
                material["ob_value"],
                int(cantidad),
            ),
        )
        return int(cur.lastrowid), []


def list_pedidos(db_path: str | Path = DEFAULT_DB_PATH, limit: int = 200) -> list[dict]:
    with connect(db_path) as conn:
        rows = conn.execute(
            "SELECT * FROM pedidos ORDER BY id DESC LIMIT ?", (int(limit),)
        ).fetchall()
    return [dict(r) for r in rows]
