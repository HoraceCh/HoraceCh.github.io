#!/usr/bin/env python3
"""Attest the Engineering Lab static candidate without rebuilding during release."""
from __future__ import annotations

import argparse
import csv
import hashlib
import json
import re
import tarfile
from html.parser import HTMLParser
from pathlib import Path, PurePosixPath
from urllib.parse import unquote, urlsplit
from xml.etree import ElementTree

REPO = Path(__file__).resolve().parents[1]
ROOT = REPO / "dist-engineering"
RECEIPT = "engineering-release.json"
KIND = "engineering-lab-static-v1"
ORIGIN = "https://horacech.github.io"
EXPECTED_HIDDEN = {".gitkeep", "notes-assets/.obsidian-notes-sync-manifest.json"}
EXCLUDED_PREFIXES = ("Information-Retrieval-Tool", "Linear-Gragh-Explorer", "__lab-preview")
DEST_ORIGINS = {"https://horacech.com", "https://blog.horacech.com"}


def require(condition, detail):
    if not condition:
        raise ValueError(detail)


def safe_path(name):
    require("\\" not in name and not name.startswith("/"), f"unsafe archive path: {name}")
    parts = PurePosixPath(name).parts
    require(parts and ".." not in parts, f"unsafe archive path: {name}")
    normalized = "/".join(parts)
    require(not any(part.startswith(".") for part in parts), f"hidden publication path: {normalized}")
    require(parts[0] not in EXCLUDED_PREFIXES, f"unexpected application or preview path: {normalized}")
    require(parts[0] not in {"src", "node_modules", "engineering", "dist", "dist-engineering"},
            f"source/build path accidentally published: {normalized}")
    return normalized


def directory_files(root):
    result = {}
    for entry in root.rglob("*"):
        relative = entry.relative_to(root).as_posix()
        require(not entry.is_symlink(), f"symlink in candidate: {relative}")
        if entry.is_dir():
            require(not any(p.startswith(".") for p in entry.relative_to(root).parts),
                    f"unexpected hidden directory: {relative}")
            continue
        if relative in EXPECTED_HIDDEN:
            continue  # upload-pages-artifact v5 excludes hidden files by default.
        name = safe_path(relative)
        require(entry.is_file(), f"unsupported entry: {name}")
        result[name] = entry.read_bytes()
    return result


def tar_files(archive):
    result = {}
    seen = set()
    # Read bytes directly; never extract untrusted archive members onto disk.
    with tarfile.open(archive, "r:*") as tar:
        for member in tar:
            if member.name in {".", "./"}:
                require(member.isdir(), "archive root must be a directory")
                continue
            name = safe_path(member.name)
            require(name not in seen, f"duplicate member: {name}")
            seen.add(name)
            if member.isdir():
                continue
            require(member.isfile(), f"unsupported tar member: {name}")
            stream = tar.extractfile(member)
            require(stream is not None, f"missing tar member data: {name}")
            result[name] = stream.read()
    return result


class Page(HTMLParser):
    def __init__(self, content):
        super().__init__(convert_charrefs=True)
        self.links, self.ids, self.canonical, self.robots = set(), set(), [], []
        self.metadata, self.social = {}, {}
        self.scripts = []
        self.refresh = 0
        self.feed(content.decode("utf-8"))

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if attrs.get("id"):
            self.ids.add(attrs["id"])
        if tag == "a" and attrs.get("href"):
            self.links.add(attrs["href"])
        if tag == "link" and "canonical" in (attrs.get("rel") or "").split():
            self.canonical.append(attrs.get("href"))
        if tag == "meta" and attrs.get("name"):
            self.metadata[attrs["name"]] = attrs.get("content", "")
        if tag == "meta" and attrs.get("property"):
            self.social[attrs["property"]] = attrs.get("content", "")
        if tag == "meta" and (attrs.get("name") or "").lower() == "robots":
            self.robots.extend(re.split(r"[,\s]+", (attrs.get("content") or "").lower()))
        if tag == "meta" and (attrs.get("http-equiv") or "").lower() == "refresh":
            self.refresh += 1
        if tag == "script":
            self.scripts.append(attrs)


def route_file(route):
    stripped = unquote(route).lstrip("/")
    return (stripped + "index.html") if route.endswith("/") else stripped


