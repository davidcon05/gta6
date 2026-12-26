#!/usr/bin/env python3
"""Give every check box in content/*.md a permanent id, so ticks survive text edits."""
import pathlib
import re
import secrets
import string

CONTENT = pathlib.Path(__file__).resolve().parent.parent / "content"
ALPHABET = string.ascii_lowercase + string.digits
NEW_BOX = re.compile(r"(?m)^(\s*[-*] |\|\s*)\[ \](?!\s*\^)")
HAS_ID = re.compile(r"\[ \] \^([a-z0-9]+)")


def main():
    files = sorted(CONTENT.glob("*.md"))
    # The same id may appear more than once on purpose (a card in its set chart and on the
    # county route share one tick), so repeated ids are allowed.
    used = {i for f in files for i in HAS_ID.findall(f.read_text(encoding="utf-8"))}

    def add(match):
        while True:
            new = "".join(secrets.choice(ALPHABET) for _ in range(6))
            if new not in used:
                used.add(new)
                return f"{match.group(1)}[ ] ^{new}"

    added = 0
    for f in files:
        text, count = NEW_BOX.subn(add, f.read_text(encoding="utf-8"))
        if count:
            f.write_text(text, encoding="utf-8")
            added += count
    print(f"added {added} ids, {len(used)} boxes in total")


if __name__ == "__main__":
    main()
