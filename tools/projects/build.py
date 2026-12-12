"""Build the English research articles and project-specific sharing metadata."""
import argparse
from html import escape, unescape
import json
from pathlib import Path
import re
from string import Template
import sys
from textwrap import dedent, indent

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "i18n"))
from i18nlib import BASE_URL, SITE, parse

PROJECTS = ("mgii", "ovi", "classification", "kinematics", "explorer")


def elements(node):
    for child in node.children:
        if child.kind == "el":
            yield child
            yield from elements(child)


def shared_assets():
    """Reuse the homepage theme boot script, asset versions, and credited plot."""
    home = (SITE / "index.html").read_text(encoding="utf-8")
    nodes = list(elements(parse(home)))

    def asset(path, attr="src"):
        for n in nodes:
            value = n.attr(attr) or ""
            if value.partition("?")[0].lstrip("/") == path:
                return "/" + value.lstrip("/")
        raise ValueError(f"Missing homepage asset {path}")

    theme = next(n for n in nodes if n.tag == "script"
                 and 'getItem("theme")' in home[slice(*n.inner)])
    email = next(n.attr("href")[7:] for n in nodes
                 if (n.attr("href") or "").startswith("mailto:"))
    plot = next(n for n in nodes if n.tag == "figure"
                and "ovi-coverfrac-" in home[slice(*n.inner)])
    figure = dedent(home[home.rfind("\n", 0, plot.start) + 1:plot.end])
    figure = re.sub(r'<figure[^>]*>', '<figure>', figure, count=1)
    # Nested article URLs require site-root image URLs, including srcset.
    figure = re.sub(r'(?<!/)images/research/', '/images/research/', figure)
    figure = re.sub(r'sizes="[^"]+"', 'sizes="(min-width: 760px) 700px, 92vw"', figure)
    return dict(
        theme=home[theme.start:theme.end],
        email=escape(email),
        site_css=asset("assets/css/site.css", "href"),
        theme_toggle=asset("assets/js/theme-toggle.js"),
        analytics=asset("assets/js/analytics.js"),
        controls=asset("assets/js/research-controls.js"),
    ), figure


def render(slug, template, shared, figure):
    body = (HERE / f"{slug}.html.in").read_text(encoding="utf-8")
    heading, lead = [node for node in parse(body).children if node.kind == "el"][:2]
    if (heading.tag != "h1" or "lead" not in lead.classes
            or any(elements(heading)) or any(elements(lead))):
        raise ValueError(f"Start {slug}.html.in with a title and a plain-text lead")
    title = unescape(body[slice(*heading.inner)])
    summary = unescape(body[slice(*lead.inner)])
    url = f"{BASE_URL}/research/{slug}/"
    image = url + "preview.jpg"
    schema = {
        "@context": "https://schema.org", "@type": "Article",
        "url": url, "headline": title, "description": summary, "inLanguage": "en",
        "image": image, "author": {"@type": "Person", "name": "Tanmay Singh",
                                    "url": BASE_URL + "/"},
    }
    figure_js = ""
    if "$figure" in body:
        body = body.replace("$figure", figure)
        figure_js = f'\n  <script src="{shared["controls"]}" defer></script>'
    return template.substitute(
        **shared, slug=slug, title=escape(title), summary=escape(summary),
        url=url, image=image, figure_js=figure_js, content=indent(body.strip(), "      "),
        jsonld=indent(json.dumps(schema, indent=2, ensure_ascii=False), "    "),
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    check = parser.parse_args().check
    template = Template((HERE / "page.html.in").read_text(encoding="utf-8"))
    shared, figure = shared_assets()
    for slug in PROJECTS:
        path = SITE / "research" / slug / "index.html"
        html = render(slug, template, shared, figure)
        if check:
            if not path.exists() or path.read_text(encoding="utf-8") != html:
                raise SystemExit(f"Stale {path}. Run python3 tools/projects/build.py")
            if not path.with_name("preview.jpg").is_file():
                raise SystemExit(f"Missing {slug} cover. Run node tools/projects/covers.cjs")
        else:
            path.parent.mkdir(exist_ok=True, parents=True)
            path.write_text(html, encoding="utf-8")


if __name__ == "__main__":
    main()
