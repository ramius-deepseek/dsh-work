"""Allow ``python -m kiwoom_autotrade``."""

from .cli import main

if __name__ == "__main__":
    raise SystemExit(main())
