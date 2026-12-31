#!/usr/bin/env python3
"""Mock the pinned GitHub Pages tar projection and adversarial release receipts."""
from io import BytesIO
import contextlib
import importlib.util
import json
from pathlib import Path
import tarfile
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location("engineering_release", ROOT / "tools/check-engineering-release.py")
release = importlib.util.module_from_spec(spec)
spec.loader.exec_module(release)

SHA = "a" * 40


class ReleaseArtifactTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.files = release.directory_files(ROOT / "dist-engineering")
        cls.files.pop(release.RECEIPT, None)
        cls.stats = release.verify_site(cls.files, legacy_dir=ROOT / "dist")
        cls.receipt = release.expected_receipt(cls.files, SHA, cls.stats)

    def tar(self, directory, files, receipt=None, duplicate=False, extra=None):
        p = Path(directory) / "artifact.tar"
        with tarfile.open(p, "w") as tar:
            def put(name, value):
                entry = tarfile.TarInfo("./" + name)
                entry.size = len(value)
                tar.addfile(entry, BytesIO(value))
            for name, data in files.items():
                put(name, data)
            if receipt is not None:
                raw = json.dumps(receipt).encode()
                put(release.RECEIPT, raw)
                if duplicate:
                    put(release.RECEIPT, raw)
            if extra:
                put(extra, b"unexpected")
        return p

    def validate(self, *, files=None, receipt=None, sha=SHA, duplicate=False, extra=None):
        with tempfile.TemporaryDirectory() as tmp, contextlib.redirect_stdout(BytesIOText()):
            artifact = self.tar(tmp, self.files if files is None else files, receipt, duplicate, extra)
            return release.verify_archive(artifact, sha)

    def test_exact_candidate(self):
        self.assertEqual(self.validate(receipt=self.receipt), self.receipt)

    def test_old_distribution_without_marker(self):
        with self.assertRaisesRegex(ValueError, "receipt absent"):
            self.validate(files={"index.html": b"<h1>old legacy</h1>"})

    def test_wrong_kind_sha_and_digest(self):
        for key, value in (("artifactKind", "legacy"), ("sourceSha", "b" * 40), ("contentSha256", "b" * 64)):
            with self.subTest(key=key), self.assertRaisesRegex(ValueError, "receipt .* mismatch"):
                self.validate(receipt={**self.receipt, key: value})
        with self.assertRaisesRegex(ValueError, "receipt .* mismatch"):
            self.validate(receipt=self.receipt, sha="b"*40)

    def test_tamper_ordinary_asset(self):
        with self.assertRaisesRegex(ValueError, "receipt .* mismatch"):
            self.validate(files={**self.files, "favicon.png": b"altered"}, receipt=self.receipt)

    def test_reject_application_prefix_preview_and_hidden(self):
        for name in ("Information-Retrieval-Tool/index.html",
                     "Linear-Gragh-Explorer/callback/index.html", "__lab-preview/fk/index.html",
                     "notes-assets/.obsidian-notes-sync-manifest.json", "foo/../../outside"):
            with self.subTest(name=name), self.assertRaises(ValueError):
                self.validate(receipt=self.receipt, extra=name)

    def test_reject_duplicate_receipt(self):
        with self.assertRaisesRegex(ValueError, "duplicate member"):
            self.validate(receipt=self.receipt, duplicate=True)

    def test_missing_preserved_image_and_handoff(self):
        for name in (next(p for p in self.files if p.startswith("notes/figures/") and p.endswith(".png")),
                     "notes/openvla-reading-template/index.html"):
            with self.subTest(name=name), self.assertRaisesRegex(ValueError, "missing preserved"):
                self.validate(files={k:v for k,v in self.files.items() if k != name}, receipt=self.receipt)

    def test_wrong_canonical_or_og_is_blocked(self):
        key = "lab/index.html"
        for original, replacement in ((b'href="https://horacech.github.io/lab/"',b'href="https://horacech.github.io/"'),
                                      (b'property="og:image"',b'property="unused"')):
            with self.subTest(original=original), self.assertRaisesRegex(ValueError, "Engineering (canonical|OG)"):
                self.validate(files={**self.files,key:self.files[key].replace(original,replacement)},
                              receipt=self.receipt)

    def test_retirement_requires_explicit_notice(self):
        key = "notes/openvla-reading-template/index.html"
        changed = self.files[key].replace(b'intentionally retired',b'moved')
        with self.assertRaisesRegex(ValueError, "retirement must be explicit"):
            self.validate(files={**self.files,key:changed}, receipt=self.receipt)

    def test_handoff_has_explicit_native_link(self):
        key = "about/index.html"
        changed = self.files[key].replace(b'href="https://horacech.com/about/"', b'href="#"')
        with self.assertRaisesRegex(ValueError, "explicit and non-indexed"):
            self.validate(files={**self.files,key:changed}, receipt=self.receipt)


class BytesIOText:
    def write(self, _):
        pass


if __name__ == "__main__":
    unittest.main(verbosity=2)
