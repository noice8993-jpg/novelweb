# NovelWeb

Cozy novel reader — frontend ringan + scraper proxy untuk NovelBin.

## Fitur
- Hot / Latest / Completed / Popular dengan paging
- Pencarian & filter genre
- Halaman detail novel + daftar chapter
- Reader dengan setting font, ukuran, line-height, tema (light/sepia/dark)
- Bookmark & history (localStorage)
- Image proxy untuk bypass hotlink
- Cache persisten + throttle upstream

## Stack
HTML/CSS/JS vanilla + Express + Cheerio.

## Jalanin
```bash
npm install
node server.js
```
Buka `http://localhost:3000`.

## Struktur
```
public/        # frontend statis
  index.html   # home (hot/latest/completed/popular)
  novel.html   # detail novel
  read.html    # reader
  library.html # bookmark + history
  css/style.css
  js/
server.js      # express + scraper + cache + image proxy
```
