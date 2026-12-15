import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))
import toys_host as th


class ToysHostTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        hello = self.root / "hello"
        (hello / "assets").mkdir(parents=True)
        (hello / "index.html").write_text("<h1>hello</h1>")
        (hello / "assets" / "app.js").write_text("console.log(1)")
        (hello / "toy.json").write_text(json.dumps(
            {"title": "hello toy", "description": "first",
             "created": "2026-12-15"}))
        (self.root / "Bad_Name").mkdir()

    def tearDown(self):
        self.tmp.cleanup()

    def test_ask_approves_real_toy_and_base(self):
        self.assertTrue(th.ask_ok(self.root, "hello.toys.casuconsulto.click"))
        self.assertTrue(th.ask_ok(self.root, "toys.casuconsulto.click"))

    def test_ask_refuses_unknown_reserved_and_nested(self):
        self.assertFalse(th.ask_ok(self.root, "nope.toys.casuconsulto.click"))
        self.assertFalse(th.ask_ok(self.root, "api.toys.casuconsulto.click"))
        self.assertFalse(th.ask_ok(
            self.root, "a.hello.toys.casuconsulto.click"))
        self.assertFalse(th.ask_ok(self.root, "hello.casuconsulto.click"))
        self.assertFalse(th.ask_ok(self.root, ""))

    def test_list_toys_reads_meta_and_skips_invalid(self):
        toys = th.list_toys(self.root)
        self.assertEqual([t["name"] for t in toys], ["hello"])
        self.assertEqual(toys[0]["title"], "hello toy")
        self.assertEqual(toys[0]["url"],
                         "https://hello.toys.casuconsulto.click/")
        self.assertEqual(toys[0]["files"], 3)

    def test_resolve_file_index_asset_and_spa_fallback(self):
        self.assertEqual(th.resolve_file(self.root, "hello", "/").name,
                         "index.html")
        self.assertEqual(
            th.resolve_file(self.root, "hello", "/assets/app.js").name,
            "app.js")
        self.assertEqual(
            th.resolve_file(self.root, "hello", "/some/route").name,
            "index.html")

    def test_resolve_file_refuses_traversal_and_missing_assets(self):
        self.assertIsNone(
            th.resolve_file(self.root, "hello", "/../toy.json"))
        self.assertIsNone(
            th.resolve_file(self.root, "hello", "/missing.png"))
        self.assertIsNone(th.resolve_file(self.root, "nope", "/"))

    def test_directory_page_links_toys(self):
        page = th.directory_page(th.list_toys(self.root))
        self.assertIn("https://hello.toys.casuconsulto.click/", page)
        self.assertIn("hello toy", page)


if __name__ == "__main__":
    unittest.main()