def verify_site(files, *, legacy_dir=None):
    # The allowlist/anchor contract comes from the exact candidate checkout.
    with (REPO / "docs/engineering/routes.csv").open(encoding="utf-8-sig", newline="") as stream:
        rows = list(csv.DictReader(stream))
    entries = json.loads((REPO / "engineering/legacy.json").read_text(encoding="utf-8"))
    old_routes, old_assets = set(), set()
    for row in rows:
        if row["kind"] not in {"html", "asset"}:
            continue
        source = urlsplit(row["source"])
        require(f"{source.scheme}://{source.netloc}" == ORIGIN, f"unexpected source: {row['source']}")
        output = route_file(source.path)
        require(output in files, f"missing preserved {row['kind']}: {source.path}")
        target = old_routes if row["kind"] == "html" else old_assets
        require(output not in target, f"duplicate matrix path: {source.path}")
        target.add(output)

    mapped = held = retired = anchors = 0
    for route, entry in entries.items():
        output = route_file(route)
        require(output in old_routes, f"unlisted handoff: {route}")
        page = Page(files[output])
        dest = entry["dest"]
        parsed = urlsplit(dest)
        require(f"{parsed.scheme}://{parsed.netloc}" in DEST_ORIGINS and not parsed.username,
                f"unexpected destination: {route}")
        require(dest in page.links and "noindex" in page.robots and not page.refresh,
                f"no-JS handoff/hold must be explicit and non-indexed: {route}")
        # Astro may emit its local prefetch module on otherwise static handoffs.
        # The native anchors remain usable without JS; no route-changing script is allowed.
        for attrs in page.scripts:
            src = attrs.get("src", "")
            require(attrs.get("type") == "module" and re.fullmatch(r"/_astro/page\.[A-Za-z0-9_-]+\.js", src)
                    and src[1:] in files, f"unexpected handoff script: {route}")
            require(not re.search(rb"location\s*\.(?:assign|replace)\s*\(|location\s*(?:\.href)?\s*=\s*[^=]", files[src[1:]]),
                    f"redirect in handoff script: {route}")
        if entry.get("hold"):
            held += 1
            require(not page.canonical and b'data-pagefind-body' not in files[output],
                    f"retained or retired route must not fake canonical or enter search: {route}")
            if entry.get("retired"):
                retired += 1
                require(b"intentionally retired" in files[output] and b'class="original"' not in files[output],
                        f"retirement must be explicit without republishing content: {route}")
        else:
            mapped += 1
            require(page.canonical == [parsed._replace(fragment="").geturl()], f"canonical mismatch: {route}")
        for old_id, _label, target in entry["headings"]:
            require(old_id in page.ids, f"missing old anchor: {route}#{old_id}")
            if target:
                require(dest + "#" + target in page.links, f"missing explicit target: {route}#{old_id}")
            anchors += 1

    require((len(old_routes), len(old_assets), mapped, held, retired, anchors) == (209, 67, 194, 2, 2, 1104),
            "reviewed migration inventory changed; reconcile the route matrix before release")
    expected_retirement = {"/notes/openvla-reading-template/", "/notes/tags/openvla/"}
    require({route for route, record in entries.items() if record.get("hold")} == expected_retirement and
            {route for route, record in entries.items() if record.get("retired")} == expected_retirement,
            "HC-330 intentionally retired pages must have explicit non-equivalent notices")
    require(entries["/research/"]["dest"] == "https://horacech.com/#research-directions" and
            not entries["/research/"].get("hold"), "HC-353 Research handoff must use the verified Portal anchor")
    require(b"Engineering Lab" in files["index.html"] and b"SYNTHETIC GEOMETRY" in files["lab/index.html"],
            "candidate is not the separate Engineering Lab build")
    not_found = Page(files["404.html"])
    require(b"Page not found" in files["404.html"] and not not_found.refresh and
            "noindex" in not_found.robots and not not_found.canonical, "missing real noindex 404 page")
    require(not any(name in files for name in ("_redirects", "_headers", "CNAME", "index.php")),
            "unexpected routing or hosting configuration in static artifact")
    sitemap = ElementTree.fromstring(files["sitemap.xml"])
    urls = [element.text for element in sitemap.iter() if element.tag.endswith("}loc")]
    require(urls and len(set(urls)) == len(urls), "missing or duplicate sitemap URLs")
    for url in urls:
        p = urlsplit(url)
        require(f"{p.scheme}://{p.netloc}" == ORIGIN and p.path not in entries and
                route_file(p.path) in files and p.path not in {"/404.html", "/search/"},
                f"unexpected sitemap URL: {url}")
        page = Page(files[route_file(p.path)])
        require(page.canonical == [url] and "noindex" not in page.robots and
                page.metadata.get("description") and page.social.get("og:title") and
                page.social.get("og:description") == page.metadata["description"] and
                page.social.get("og:type") == "website" and page.social.get("og:url") == url,
                f"missing or inconsistent Engineering canonical/OG: {url}")
        thumbnail = urlsplit(page.social.get("og:image", ""))
        require(f"{thumbnail.scheme}://{thumbnail.netloc}" == ORIGIN and
                route_file(thumbnail.path) in files and page.social.get("og:image:alt") and
                int(page.social.get("og:image:width", "0")) > 0 and int(page.social.get("og:image:height", "0")) > 0,
                f"missing or unowned Engineering OG asset: {url}")
    for route in ("/search/", "/search/pagefind-en/", "/search/pagefind-zh/"):
        page = Page(files[route_file(route)])
        require("noindex" in page.robots and not page.canonical, f"public search utility must be noindex: {route}")
    require(f"Sitemap: {ORIGIN}/sitemap.xml" in files["robots.txt"].decode("utf-8"),
            "robots sitemap mismatch")
    figures = sorted(name for name in old_assets if name.startswith("notes/figures/") or name in {"_astro/base.BiqqsOFn_dJdpW.webp", "_astro/elbow.C3SAE8LV_1d4aPy.webp", "_astro/shoulder.D35P53kK_shKSD.webp"})
    require(len(figures) == 19, "reviewed 19 legacy figures missing")
    if legacy_dir is not None:
        for name in figures:
            require((legacy_dir / name).read_bytes() == files[name], f"legacy generated image changed: {name}")
    return dict(legacyHtml=len(old_routes), legacyAssets=len(old_assets), mapped=mapped, held=held,
                retired=retired, migratedAnchors=anchors, legacyFigures=len(figures), sitemapUrls=len(urls))


