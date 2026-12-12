"""Fetch example.com and print its title and first paragraph.

Requires the ``requests`` and ``beautifulsoup4`` packages:

    pip install requests beautifulsoup4
"""

import re
import sys

import requests
from bs4 import BeautifulSoup

URL = "https://example.com"


def clean_text(text: str) -> str:
    """Collapse whitespace and remove spaces before punctuation."""
    return re.sub(r"\s+([.,;:!?])", r"\1", " ".join(text.split()))


def fetch_html(url: str = URL, timeout: float = 10.0) -> str:
    """Return the HTML body at *url*."""
    response = requests.get(url, timeout=timeout)
    response.raise_for_status()
    return response.text


def parse_title_and_first_paragraph(html: str) -> tuple[str | None, str | None]:
    """Return the page title and the first non-empty paragraph text."""
    soup = BeautifulSoup(html, "html.parser")

    title = clean_text(soup.title.get_text(" ", strip=True)) if soup.title else None

    first_paragraph = None
    for paragraph in soup.find_all("p"):
        text = clean_text(paragraph.get_text(" ", strip=True))
        if text:
            first_paragraph = text
            break

    return title, first_paragraph


def main() -> int:
    try:
        html = fetch_html()
    except requests.RequestException as exc:
        print(f"Failed to fetch {URL}: {exc}", file=sys.stderr)
        return 1

    title, first_paragraph = parse_title_and_first_paragraph(html)
    print(f"Title: {title}")
    print(f"First paragraph: {first_paragraph}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
