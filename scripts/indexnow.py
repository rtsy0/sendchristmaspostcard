"""Notify IndexNow after a production release. Retry with: python3 scripts/indexnow.py"""

import fcntl
import hashlib
from html.parser import HTMLParser
import json
from pathlib import Path
import subprocess
import sys
from urllib.request import Request, urlopen
import xml.etree.ElementTree as ET

HOST = "sendchristmaspostcard.com"
ORIGIN = "https://" + HOST
ENDPOINT = "https://api.indexnow.org/indexnow"
KEY_FILE = Path(__file__).resolve().parents[1] / "public" / "ce2c95499f8344698156d6acf8e00255.txt"


class SearchContent(HTMLParser):
    """Fingerprint search-visible copy, links and metadata without build IDs or CSP nonces."""

    def __init__(self):
        super().__init__()
        self.parts = []
        self.skip = False
        self.has_main = False

    def handle_starttag(self, tag, attrs):
        values = dict(attrs)
        if tag in ("script", "style"):
            self.skip = values.get("type") != "application/ld+json"
        elif tag == "main":
            self.has_main = True
        elif tag == "meta" and values.get("name") in ("description", "robots"):
            self.parts.append((values["name"], values.get("content")))
        elif tag == "a":
            self.parts.append((tag, values.get("href")))
        elif tag == "img":
            self.parts.append((tag, values.get("alt"), values.get("src")))
        elif tag == "link" and values.get("rel") in ("canonical", "alternate"):
            self.parts.append((values.get("rel"), values.get("hreflang"), values.get("href")))

    def handle_endtag(self, tag):
        if tag in ("script", "style"):
            self.skip = False

    def handle_data(self, data):
        words = " ".join(data.split())
        if words and not self.skip:
            self.parts.append(words)


def request(url, payload=None):
    if payload is None:
        req = Request(url, headers={"Accept": "text/html, application/xml, text/plain"})
    else:
        req = Request(url, data=json.dumps(payload).encode(),
                      headers={"Content-Type": "application/json; charset=utf-8"})
    with urlopen(req, timeout=20) as response:
        if response.geturl() != url:
            raise ValueError(f"{url} redirected to {response.geturl()}")
        if payload is not None and response.status in (200, 202):
            return response.status
        if payload is None and response.status == 200:
            return response.read().decode("utf-8")
        raise ValueError(f"{url} returned HTTP {response.status}")


def sync(key, state):
    key_url = f"{ORIGIN}/{key}.txt"
    if request(key_url).strip() != key:
        raise ValueError("the production IndexNow key does not match the deployed commit")

    sitemap = ET.fromstring(request(ORIGIN + "/sitemap.xml"))
    namespace = {"s": "http://www.sitemaps.org/schemas/sitemap/0.9"}
    urls = [loc.text or "" for loc in sitemap.findall("s:url/s:loc", namespace)]
    if not urls or any(not url.startswith(ORIGIN + "/") for url in urls):
        raise ValueError("expected canonical production URLs in sitemap.xml")

    previous = json.loads(state.read_text()) if state.exists() else {}
    current = {}
    for url in dict.fromkeys(urls):
        page = SearchContent()
        page.feed(request(url))
        page.close()
        if not page.has_main:
            raise ValueError(f"missing page content at {url}")
        current[url] = hashlib.sha256(json.dumps(page.parts).encode()).hexdigest()

    changed = [url for url, digest in current.items() if digest != previous.get(url)]
    changed.extend(url for url in previous if url not in current)
    if not changed:
        print("IndexNow: no changed URLs")
        return
    for start in range(0, len(changed), 10000):
        batch = changed[start:start + 10000]
        status = request(ENDPOINT, {"host": HOST, "key": key, "urlList": batch})
        print(f"IndexNow HTTP {status} ({len(batch)} URLs):", *batch)
        for url in batch:
            if url in current:
                previous[url] = current[url]
            else:
                del previous[url]
        pending = state.with_suffix(".tmp")
        pending.write_text(json.dumps(previous) + "\n")
        pending.replace(state)


if __name__ == "__main__":
    try:
        # Keep the last accepted snapshot across the deploy script's temporary worktrees.
        git_dir = subprocess.check_output(
            ["git", "rev-parse", "--path-format=absolute", "--git-common-dir"], text=True).strip()
        state = Path(git_dir) / "indexnow.json"
        with state.with_suffix(".lock").open("a") as lock:
            fcntl.flock(lock, fcntl.LOCK_EX)
            key = KEY_FILE.read_text().strip()
            if key != KEY_FILE.stem:
                raise ValueError("IndexNow key file must contain its filename stem")
            sync(key, state)
    except (OSError, ValueError, ET.ParseError, subprocess.CalledProcessError) as error:
        sys.exit(f"IndexNow failed: {error}")
