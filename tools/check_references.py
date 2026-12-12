"""Audit a public site's cited URLs. Run manually or on trusted pushes only.

A confirmed 404 or 410 fails the check. Access challenges and timeouts get
reported separately so a rate-limited publisher cannot block a build.
"""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import urldefrag, urlsplit
from urllib.request import Request, urlopen

from html.parser import HTMLParser


class Links(HTMLParser):
    def __init__(self):
        super().__init__()
        self.urls = set()

    def handle_starttag(self, tag, attrs):
        url = urldefrag(dict(attrs).get('href') or '')[0]
        if tag == 'a' and urlsplit(url).scheme in ('http', 'https'):
            self.urls.add(url)


ROOT = Path(__file__).resolve().parents[1]


def check(url):
    request = Request(url, headers={"User-Agent": "TanmaySinghLinkCheck/1.0 (+https://tanmaysingh.uk/)"})
    try:
        with urlopen(request, timeout=12) as response:
            return response.status
    except HTTPError as error:
        return error.code
    except (OSError, ValueError) as error:
        return str(error)


def main():
    parser = Links()
    for page in [ROOT / 'index.html', ROOT / 'useful-links.html', *ROOT.glob('research/*/index.html')]:
        parser.feed(page.read_text(encoding='utf8'))
    urls = sorted(parser.urls)
    broken = inconclusive = 0
    with ThreadPoolExecutor(max_workers=4) as pool:
        for url, status in zip(urls, pool.map(check, urls)):
            if status in (404, 410):
                print('Missing', status, url)
                broken += 1
            elif not isinstance(status, int) or status >= 400:
                inconclusive += 1
                print('Unconfirmed', status, url)
    print(f'{len(urls)} links checked, {broken} missing, {inconclusive} unconfirmed')
    return bool(broken)


if __name__ == '__main__':
    raise SystemExit(main())
