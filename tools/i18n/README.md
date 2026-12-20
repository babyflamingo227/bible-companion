# Languages (v12)

`www/js/lang/<es|pt|ru|fr>.js` are generated. Edit the sources here, then run from this folder:

    node refs.js          # featured verse references from www/js/data.js -> refs.json
    python3 verses.py     # those verses in each language from api.getbible.net -> verses_l10n.json (cached in gb/)
    python3 build_lang.py # writes www/js/lang/*.js

- `s1.txt`..`s4.txt`: interface strings, one block per string (`en:`, `es:`, `pt:`, `ru:`, `fr:`). Keys starting with `@` are notes the app asks for by name.
- `build_lang.py`: also holds the headings with `<em>` accents (HTML) and the patterns for strings with numbers or names (PAT).
- `content.py`: guided prayers, feeling reflections and the keyword stems used by "How are you feeling".
- Bible texts (all public domain): Reina-Valera 1909 (`valera`), Almeida 1911 (`almeida`), Russian Synodal 1876 (`synodal`, Psalms renumbered), Louis Segond 1910 (`ls1910`).
