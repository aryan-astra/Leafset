# Leafset application license and sources

Leafset application code, including its Android and desktop wrappers and build scripts, is licensed under the [GNU Affero General Public License version 3 only](../LICENSE) (AGPL-3.0-only). You may redistribute and modify it under those terms. It comes without warranty.

This grant excludes the separate `film/` project, third-party code, fonts, images and other third-party assets. Their respective terms apply. It grants no rights in user documents or private data.

## Getting the source

Download the source for the same version as the app from [Leafset releases](https://github.com/aryan-astra/Leafset/releases). Each release tag starts with `v`. Use the tagged README, lockfile and packaging scripts to build that version. In the app, open the Terms or Privacy page and look under “Source and contact” for the offline notices.

The app includes Biber and the recommended TeX Live 2026 collection from TeXlyre-BusyTeX 1.4.1. Leafset copies the selected files unchanged to `core/busytex/`. For problems with these packages in Leafset, contact the Leafset maintainers.

### Compiler and browser adapter

- [TeXlyre-BusyTeX browser adapter source and npm build scripts](https://github.com/TeXlyre/texlyre-busytex/tree/3f85c798a3ded8164bc538eaca5bc978b1d73aa0). The npm package declares AGPL-3.0-or-later.
- [WebAssembly build source, patches, Makefile and workflows](https://github.com/TeXlyre/texlyre-busytex-build/tree/46ebb6216a5c1fe63dd1dc885831d1a8cef2dc86). This build uses AGPL v3 and incorporates [BusyTeX](https://github.com/busytex/busytex#license) under MIT. See [the matching build artifacts](https://github.com/TeXlyre/texlyre-busytex-build/releases/tag/build_wasm_46ebb6216a5c1fe63dd1dc885831d1a8cef2dc86_31802832436_1) for the engine and data files.
- The release includes [a later stream cleanup fix](https://github.com/TeXlyre/texlyre-busytex-build/blob/b94d6d2996bdd417aa3ace1ba31600f4a4060203/web/busytex_pipeline.js). The exact readable script is `core/busytex/busytex_pipeline.js`, which differs from that revision in trailing spaces.
- [TeX Live 2026.0 engine and linked libraries](https://github.com/TeX-Live/texlive-source/tree/f26cc5ed05a1f784d1e694fe5b9cfc3ce992c03d), [Expat 2.5.0](https://github.com/libexpat/libexpat/releases/download/R_2_5_0/expat-2.5.0.tar.gz), [Fontconfig 2.13.96](https://github.com/TeXlyre/texlyre-busytex-build/releases/download/fontconfig-2.13.96/fontconfig-2.13.96.tar.gz) and [Emscripten 5.0.4](https://github.com/emscripten-core/emscripten/tree/5.0.4). See `versions.txt` in the bundled compiler directory.
- [Original TeXlyre 1.4.1 release archive](https://github.com/TeXlyre/texlyre-busytex/releases/download/assets-v1.4.1/busytex-assets.tar.gz) with SHA-256 `4f63731fe4ec9238d877846074ab424350add6f6e956944def389e6752d2c78b`.

### Bibliographies

The [Biber build directory](https://github.com/TeXlyre/texlyre-busytex-build/tree/46ebb6216a5c1fe63dd1dc885831d1a8cef2dc86/biber) includes build instructions, the Perl patches and `fetch_sources.sh`. [The module manifest](https://github.com/TeXlyre/texlyre-busytex-build/blob/46ebb6216a5c1fe63dd1dc885831d1a8cef2dc86/biber/modules.txt) pins the 20 compiled CPAN modules, including Text::BibTeX with btparse. The [build workflow](https://github.com/TeXlyre/texlyre-busytex-build/blob/46ebb6216a5c1fe63dd1dc885831d1a8cef2dc86/.github/workflows/build-biber-wasm.yml) also uses the Ubuntu 24.04 Biber package for pure Perl modules packaged as source.

- [Biber 2.22](https://github.com/plk/biber/tree/v2.22) by François Charette and Philip Kime, Artistic License 2.0
- [Perl 5.38.2](https://www.cpan.org/src/5.0/perl-5.38.2.tar.gz) and [emPerl](https://github.com/haukex/emperl5/tree/327812babf4e9be6332919295097573852889fb1)
- [libxml2 2.9.14](https://download.gnome.org/sources/libxml2/2.9/libxml2-2.9.14.tar.xz) and [Sombok](https://github.com/hatukanezumi/sombok/tree/0098d85a037ef5c99a648a3669a077781a45e8cc)

### TeX Live

[TeX Live](https://tug.org/texlive/) is produced by TeX user groups. Individual package and font licenses apply. The app includes the upstream installation profile `core/busytex/texlive-recommended.profile` and the file list `texlive-recommended.txt` in the same directory. See the [2026 package tree](https://ftp.math.utah.edu/pub/tex/historic/systems/texlive/2026/texlive-20260301-texmf.tar.xz), [source archive](https://ftp.math.utah.edu/pub/tex/historic/systems/texlive/2026/texlive-20260301-source.tar.xz) and [TeX Catalogue](https://ctan.org/pkg). Individual packages contain their own copyright and licensing statements.

## Preparing a release

Run `node scripts/app-notices.mjs` after staging the app web files. It writes `THIRD-PARTY-NOTICES.txt` and the compiler notices under `.cache/app-web/`. It reads installed packages and local notices offline. The desktop shell and native components need their own notices alongside these files.

The [offline license texts](licenses/) come from the releases linked above. They include the Biber and Perl Artistic licenses, Expat, Fontconfig, libxml2, Emscripten and [LPPL 1.3c](https://www.latex-project.org/lppl/lppl-1-3c.txt). Sombok and Perl include GPL v1 in their copying files. The other GNU license texts come from the [GCC 15.1.0 source distribution](https://github.com/gcc-mirror/gcc/tree/releases/gcc-15.1.0) in `COPYING`, `COPYING3`, `COPYING.LIB` and `COPYING3.LIB`. The bundled licenses preserve their terms with line endings and trailing whitespace normalized. Each component’s own notice determines which terms apply.

Place a link to the exact tagged source and this source guide beside each binary download. Offer corresponding source, including build and install scripts, at no extra charge. Keep those links available and mirror the source if an upstream location becomes unavailable. Verify the package inventories, dependency versions, notices and source links again whenever the compiler changes. See [AGPL sections 1, 4–6 and 13](https://opensource.org/license/agpl-3.0), [the TeX Live redistribution guidelines](texlive-licenses.txt) and [LPPL 1.3c](https://www.latex-project.org/lppl/lppl-1-3c/).
