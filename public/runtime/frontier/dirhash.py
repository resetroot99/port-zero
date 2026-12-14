#!/usr/bin/env python3
"""Create and verify SHA-256 manifests for regular files in a directory."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import stat
import sys


def inventory(root: Path, manifest: Path | None = None) -> dict[str, str]:
    root = root.resolve(strict=True)
    if not root.is_dir():
        raise ValueError(f"not a directory: {root}")
    excluded = manifest.resolve() if manifest is not None else None
    result: dict[str, str] = {}
    for current, dirs, files in os.walk(root, followlinks=False):
        base = Path(current)
        dirs[:] = sorted(d for d in dirs if not (base / d).is_symlink())
        for name in sorted(files):
            path = base / name
            if path.is_symlink() or (excluded is not None and path.resolve() == excluded):
                continue
            try:
                if not stat.S_ISREG(path.stat(follow_symlinks=False).st_mode):
                    continue
                digest = hashlib.sha256()
                with path.open("rb") as stream:
                    for chunk in iter(lambda: stream.read(1024 * 1024), b""):
                        digest.update(chunk)
                result[path.relative_to(root).as_posix()] = digest.hexdigest()
            except FileNotFoundError:
                raise ValueError(f"file disappeared during scan: {path}")
    return dict(sorted(result.items()))


def load_manifest(path: Path) -> dict[str, str]:
    data = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(data, dict) or data.get("algorithm") != "sha256" or not isinstance(data.get("files"), dict):
        raise ValueError("invalid manifest format")
    files = data["files"]
    for name, digest in files.items():
        if (not isinstance(name, str) or name.startswith("/") or ".." in Path(name).parts
                or not isinstance(digest, str) or len(digest) != 64
                or any(c not in "0123456789abcdef" for c in digest)):
            raise ValueError("invalid manifest entry")
    return files


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="command", required=True)
    create = sub.add_parser("create", help="write a manifest")
    create.add_argument("root", type=Path)
    create.add_argument("manifest", type=Path)
    verify = sub.add_parser("verify", help="compare a directory against a manifest")
    verify.add_argument("root", type=Path)
    verify.add_argument("manifest", type=Path)
    args = parser.parse_args()
    try:
        if args.command == "create":
            files = inventory(args.root, args.manifest)
            payload = {"algorithm": "sha256", "files": files}
            args.manifest.parent.mkdir(parents=True, exist_ok=True)
            args.manifest.write_text(json.dumps(payload, indent=2, sort_keys=True) + "\n", encoding="utf-8")
            print(f"manifest created: {len(files)} files -> {args.manifest}")
            return 0
        expected = load_manifest(args.manifest)
        actual = inventory(args.root, args.manifest)
        missing = sorted(expected.keys() - actual.keys())
        extra = sorted(actual.keys() - expected.keys())
        changed = sorted(k for k in expected.keys() & actual.keys() if expected[k] != actual[k])
        if not (missing or extra or changed):
            print(f"OK: {len(actual)} files match")
            return 0
        for label, names in (("missing", missing), ("changed", changed), ("extra", extra)):
            for name in names:
                print(f"{label}: {name}")
        print(f"MISMATCH: {len(missing)} missing, {len(changed)} changed, {len(extra)} extra")
        return 1
    except (OSError, ValueError, json.JSONDecodeError) as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
