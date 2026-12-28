#!/bin/bash
# Copy the Aniai website (the aniai-home folder) into public/prototypes/aniai-home/, for the live cards on /aniai-home
# (public/prototypes/aniai-site.html frames its pages). Run again after the site changes.
#
# The press admin (admin.html) comes too, for its card (public/prototypes/aniai-admin.html), changed in the copy only:
# its articles always kept in the browser (js/press.js's localStorage stand-in, which the site otherwise uses only on
# localhost), no call to the article reader (server/, not copied), its lock's password hash blanked, so the public
# copy can't be used to work the password out (the card opens it unlocked), and its UI in English
# (scripts/aniai-admin-en.py; the tool itself is Korean-only).
#
# What stays behind: the CAD and render tools (3d/), the server code, the 404 page, the design notes, and two
# media folders: media/story/ (the shelved scroll story's frames, 32MB; products.html checks for them and does without)
# and media/test-bento/ (another company's test clips standing in for Aniai's own films: never published). The script
# on the home page that loads those clips is taken out, so the bento shows its placeholders.
#
# Also left out: logos/investors/original/, the investors' logo files as downloaded (the page uses the one-tone cuts).
#
# usage: scripts/sync-aniai-site.sh [path to aniai-home]
set -euo pipefail
SRC="${1:-$HOME/Documents/Claude/aniai-home}"
DEST="$(cd "$(dirname "$0")/.." && pwd)/public/prototypes/aniai-home"

mkdir -p "$DEST"
rsync -a --delete \
  --exclude='/logos/investors/original/' \
  --include='/index.html' --include='/products.html' --include='/company.html' --include='/admin.html' \
  --include='/css/***' --include='/js/***' --include='/fonts/***' --include='/logos/***' --include='/certs/***' --include='/img/***' \
  --include='/media/' --exclude='/media/story/' --exclude='/media/test-bento/' --include='/media/***' \
  --exclude='.DS_Store' --exclude='*' \
  "$SRC/" "$DEST/"

python3 - "$DEST/index.html" <<'EOF'
import re, sys
p = sys.argv[1]
s = open(p, encoding='utf-8').read()
# The bento's film mockup: the inline script that fills the cells with media/test-bento/ clips.
s2, n = re.subn(r'<script>/\* \(2026-12-17\) bento film mockup.*?</script>\n?', '', s, flags=re.S)
if n != 1:
    sys.exit('sync-aniai-site: the bento film script was not found once in index.html; check it before publishing')
open(p, 'w', encoding='utf-8').write(s2)
EOF

python3 - "$DEST/admin.html" "$DEST/js/press.js" <<'EOF'
import re, sys
def edit(p, pairs):
    s = open(p, encoding='utf-8').read()
    for pat, rep, what in pairs:
        s, n = re.subn(pat, rep, s)
        if n != 1:
            sys.exit(f'sync-aniai-site: {what} was not found once in {p}; check it before publishing')
    open(p, 'w', encoding='utf-8').write(s)
edit(sys.argv[1], [
    (r"const PW_H = '[0-9a-f]{64}';", "const PW_H = '" + '0' * 64 + "'; /* blanked in the portfolio copy */", 'the lock hash'),
    (r'<meta name="press-meta" content="[^"]*">\n?', '', 'the article reader meta'),
    # the Korean face (620 KB), preloaded for the Korean-only tool: the copy is in English and never draws it
    (r'<link rel="preload" href="fonts/SUIT-Variable\.woff2"[^>]*>\n?', '', 'the Korean face preload'),
])
edit(sys.argv[2], [
    (r"const LOCAL = /\^\(localhost[^;]*;", "const LOCAL = true; /* portfolio copy: always the localStorage stand-in */", 'the LOCAL test'),
    # each card's own articles, under the key its pages are given (?db=), so two cards playing at once don't share them
    (r"const KEY = 'aniai-dev-db';", "const KEY = 'aniai-dev-db' + ((d => d ? ':' + d : '')(new URLSearchParams(location.search).get('db'))); /* portfolio copy: a card's own store (?db=) */", 'the store key'),
])
EOF

python3 "$(dirname "$0")/aniai-admin-en.py" "$DEST/admin.html"

# the site's lock hash, read from the site itself, must not be in the copy
H="$(grep -o "const PW_H = '[0-9a-f]\{64\}'" "$SRC/admin.html" | grep -o '[0-9a-f]\{64\}' || true)"
if [ -z "$H" ] || grep -q "$H" "$DEST/admin.html"; then echo 'sync-aniai-site: the lock hash is still in admin.html, or the site has none to check for' >&2; exit 1; fi

if grep -rq 'test-bento' "$DEST" --include='*.html' --include='*.js'; then
  echo 'sync-aniai-site: a reference to media/test-bento/ is left in the copy:' >&2
  grep -rln 'test-bento' "$DEST" --include='*.html' --include='*.js' >&2
  exit 1
fi
du -sh "$DEST"
