Edit `works.json` to add or update a paper. Use the publisher's author order,
with each author in "Family, Given" format. Keep keys unique. Set `kind` to
`article` for journal articles, `misc` for white papers/preprints, and
`inproceedings` for meeting abstracts. The optional `scholar` field is the
suffix after the colon in a Google Scholar citation ID.

Run `python3 tools/publications/build.py` from the repository root before
the [translation build](../i18n/README.md). It updates the two marked
sections in the English homepage. The visible list, BibTeX and article
metadata all come from the same records. CI runs the script with `--check`.

NASA ADS links use [identifier searches](https://ui.adsabs.harvard.edu/help/search/search-syntax)
for DOIs or arXiv IDs, or a title search for abstracts without either.
The ORCID matches the author record in the [ApJ article](https://api.crossref.org/works/10.3847/1538-4357/ae632b)
and [AJ article](https://api.crossref.org/works/10.3847/1538-3881/ae5e4e).
