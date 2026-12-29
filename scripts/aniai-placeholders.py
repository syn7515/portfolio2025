"""Changes to the site copy that sync-aniai-site.sh makes (2026-12-29): no placeholders, and the logo wall as it was.

Out: the home page's film grid (Aniai's own films aren't shot yet) and its latest-news rows, and the fourth, empty
card of the product page's films. Those three keep the row to themselves, sized for three.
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
s = sub(s, r'  \.logos \.logo-grid li:nth-child\(n\+10\)\{display:none\}',
        '  html:not([data-lang=en]) .logo-grid li:nth-child(n+11),html[data-lang=en] .logo-grid li:nth-child(n+10){display:none}', 'the wall on phones')
s = sub(s, r'\.logos>:is\(\.quotes,\.logo-grid\)', '.logos>:is(.logo-cap,.logo-grid)', "the wall's fade")
a, mark, b = s.partition('/* quotes over the logo wall (2026-12-29')
if not mark:
    sys.exit('aniai-placeholders: the start of the quote styles was not found; check it before publishing')
a = sub(a, r'\.logos \.logo-grid li:nth-child\(n\+15\)\{display:none\}', '.logos .logo-grid li:nth-child(n+16){display:none}', 'the wall on tablets')
# three films: card 1 in turn 1.184 base heights + the other two at 85%
a = sub(a, r'3\*var\(--cg\)\)/3\.164\),62svh,580px\)\);--film-row:calc\(3\.164\*var\(--film\) \+ 3\*var\(--cg\)\)',
        '2*var(--cg))/2.538),62svh,500px));--film-row:calc(2.538*var(--film) + 2*var(--cg))', "the films row's size")
a = sub(a, r'\.points\.films\{--track:200svh\}', '.points.films{--track:150svh}', "the films' scroll")
a = sub(a, r'\.news\[hidden\]\+\.investors', '.manifesto+.investors', "the investors' spacing")
p.write_text(a + without_wall(mark + b), encoding='utf-8')
v = hashlib.md5(p.read_bytes()).hexdigest()[:8]

# home: no film grid, no news
p = D / 'index.html'
s = p.read_text(encoding='utf-8')
s = sub(s, r'<section class="people">.*?</section>\s*', '', 'the film grid')
s = sub(s, r'<!-- latest news[^\n]*-->\s*<section class="sec news".*?</section>\s*', '', 'the news')
p.write_text(s, encoding='utf-8')

# products: three films, the wall from before
p = D / 'products.html'
s = p.read_text(encoding='utf-8')
s = sub(s, r'[ \t]*<li class="card"(?:(?!</li>).)*aria-label="4 / 4"(?:(?!</li>).)*</li>\n?', '', 'the fourth film card')
s = sub(s, r'aria-label="(?=[123] / 4")', 'aria-label="', "the cards' count", 3)
s = re.sub(r'(aria-label="[123] / )4"', r'\g<1>3"', s)
s = sub(s, r'  <!-- customer quotes.*?</ul>\n', WALL, 'the logo wall')
s = sub(s, r"<script>\n/\* quotes over the logo wall.*?</script>\n", '', "the quotes' script")
s = s.replace("'.logos .quotes'", "'.logos .logo-cap'").replace("'.quotes'", "'.logo-cap'")
p.write_text(s, encoding='utf-8')

for p in D.glob('*.html'):
    s = p.read_text(encoding='utf-8')
    p.write_text(re.sub(r'css/site\.css\?v=[0-9a-f]+', 'css/site.css?v=' + v, s), encoding='utf-8')
