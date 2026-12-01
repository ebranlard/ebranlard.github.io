# ebranlard.github.io

Work portfolio of Emmanuel Branlard: research lab, teaching, books, apps and software, OuiWind LLC.
Plain static HTML + CSS (no build step, no framework): edit a file, refresh the browser.

## Structure

| URL | File | Content |
|---|---|---|
| `/` | `index.html` | home: bio, at a glance, news, links |
| `/research/` | `research/index.html` | research thrusts with figures, group, funding, selected publications |
| `/teaching/` | `teaching/index.html` | courses, workshops, class demos, books (`#books`) |
| `/apps/` | `apps/index.html` | open-source software, wind energy apps, misc apps |
| `/consulting/` | `consulting/index.html` | OuiWind LLC |
| `/viz3Danim/`, `/chopsticks/`, `/fft-decomposition/` | unchanged | the apps (viz3Danim is a git submodule) |
| `/books/` | `books/index.html` | redirect to `/teaching/#books` (keeps old links alive) |

Shared files: `assets/css/theme.css` (all colors, fonts, sizes), `assets/css/style.css` (layout), `assets/img/` (figures).
The top navigation and the footer are repeated in each page between the `<!-- nav:start/end -->` and `<!-- footer:start/end -->` comments:
change them in all five pages (and `404.html`) when you add a page.

## Retheme

Open `assets/css/theme.css` and change the CSS variables at the top (`--color-accent`, `--color-hero-from`/`--color-hero-to`,
`--font-body`, `--font-size-base`, `--content-width`, ...). A dark scheme for visitors whose OS is in dark mode is in the second block.

## TODO placeholders

Yellow `TODO:` badges mark content that still has to be written or confirmed. To hide them all, set `--todo-display: none;` in `theme.css`.
To list them: `grep -rn 'class="todo"' --include=index.html .`

## Local preview

```bash
python -m http.server 8000   # then open http://localhost:8000
```

[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20me%20a%20coffee-FFDD00?logo=buy-me-a-coffee&logoColor=black)](https://www.buymeacoffee.com/hTpOQGl)


## Dev notes

To update viz3danim live version:

```bash
git clone 
git submodule init
git submodule update
cd viz3danim
git fetch
git pull origin main
cd ..
git add .
git commit 
```