def content_digest(files):
    entries = [[name, len(data), hashlib.sha256(data).hexdigest()] for name, data in sorted(files.items())
               if name != RECEIPT]
    return hashlib.sha256(json.dumps(entries, ensure_ascii=False, separators=(",", ":")).encode()).hexdigest()


def expected_receipt(files, sha, stats):
    require(re.fullmatch(r"[0-9a-f]{40}", sha), "invalid source revision")
    return {"schemaVersion": 1, "artifactKind": KIND, "sourceSha": sha, "output": "dist-engineering",
            "publicFileCount": len(files) - int(RECEIPT in files), "contentSha256": content_digest(files),
            "migration": stats}


def write_receipt(root, sha):
    files = directory_files(root)
    require(RECEIPT not in files, "unexpected pre-existing release receipt")
    stats = verify_site(files, legacy_dir=REPO / "dist")
    result = expected_receipt(files, sha, stats)
    (root / RECEIPT).write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8", newline="\n")
    print(json.dumps(result, sort_keys=True))
    return result


def verify_archive(archive, sha):
    files = tar_files(archive)
    require(RECEIPT in files, "Engineering release receipt absent; reject legacy artifact")
    actual = json.loads(files[RECEIPT])
    stats = verify_site(files)
    expected = expected_receipt(files, sha, stats)
    require(actual == expected, "release receipt artifact kind, SHA, inventory or digest mismatch")
    print(json.dumps(expected, sort_keys=True))
    return expected


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--prepare", action="store_true", help="check production output and write its public receipt")
    mode.add_argument("--verify-tar", type=Path, help="verify original Pages tar without extraction or rebuilding")
    parser.add_argument("--sha", required=True, help="the exact CI/current-main 40-character revision")
    args = parser.parse_args()
    if args.prepare:
        write_receipt(ROOT, args.sha)
    else:
        verify_archive(args.verify_tar, args.sha)
