import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from scripts import indexnow


class IndexNowTest(unittest.TestCase):
    def setUp(self):
        self.temp = TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.state = Path(self.temp.name) / "indexnow.json"
        self.origin = "https://sendchristmaspostcard.com"
        self.home = self.origin + "/"
        self.faq = self.origin + "/faq"
        self.pages = {self.home: self.html("Home"), self.faq: self.html("FAQ")}
        self.key = "a" * 32
        self.key_url = self.origin + "/" + self.key + ".txt"
        self.live_key = self.key
        self.batches = []

    def html(self, title, nonce="a", price="€5"):
        return (f'<html><head><title>{title}</title><meta name="description" content="Postcards"></head>'
                f'<body><script nonce="{nonce}">window.token="{nonce}"</script>'
                f'<main><a href="/pricing">{price}</a></main></body></html>')

    def request(self, url, payload=None):
        if url == self.key_url:
            return self.live_key
        if url == self.origin + "/sitemap.xml":
            locations = "".join(f'<url><loc>{page}</loc><xhtml:link href="https://elsewhere.test/"/></url>'
                                for page in self.pages)
            return ('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" '
                    'xmlns:xhtml="http://www.w3.org/1999/xhtml">' + locations + '</urlset>')
        if url == "https://api.indexnow.org/indexnow":
            self.assertEqual(payload["host"], "sendchristmaspostcard.com")
            self.assertEqual(payload["key"], self.key)
            self.batches.append(payload["urlList"])
            return 202
        return self.pages[url]

    def sync(self):
        with patch.object(indexnow, "request", side_effect=self.request):
            indexnow.sync(self.key, self.state)

    def test_submits_initial_changed_new_and_removed_urls_and_skips_identical_deploys(self):
        self.sync()
        self.pages[self.home] = self.html("Home", nonce="b")
        self.sync()
        self.assertEqual(self.batches, [[self.home, self.faq]])

        del self.pages[self.faq]
        self.pages[self.home] = self.html("New home")
        self.pages[self.origin + "/pricing"] = self.html("Pricing")
        self.sync()
        self.assertCountEqual(self.batches[1], [self.home, self.origin + "/pricing", self.faq])
        self.pages[self.home] = self.html("New home", price="€6")
        self.sync()
        self.assertEqual(self.batches[2], [self.home])

    def test_failure_leaves_last_successful_batch_intact_for_retry(self):
        self.sync()
        previous = json.loads(self.state.read_text())
        self.pages[self.home] = self.html("New home")
        def unavailable(url, payload=None):
            if payload is not None:
                raise RuntimeError("429")
            return self.request(url)
        with patch.object(indexnow, "request", side_effect=unavailable), self.assertRaises(RuntimeError):
            indexnow.sync(self.key, self.state)
        self.assertEqual(json.loads(self.state.read_text()), previous)
        self.sync()
        self.assertEqual(self.batches[-1], [self.home])

    def test_refuses_unpublished_key_empty_sitemap_and_preview_urls(self):
        self.live_key = "wrong"
        with self.assertRaises(ValueError):
            self.sync()
        self.live_key = self.key
        self.pages.clear()
        with self.assertRaises(ValueError):
            self.sync()
        self.pages["https://preview.example.org/page"] = self.html("Preview")
        with self.assertRaises(ValueError):
            self.sync()
        self.assertFalse(self.batches)
        self.assertFalse(self.state.exists())
