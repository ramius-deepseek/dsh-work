#!/usr/bin/env python3
"""Tests for the TODO command-line application."""

import io
import json
import tempfile
import unittest
from contextlib import redirect_stderr, redirect_stdout
from pathlib import Path

import todo


class TodoCliTest(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self._tmp.cleanup)
        self.path = Path(self._tmp.name) / "todos.json"

    def run_cli(self, *args):
        """Run the CLI and return (exit code, stdout, stderr)."""
        out, err = io.StringIO(), io.StringIO()
        with redirect_stdout(out), redirect_stderr(err):
            code = todo.main(["--file", str(self.path), *args])
        return code, out.getvalue(), err.getvalue()

    def stored(self):
        return json.loads(self.path.read_text(encoding="utf-8"))

    def test_add_persists_item(self):
        code, out, _ = self.run_cli("add", "Buy", "milk")
        self.assertEqual(code, 0)
        self.assertIn("Added TODO 1: Buy milk", out)
        data = self.stored()
        self.assertEqual(data["next_id"], 2)
        self.assertEqual(len(data["items"]), 1)
        self.assertFalse(data["items"][0]["done"])
        self.assertIsNone(data["items"][0]["completed_at"])

    def test_list_shows_items_and_summary(self):
        self.run_cli("add", "one")
        self.run_cli("add", "two")
        self.run_cli("done", "1")
        code, out, _ = self.run_cli("list")
        self.assertEqual(code, 0)
        self.assertIn("  1. [x] one", out)
        self.assertIn("  2. [ ] two", out)
        self.assertIn("1 pending, 1 done", out)

    def test_list_filters(self):
        self.run_cli("add", "one")
        self.run_cli("add", "two")
        self.run_cli("done", "1")
        _, pending, _ = self.run_cli("list", "--pending")
        self.assertNotIn("[x] one", pending)
        self.assertIn("[ ] two", pending)
        _, done, _ = self.run_cli("list", "--done")
        self.assertIn("[x] one", done)
        self.assertNotIn("[ ] two", done)

    def test_done_marks_and_persists(self):
        self.run_cli("add", "one")
        code, out, _ = self.run_cli("done", "1")
        self.assertEqual(code, 0)
        self.assertIn("Completed TODO 1: one", out)
        item = self.stored()["items"][0]
        self.assertTrue(item["done"])
        self.assertIsNotNone(item["completed_at"])

    def test_done_twice_is_an_error(self):
        self.run_cli("add", "one")
        self.run_cli("done", "1")
        code, _, err = self.run_cli("done", "1")
        self.assertEqual(code, 1)
        self.assertIn("already done", err)

    def test_unknown_id_is_an_error(self):
        code, _, err = self.run_cli("done", "42")
        self.assertEqual(code, 1)
        self.assertIn("no TODO with id 42", err)

    def test_delete_removes_item(self):
        self.run_cli("add", "one")
        code, out, _ = self.run_cli("delete", "1")
        self.assertEqual(code, 0)
        self.assertIn("Deleted TODO 1: one", out)
        self.assertEqual(self.stored()["items"], [])

    def test_clear_only_done(self):
        self.run_cli("add", "one")
        self.run_cli("add", "two")
        self.run_cli("done", "1")
        code, out, _ = self.run_cli("clear", "--done")
        self.assertEqual(code, 0)
        self.assertIn("Removed 1 TODO(s)", out)
        self.assertEqual([item["text"] for item in self.stored()["items"]], ["two"])

    def test_clear_all(self):
        self.run_cli("add", "one")
        self.run_cli("add", "two")
        self.run_cli("clear")
        self.assertEqual(self.stored()["items"], [])

    def test_empty_text_is_an_error(self):
        code, _, err = self.run_cli("add", "   ")
        self.assertEqual(code, 1)
        self.assertIn("cannot be empty", err)

    def test_invalid_json_is_reported(self):
        self.path.write_text("{not json", encoding="utf-8")
        code, _, err = self.run_cli("list")
        self.assertEqual(code, 1)
        self.assertIn("not valid JSON", err)

    def test_invalid_item_is_reported(self):
        self.path.write_text(
            json.dumps({"items": [{"id": 1, "text": "oops"}]}), encoding="utf-8"
        )
        code, _, err = self.run_cli("list")
        self.assertEqual(code, 1)
        self.assertIn("invalid item", err)

    def test_missing_store_is_empty(self):
        code, out, _ = self.run_cli("list")
        self.assertEqual(code, 0)
        self.assertIn("No TODOs yet.", out)

    def test_todo_file_environment_variable(self):
        env_path = Path(self._tmp.name) / "env.json"
        old = todo.os.environ.get("TODO_FILE")
        todo.os.environ["TODO_FILE"] = str(env_path)
        try:
            out = io.StringIO()
            with redirect_stdout(out):
                todo.main(["add", "from env"])
        finally:
            if old is None:
                del todo.os.environ["TODO_FILE"]
            else:
                todo.os.environ["TODO_FILE"] = old
        self.assertTrue(env_path.exists())
        self.assertIn("from env", env_path.read_text(encoding="utf-8"))


if __name__ == "__main__":
    unittest.main()
