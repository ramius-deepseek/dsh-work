#!/usr/bin/env python3
"""A simple command-line TODO application with JSON file persistence.

Items are stored in a JSON file (``~/.todo.json`` by default) so they survive
between runs.  The storage location can be changed with ``--file`` or the
``TODO_FILE`` environment variable.

Examples::

    ./todo.py add Buy milk
    ./todo.py list
    ./todo.py done 1
    ./todo.py delete 1
"""

import argparse
import json
import os
import sys
import tempfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

DEFAULT_FILE = "~/.todo.json"


class TodoError(Exception):
    """A user-facing error, reported without a traceback."""


def utc_now() -> str:
    """Return the current UTC time as an ISO-8601 string."""
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def resolve_path(path: str | None) -> Path:
    """Resolve the store path from an argument, the environment or the default."""
    raw = path or os.environ.get("TODO_FILE") or DEFAULT_FILE
    return Path(raw).expanduser()


def _empty_store() -> dict[str, Any]:
    return {"next_id": 1, "items": []}


def load_store(path: Path) -> dict[str, Any]:
    """Load the store from *path*, returning an empty store when it is missing."""
    if not path.exists():
        return _empty_store()
    try:
        with path.open(encoding="utf-8") as handle:
            data = json.load(handle)
    except json.JSONDecodeError as exc:
        raise TodoError(f"{path} is not valid JSON: {exc}") from exc
    except OSError as exc:
        raise TodoError(f"cannot read {path}: {exc}") from exc

    if not isinstance(data, dict) or not isinstance(data.get("items"), list):
        raise TodoError(f"{path} does not contain a TODO store")

    items = data["items"]
    for item in items:
        if (
            not isinstance(item, dict)
            or not isinstance(item.get("id"), int)
            or not isinstance(item.get("text"), str)
            or not isinstance(item.get("done"), bool)
        ):
            raise TodoError(f"{path} contains an invalid item")

    next_id = data.get("next_id")
    if not isinstance(next_id, int) or next_id < 1:
        next_id = max((item["id"] for item in items), default=0) + 1
    data["next_id"] = max(next_id, max((item["id"] for item in items), default=0) + 1)
    return data


def save_store(path: Path, data: dict[str, Any]) -> None:
    """Write *data* to *path* atomically."""
    try:
        path.parent.mkdir(parents=True, exist_ok=True)
        fd, tmp_name = tempfile.mkstemp(
            dir=path.parent, prefix=f".{path.name}.", suffix=".tmp"
        )
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as handle:
                json.dump(data, handle, ensure_ascii=False, indent=2)
                handle.write("\n")
            os.replace(tmp_name, path)
        except BaseException:
            try:
                os.unlink(tmp_name)
            except OSError:
                pass
            raise
    except OSError as exc:
        raise TodoError(f"cannot write {path}: {exc}") from exc


def add_item(data: dict[str, Any], text: str) -> dict[str, Any]:
    """Append a new item and return it."""
    text = text.strip()
    if not text:
        raise TodoError("the TODO text cannot be empty")
    item = {
        "id": data["next_id"],
        "text": text,
        "done": False,
        "created_at": utc_now(),
        "completed_at": None,
    }
    data["next_id"] += 1
    data["items"].append(item)
    return item


def find_item(data: dict[str, Any], item_id: int) -> dict[str, Any]:
    """Return the item with *item_id* or raise a :class:`TodoError`."""
    for item in data["items"]:
        if item["id"] == item_id:
            return item
    raise TodoError(f"no TODO with id {item_id}")


def mark_done(data: dict[str, Any], item_id: int) -> dict[str, Any]:
    """Mark an item as completed and return it."""
    item = find_item(data, item_id)
    if item["done"]:
        raise TodoError(f"TODO {item_id} is already done")
    item["done"] = True
    item["completed_at"] = utc_now()
    return item


def delete_item(data: dict[str, Any], item_id: int) -> dict[str, Any]:
    """Delete an item and return it."""
    item = find_item(data, item_id)
    data["items"] = [entry for entry in data["items"] if entry["id"] != item_id]
    return item


def clear_items(data: dict[str, Any], only_done: bool) -> int:
    """Remove items from the store and return how many were removed."""
    if only_done:
        kept = [item for item in data["items"] if not item["done"]]
    else:
        kept = []
    removed = len(data["items"]) - len(kept)
    data["items"] = kept
    return removed


def format_item(item: dict[str, Any]) -> str:
    """Format a single item as one output line."""
    mark = "x" if item["done"] else " "
    return f"{item['id']:>3}. [{mark}] {item['text']}"


def format_list(
    items: list[dict[str, Any]], empty_message: str = "No TODOs yet."
) -> str:
    """Format a list of items, including a summary line."""
    if not items:
        return empty_message
    lines = [format_item(item) for item in items]
    done = sum(1 for item in items if item["done"])
    lines.append("")
    lines.append(f"{len(items) - done} pending, {done} done")
    return "\n".join(lines)


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="todo",
        description="A simple command-line TODO application with file persistence.",
    )
    parser.add_argument(
        "--file",
        metavar="PATH",
        help=f"JSON file used to persist TODOs (default: {DEFAULT_FILE})",
    )
    subparsers = parser.add_subparsers(dest="command", required=True)

    add = subparsers.add_parser("add", help="add a new TODO")
    add.add_argument("text", nargs="+", help="TODO text")

    listing = subparsers.add_parser("list", help="list TODOs")
    listing.add_argument(
        "--pending", action="store_true", help="only show TODOs that are not done"
    )
    listing.add_argument("--done", action="store_true", help="only show completed TODOs")

    done = subparsers.add_parser("done", help="mark a TODO as completed")
    done.add_argument("id", type=int, metavar="ID")

    delete = subparsers.add_parser("delete", help="delete a TODO")
    delete.add_argument("id", type=int, metavar="ID")

    clear = subparsers.add_parser("clear", help="remove TODOs")
    clear.add_argument(
        "--done", action="store_true", help="only remove TODOs that are completed"
    )
    return parser


def run(args: argparse.Namespace, path: Path) -> str:
    """Execute *args* against the store at *path* and return the output text."""
    data = load_store(path)

    if args.command == "add":
        item = add_item(data, " ".join(args.text))
        save_store(path, data)
        return f"Added TODO {item['id']}: {item['text']}"

    if args.command == "list":
        items = data["items"]
        filtered = args.pending or args.done
        if args.pending:
            items = [item for item in items if not item["done"]]
        if args.done:
            items = [item for item in items if item["done"]]
        empty = "No matching TODOs." if filtered else "No TODOs yet."
        return format_list(items, empty)

    if args.command == "done":
        item = mark_done(data, args.id)
        save_store(path, data)
        return f"Completed TODO {item['id']}: {item['text']}"

    if args.command == "delete":
        item = delete_item(data, args.id)
        save_store(path, data)
        return f"Deleted TODO {item['id']}: {item['text']}"

    if args.command == "clear":
        removed = clear_items(data, args.done)
        save_store(path, data)
        return f"Removed {removed} TODO(s)"

    raise TodoError(f"unknown command: {args.command}")


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    try:
        print(run(args, resolve_path(args.file)))
    except TodoError as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
