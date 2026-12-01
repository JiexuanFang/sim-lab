# Fonts

Self-hosted so the app works without Google Fonts (and loads in mainland China).

| File | Font | License |
|---|---|---|
| `barlow-*.woff2` | Barlow (Latin subsets) © The Barlow Project Authors | SIL OFL 1.1, see `OFL-Barlow.txt` |
| `barlow-condensed-*.woff2` | Barlow Condensed (Latin subsets) © The Barlow Project Authors | SIL OFL 1.1, see `OFL-Barlow.txt` |
| `simlab-cjk-*.woff2` | Subset of Noto Sans CJK SC © Adobe / Google, only the characters used by the UI, served as family "SimLab CJK" | SIL OFL 1.1, see `OFL-NotoSansCJK.txt` |

`build_cjk.py` rebuilds the CJK subset from the UI strings in `js/i18n.js` and `index.html` (needs fontTools + brotli).
Re-run it after adding Chinese UI text, otherwise new characters fall back to the system font.
