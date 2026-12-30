"""Changes to the site copy that sync-aniai-site.sh makes (2026-12-29): nothing unfinished, and the logo wall as it was.

Out: the home page's film grid (its films, media/robots/, show a robot still in development, and this repository is
public; sync-aniai-site.sh leaves the files behind too) and its latest-news rows (no articles yet), and one mark of the
home page's customer strip, The SSam's: that lockup was put together for the site and waits for the brand's word.
Kept: the product page's logo wall as it stood before the site's customer quotes, from scripts/aniai-logo-wall.html,
so later changes to that section on the site don't reach the copy.

usage: aniai-placeholders.py <the copy's folder>
"""
import hashlib, re, sys
from pathlib import Path

D = Path(sys.argv[1])
WALL = (Path(__file__).parent / 'aniai-logo-wall.html').read_text(encoding='utf-8')


def sub(s, pat, rep, what, n=1):
    s, k = re.subn(pat, lambda m: rep, s, flags=re.S)
    if k != n:
        sys.exit(f'aniai-placeholders: {what} was found {k} times, not {n}; check it before publishing')
    return s


def rules(css):
    """Top-level pieces of a stylesheet: comments, statements and blocks, in order."""
    i, out = 0, []
    while i < len(css):
        if css.startswith('/*', i):
            j = css.index('*/', i) + 2
        elif css[i].isspace():
            j = i + 1
        else:
            j, depth = i, 0
            while True:
                if css.startswith('/*', j):
                    j = css.index('*/', j) + 2
                    continue
                c = css[j]
                j += 1
                depth += (c == '{') - (c == '}')
                if depth == 0 and c in '};':
                    break
        out.append(css[i:j])
        i = j
    return out


def without_wall(css):
    """Drop the rules for the quotes and the logo wall; rules that also set the specs stay."""
    out = []
    for r in rules(css):
        if r[0] == '@' and r.startswith('@media'):
            head, body = r[:-1].split('{', 1)
            body = without_wall(body)
            if re.sub(r'/\*.*?\*/|\s', '', body, flags=re.S):
                out.append(head + '{' + body + '}')
        elif '{' in r and not r.startswith('/*'):
            sel = r.split('{', 1)[0]
            if '.spec' in sel or not re.search(r'\.(logos?|logo-grid|quotes|qt|q-p|q-b)\b|q-fill', sel):
                out.append(r)
        else:
            out.append(r)
    return ''.join(out)


# styles
p = D / 'css/site.css'
s = p.read_text(encoding='utf-8')
s = sub(s, r'  \.logos \.logo-grid li:nth-child\(n\+11\)\{display:none\}',
        '  html:not([data-lang=en]) .logo-grid li:nth-child(n+11),html[data-lang=en] .logo-grid li:nth-child(n+10){display:none}', 'the wall on phones')
s = sub(s, r'\.logos>:is\(\.quotes,\.logo-grid\)', '.logos>:is(.logo-cap,.logo-grid)', "the wall's fade")
a, mark, b = s.partition('/* quotes over the logo wall (2026-12-29')
if not mark:
    sys.exit('aniai-placeholders: the start of the quote styles was not found; check it before publishing')
a = sub(a, r'\.logos \.logo-grid li:nth-child\(n\+15\)\{display:none\}', '.logos .logo-grid li:nth-child(n+16){display:none}', 'the wall on tablets')
a = sub(a, r'\.news\[hidden\]\+\.investors', '.manifesto+.investors', "the investors' spacing")
# the manifesto's foot is sized for the films under it; here the investors follow, with room of their own on top
b += '\n.band.manifesto{padding-bottom:clamp(24px,3vw,48px)}\n'
# the other product isn't out: its name stays out of the copy's comments too (the sync checks)
p.write_text(re.sub(r'(?:Alpha )?' + 'Hes' + 'tia', 'the second product', a + without_wall(mark + b)), encoding='utf-8')
v = hashlib.md5(p.read_bytes()).hexdigest()[:8]

# home: no film grid, no news, no SSam mark
p = D / 'index.html'
s = p.read_text(encoding='utf-8')
s = sub(s, r'<section class="people">.*?</section>\s*', '', 'the film grid')
s = sub(s, r'<!-- latest news[^\n]*-->\s*<section class="sec news".*?</section>\s*', '', 'the news')
s = sub(s, r'[ \t]*<li>(?:(?!</li>).)*mono/thessam\.png(?:(?!</li>).)*</li>\n', '', "The SSam's mark")
p.write_text(s, encoding='utf-8')

# products: the wall from before
p = D / 'products.html'
s = p.read_text(encoding='utf-8')
s = sub(s, r'  <!-- customer quotes.*?</ul>\n', WALL, 'the logo wall')
s = sub(s, r"<script>\n/\* quotes over the logo wall.*?</script>\n", '', "the quotes' script")
s = s.replace("'.logos .quotes'", "'.logos .logo-cap'").replace("'.quotes'", "'.logo-cap'")
p.write_text(s, encoding='utf-8')

for p in D.glob('*.html'):
    s = p.read_text(encoding='utf-8')
    p.write_text(re.sub(r'css/site\.css\?v=[0-9a-f]+', 'css/site.css?v=' + v, s), encoding='utf-8')
