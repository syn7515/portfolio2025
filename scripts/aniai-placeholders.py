"""Changes to the site copy that sync-aniai-site.sh makes (2026-12-29): nothing unfinished, and the logo wall as it was.

Out: one mark of the home page's customer strip, The SSam's (that lockup was put together for the site and waits for the
brand's word), and the site draft's stand-in country, which shows its strip for visitors in the US to everyone.
Filled: the site's placeholder news rows and press cards, with real English coverage listed on aniai.ai/news (NEWS below;
each headline and date read from the article's own page).
Kept: the product page's logo wall as it stood before the site's customer quotes, from scripts/aniai-logo-wall.html,
so later changes to that section on the site don't reach the copy.

usage: aniai-placeholders.py <the copy's folder>
"""
import hashlib, html, re, sys
from pathlib import Path

D = Path(sys.argv[1])
WALL = (Path(__file__).parent / 'aniai-logo-wall.html').read_text(encoding='utf-8')

# newest first, like the site's own list: outlet, headline, date, link
NEWS = [
    ('Restaurant Technology News', 'Lotteria Achieves Automation Success by Deploying Hamburger Grill Robots from Aniai Across South Korean Restaurants', '2024-08-13',
     'https://restauranttechnologynews.com/2024/08/lotteria-achieves-automation-success-by-deploying-hamburger-grill-robots-from-aniai-across-south-korean-restaurants/'),
    ('Fast Casual', 'Aniai launches accuracy tool for burger-making robot', '2024-06-25',
     'https://www.fastcasual.com/news/aniai-launches-accuracy-tool-for-burger-making-robot/'),
    ('TechCrunch', 'Aniai is bringing a burger-cooking robot to restaurants with $12M', '2024-01-23',
     'https://techcrunch.com/2024/01/23/aniai-bringing-burger-cooking-robot-to-restaurants-with-12m/'),
    ('Business Insider', 'How robots are revolutionizing fast-food kitchens', '2023-12-24',
     'https://www.businessinsider.com/how-robots-revolutionizing-fast-food-kitchens-2023-12'),
    ('NACS Daily', 'Burger-Making-Robot Company to Grow North American Presence', '2023-11-09',
     'https://www.convenience.org/Media/Daily/2023/November/9/3-Burger-Robot-Company-Grow-American_Tech'),
    ('Fox News', 'This robot can cook a burger in less than 60 seconds', '2023-10-26',
     'https://www.foxnews.com/tech/robot-cook-burger-less-60-seconds'),
]
LINK = '<a{} href="{}" target="_blank" rel="noopener">{}<span class="sr" lang="ko"> (새 탭에서 열림)</span><span class="sr" lang="en"> (opens in a new tab)</span></a>'


# the markup js/press.js draws an article with
def row(a):
    outlet, title, date, url = a
    return (f'      <li><p class="nw-t latin">{LINK.format("", url, html.escape(title))}</p><p class="nw-m"><span>{outlet}</span>'
            f'<time class="nw-d" datetime="{date}">{date.replace("-", ".")}</time></p></li>\n')


def card(a, i):
    outlet, title, date, url = a
    arrow = '<svg class="ext-i" width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M3.5 8.5l5-5M4.5 3.5h4v4"/></svg>'
    link = LINK.format(' class="pr-a"', url, html.escape(title))
    return (f'      <li class="pr real"{" hidden" if i > 2 else ""}><span class="pr-o">{outlet}</span><p class="pr-t latin">{link}</p>'
            f'<span class="pr-d"><time datetime="{date}">{date.replace("-", ".")}</time>{arrow}</span></li>\n')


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
p.write_text(a + without_wall(mark + b), encoding='utf-8')
v = hashlib.md5(p.read_bytes()).hexdigest()[:8]

# home: real articles for the news rows, no SSam mark
p = D / 'index.html'
s = p.read_text(encoding='utf-8')
s = sub(s, r'(<div class="nw"><ul>).*?(</ul>)', '<div class="nw"><ul>\n' + ''.join(map(row, NEWS[:3])) + '    </ul>', 'the news rows')
s = sub(s, r'[ \t]*<li>(?:(?!</li>).)*mono/thessam\.png(?:(?!</li>).)*</li>\n', '', "The SSam's mark")
p.write_text(s, encoding='utf-8')

# company: the same coverage on the press cards
p = D / 'company.html'
s = p.read_text(encoding='utf-8')
s = sub(s, r'<ul class="pr-list" id="pr-list">.*?</ul>', '<ul class="pr-list" id="pr-list">\n' + ''.join(card(a, i) for i, a in enumerate(NEWS)) + '    </ul>', 'the press cards')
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
    if p.name != 'admin.html':
        s = sub(s, r'<meta name="geo-preview"[^>]*><!--.*?-->\n?', '', "the draft's country")
    p.write_text(re.sub(r'css/site\.css\?v=[0-9a-f]+', 'css/site.css?v=' + v, s), encoding='utf-8')
