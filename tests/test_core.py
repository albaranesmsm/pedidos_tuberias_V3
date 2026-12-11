import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import core


class CoreTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.db = str(Path(self.tmp.name) / "test.db")
        core.init_db(self.db)

    def tearDown(self):
        self.tmp.cleanup()

    def _material(self, **overrides):
        datos = dict(
            codigo=" abc123 ",
            descripcion="Tubo de ejemplo",
            proveedor="Proveedor SA",
            ob_value="OB-1",
            multiplo=5,
            maximo=50,
            bloqueado=False,
            almacenes=["1234"],
            db_path=self.db,
        )
        datos.update(overrides)
        return core.save_material(**datos)

    def test_direccion_requiere_4_digitos(self):
        self.assertTrue(core.save_direccion("ABCD", "Almacén", self.db))
        self.assertTrue(core.save_direccion("123", "Almacén", self.db))
        self.assertEqual(core.save_direccion("1234", "Almacén central", self.db), [])

    def test_material_normaliza_codigo_y_exige_almacen(self):
        core.save_direccion("1234", "Almacén central", self.db)
        self.assertTrue(self._material(almacenes=[]))
        self.assertEqual(self._material(), [])
        material = core.get_material(" abc123 ", self.db)
        self.assertEqual(material["codigo"], "ABC123")
        self.assertEqual(material["almacenes"], ["1234"])

    def test_material_rechaza_maximo_menor_que_multiplo(self):
        core.save_direccion("1234", "Almacén central", self.db)
        self.assertTrue(self._material(multiplo=10, maximo=5))

    def test_pedido_se_registra_y_valida(self):
        core.save_direccion("1234", "Almacén central", self.db)
        core.save_direccion("5678", "Otro almacén", self.db)
        self._material()

        pedido_id, errores = core.crear_pedido("1234", "ABC123", 15, self.db)
        self.assertEqual(errores, [])
        self.assertIsNotNone(pedido_id)
        self.assertEqual(len(core.list_pedidos(self.db)), 1)

        # Cantidad no múltiplo, exceso y almacén no permitido.
        self.assertTrue(core.crear_pedido("1234", "ABC123", 12, self.db)[1])
        self.assertTrue(core.crear_pedido("1234", "ABC123", 55, self.db)[1])
        self.assertTrue(core.crear_pedido("5678", "ABC123", 10, self.db)[1])
        self.assertEqual(len(core.list_pedidos(self.db)), 1)

    def test_material_bloqueado_no_se_puede_pedir(self):
        core.save_direccion("1234", "Almacén central", self.db)
        self._material(bloqueado=True)
        self.assertTrue(core.crear_pedido("1234", "ABC123", 10, self.db)[1])

    def test_disclaimer_se_actualiza_sin_acumular(self):
        core.save_disclaimer("Texto uno", self.db)
        core.save_disclaimer("Texto dos", self.db)
        self.assertEqual(core.get_disclaimer(self.db), "Texto dos")
        with core.connect(self.db) as conn:
            total = conn.execute("SELECT COUNT(*) FROM disclaimers").fetchone()[0]
        self.assertEqual(total, 1)

    def test_borrar_material_limpia_relaciones(self):
        core.save_direccion("1234", "Almacén central", self.db)
        self._material()
        core.delete_material("ABC123", self.db)
        self.assertIsNone(core.get_material("ABC123", self.db))
        with core.connect(self.db) as conn:
            total = conn.execute(
                "SELECT COUNT(*) FROM materiales_almacenes"
            ).fetchone()[0]
        self.assertEqual(total, 0)


if __name__ == "__main__":
    unittest.main()
