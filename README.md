# Petición de materiales

App en Streamlit para pedir materiales (tuberías y químicos) por almacén,
con panel de administración para materiales, almacenes y disclaimer.
Los pedidos confirmados quedan registrados y se pueden descargar en CSV
desde el panel de administración, pestaña «Pedidos».

## Ejecutar en local

```bash
pip install -r requirements.txt
streamlit run app.py
```

## Configuración del administrador

Crea `.streamlit/secrets.toml` (no lo subas al repositorio):

```toml
[admin]
user = "tu_usuario"
password = "tu_contrasena"
```

En Streamlit Cloud, pega lo mismo en **Settings → Secrets**.

## Base de datos

Por defecto usa un SQLite local, `config.db`. Puedes cambiar la ruta con
la variable de entorno `PEDIDOS_DB_PATH`.

Ojo: en Streamlit Cloud el disco es efímero, así que `config.db` puede
perderse al reiniciar la app. Para uso real conviene una base de datos
persistente externa. Mientras tanto, descarga de vez en cuando los CSV de
materiales y pedidos desde el panel de administración como copia.

## Primer uso

1. Entra en **Admin** y crea primero los almacenes (código de 4 dígitos).
2. Da de alta los materiales y marca en qué almacenes están permitidos.
3. Ajusta el disclaimer si lo necesitas.
4. En **App**, el usuario elige almacén, introduce el código de material,
   la cantidad y confirma el pedido.

## Tests

```bash
python -m unittest discover -s tests
```

La lógica de datos y validación está en `core.py`, separada de la interfaz
de Streamlit (`app.py`), para poder probarla sin levantar la app.
