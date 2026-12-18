"""Fury Birds — Streamlit entry point.

Deploy this file on Streamlit Community Cloud (main file path: ``streamlit_app.py``).
The game in ``project-1/`` is pure HTML/CSS/JS, so this script inlines the
stylesheet and all scripts into one self-contained document and renders it with
``st.components.v1.html``. No Node build step and no separate static file server
are required.
"""

from __future__ import annotations

import re
from pathlib import Path

import streamlit as st
import streamlit.components.v1 as components

HERE = Path(__file__).resolve().parent

# Fallback height if the parent-page CSS below is not applied for any reason.
DEFAULT_HEIGHT = 820

PAGE_CSS = """
<style>
  /* Hide Streamlit chrome so the game is the whole page. */
  header[data-testid="stHeader"],
  [data-testid="stToolbar"],
  [data-testid="stDecoration"],
  [data-testid="stStatusWidget"],
  #MainMenu,
  footer {
    display: none !important;
    height: 0 !important;
  }

  .stApp {
    background:
      radial-gradient(circle at 20% 10%, rgba(78, 144, 255, 0.22), transparent 45%),
      radial-gradient(circle at 85% 90%, rgba(255, 160, 60, 0.16), transparent 50%),
      linear-gradient(160deg, #08111f 0%, #0d1d33 55%, #081422 100%) !important;
  }

  .block-container {
    padding: 0 !important;
    max-width: 100% !important;
  }

  [data-testid="stVerticalBlock"] {
    gap: 0 !important;
  }

  /* The Streamlit component iframe fills the viewport height, so the game's
     16:9 frame scales to fit both desktop and laptop screens. */
  iframe[data-testid="stIFrame"],
  iframe[title="st.iframe"] {
    display: block !important;
    width: 100% !important;
    height: min(96vh, 1080px) !important;
    border: 0 !important;
    border-radius: 0 !important;
    box-shadow: none !important;
  }
</style>
"""


def find_game_dir(base: Path = HERE) -> Path:
    """Return the folder that contains ``index.html``.

    Works when this file sits at the repository root (Streamlit Cloud default)
    and when it is moved next to ``index.html`` inside ``project-1/``.
    """
    for candidate in (base / "project-1", base):
        if (candidate / "index.html").is_file():
            return candidate
    raise FileNotFoundError(
        "게임 파일(project-1/index.html)을 찾을 수 없습니다. "
        "streamlit_app.py를 저장소 루트 또는 project-1 폴더에 두고 실행해 주세요."
    )


def bundle_game(game_dir: Path) -> str:
    """Inline every stylesheet and script referenced by index.html.

    The result has no external requests, so it works inside Streamlit's
    component iframe on Community Cloud without static file serving.
    """
    doc = (game_dir / "index.html").read_text(encoding="utf-8")

    def inline_css(match: re.Match[str]) -> str:
        css = (game_dir / match.group(1)).read_text(encoding="utf-8")
        return "<style>\n" + css.replace("</style", "<\\/style") + "\n</style>"

    def inline_js(match: re.Match[str]) -> str:
        js = (game_dir / match.group(1)).read_text(encoding="utf-8")
        return "<script>\n" + js.replace("</script", "<\\/script") + "\n</script>"

    doc = re.sub(
        r'<link\s+rel="stylesheet"\s+href="([^"]+)"\s*/?>',
        inline_css,
        doc,
    )
    doc = re.sub(
        r'<script\s+src="([^"]+)"\s*>\s*</script>',
        inline_js,
        doc,
    )

    if re.search(r'<link[^>]+rel="stylesheet"', doc) or re.search(r'<script[^>]+src=', doc):
        raise RuntimeError("게임 자산(CSS/JS)을 모두 인라인하지 못했습니다.")

    return doc


def main() -> None:
    st.set_page_config(
        page_title="Fury Birds — 분노의 새들",
        page_icon="🐤",
        layout="wide",
        initial_sidebar_state="collapsed",
    )
    st.markdown(PAGE_CSS, unsafe_allow_html=True)

    try:
        game_dir = find_game_dir()
        game_html = bundle_game(game_dir)
    except (FileNotFoundError, RuntimeError, OSError) as exc:
        st.error(f"게임을 불러오지 못했습니다: {exc}")
        st.stop()
        return

    components.html(game_html, height=DEFAULT_HEIGHT, scrolling=False)


if __name__ == "__main__":
    main()
