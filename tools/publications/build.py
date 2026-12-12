"""Generate the publication list, copyable BibTeX and search metadata together."""
import argparse
from html import escape
import json
from pathlib import Path
from urllib.parse import quote

HERE = Path(__file__).resolve().parent
INDEX = HERE.parents[1] / 'index.html'
OWNER = 'Singh, Tanmay'
PROFILE = 'https://tanmaysingh.uk/#tanmay-singh'
ORCID = 'https://orcid.org/0009-0001-5959-9105'
SCHOLAR = 'Sfeb8fMAAAAJ'
ADS = 'https://ui.adsabs.harvard.edu/search/q='
GROUPS = {
    'article': 'Peer-reviewed articles',
    'misc': 'White papers and preprints',
    'inproceedings': 'Conference abstracts',
}


def bibtex(work):
    fields = {'author': ' and '.join(work['author']), 'title': '{' + work['title'] + '}'}
    for key in ('journal', 'booktitle', 'year', 'month', 'volume', 'number', 'pages', 'doi'):
        if key in work:
            fields[key] = work[key]
    if 'eprint' in work:
        fields.update(eprint=work['eprint'], archivePrefix='arXiv', primaryClass=work['primaryClass'])
        if 'doi' not in work:
            fields['url'] = 'https://arxiv.org/abs/' + work['eprint']
    lines = []
    for key, value in fields.items():
        value = value.replace('é', r"{\'e}").replace('α', r'$\alpha$').replace('&', r'\&')
        if key != 'month':
            value = '{' + value + '}'
        lines.append(f'  {key:<13} = {value}')
    return '@' + work['kind'] + '{' + work['key'] + ',\n' + ',\n'.join(lines) + '\n}'


def person(author):
    last, first = author.split(', ')
    if author == OWNER:
        return {'@id': PROFILE}
    return {'@type': 'Person', 'name': first + ' ' + last}


def schema(work):
    paper = {
        '@type': 'ScholarlyArticle',
        'name': work['title'].replace('$w$', 'w'),
        'author': [person(a) for a in work['author']],
        'datePublished': work['year'],
        'genre': GROUPS[work['kind']],
    }
    if 'doi' in work:
        paper['@id'] = paper['url'] = 'https://doi.org/' + work['doi']
        paper['identifier'] = work['doi']
    elif 'eprint' in work:
        paper['@id'] = paper['url'] = 'https://arxiv.org/abs/' + work['eprint']
    if 'volume' in work:
        paper['isPartOf'] = {
            '@type': 'PublicationVolume', 'volumeNumber': work['volume'],
            'isPartOf': {'@type': 'Periodical', 'name': work.get('journal') or work['booktitle']},
        }
        paper['pagination'] = work['pages'].replace('--', '–')
    return paper


def link(label, url):
    return f'<a href="{escape(url)}" target="_blank" rel="noopener">{label}</a>'


def links(work):
    if 'doi' in work:
        yield link('Journal', 'https://doi.org/' + work['doi'])
    if 'eprint' in work:
        yield link('arXiv', 'https://arxiv.org/abs/' + work['eprint'])
    # ADS supports DOI and arXiv identifiers. The meeting abstract has neither.
    if 'doi' in work:
        query = f'identifier:"{work["doi"]}"'
    elif 'eprint' in work:
        query = f'identifier:"arXiv:{work["eprint"]}"'
    else:
        query = f'title:"{work["title"]}"'
    yield link('NASA ADS', ADS + quote(query, safe=''))
    if 'scholar' in work:
        yield link('Scholar', f'https://scholar.google.com/citations?view_op=view_citation&hl=en&user={SCHOLAR}&citation_for_view={SCHOLAR}:{work["scholar"]}')


def byline(authors):
    names = []
    for author in authors:
        last, first = author.split(', ')
        initials = ''.join(part[0] for part in first.split())
        short = escape(f'{initials} {last}')
        names.append(f'<strong>{short}</strong>' if author == OWNER else short)
    if len(names) > 6:
        names = names[:max(3, authors.index(OWNER) + 1)]
        if len(names) < len(authors):
            names.append('et al.')
    return ', '.join(names)


def entry(work):
    title = escape(work['title']).replace('$w$', '<i>w</i>')
    venue = work.get('short') or work['booktitle']
    if 'volume' in work:
        venue += f' {work["volume"]}, ' + work['pages'].replace('--', '–')
    position = work['author'].index(OWNER)
    role = {0: 'First author', 1: 'Second author'}.get(position, 'Co-author')
    actions = '\n                '.join(links(work))
    return f'''            <article class="publication-card reveal">
              <h4 lang="en" dir="ltr">{title}</h4>
              <div class="publication-meta"><span>{work["year"]}</span><span dir="ltr">{escape(venue)}</span><span>{role}</span></div>
              <p lang="en" dir="ltr">{byline(work["author"])}</p>
              <div class="publication-actions">
                {actions}
                <button class="chip-link chip-cite" type="button" data-cite hidden><i class="bi bi-quote" aria-hidden="true"></i> <span data-cite-label>Cite</span></button>
              </div>
              <template data-bibtex>{escape(bibtex(work), quote=False)}</template>
            </article>'''


def listing(works):
    profiles = [
        link('Google Scholar', f'https://scholar.google.com/citations?user={SCHOLAR}&hl=en'),
        link('ORCID', ORCID),
        link('NASA ADS', ADS + quote(f'orcid:"{ORCID.split("/")[-1]}"')),
    ]
    lines = ['        <div class="publication-tools reveal">']
    lines.extend('          ' + profile for profile in profiles)
    lines += ['        </div>', '        <div class="publication-list" id="publication-list">']
    for kind, title in GROUPS.items():
        entries = [entry(w) for w in works if w['kind'] == kind]
        if entries:
            lines += ['          <div class="publication-group">', f'            <h3>{title}</h3>',
                      *entries, '          </div>']
    return '\n'.join(lines + ['        </div>'])


def insert(source, block, content):
    start = f'<!-- publications:{block} -->'
    stop = f'<!-- /publications:{block} -->'
    if source.count(start) != 1 or source.count(stop) != 1:
        raise ValueError(f'Missing or duplicate {block} markers')
    begin = source.index(start) + len(start)
    end = source.rindex('\n', begin, source.index(stop))
    return source[:begin] + '\n' + content + source[end:]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    works = json.loads((HERE / 'works.json').read_text(encoding='utf-8'))
    if len(set(w['key'] for w in works)) != len(works):
        raise ValueError('Duplicate BibTeX key')
    graph = {'@context': 'https://schema.org', '@graph': [schema(w) for w in works]}
    data = json.dumps(graph, ensure_ascii=False, separators=(',', ':')).replace('<', r'\u003c')
    source = INDEX.read_text(encoding='utf-8')
    result = insert(source, 'schema', f'  <script type="application/ld+json">{data}</script>')
    result = insert(result, 'list', listing(works))
    if result != source:
        if args.check:
            raise SystemExit('Stale publications. Run python3 tools/publications/build.py')
        INDEX.write_text(result, encoding='utf-8')


if __name__ == '__main__':
    main()
