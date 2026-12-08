# guil
# Видеосайт на Bunny Stream

Статический сайт (HTML/CSS/JS) + одна serverless-функция Netlify, которая безопасно запрашивает список видео у Bunny Stream. HLS-плеер на hls.js: выбор качества, скорость, запоминание позиции, прямые ссылки на видео (`#id`), поиск и сортировка.

## 1. Bunny Stream
1. Bunny dashboard → **Stream** → создайте Video Library и загрузите видео.
2. В библиотеке откройте **API** и скопируйте **Library ID** и **API Key** (ключ именно библиотеки Stream, не аккаунта).
3. В **Encoding / CDN** скопируйте **CDN Hostname** вида `vz-xxxxxxxx-xxx.b-cdn.net`.
4. (Рекомендуется) В **Security → Allowed Referrers** добавьте домен вашего сайта (и `localhost` для разработки).

## 2. GitHub
```bash
git init
git add .
git commit -m "Initial commit"
git branch -M main
git remote add origin https://github.com/<ваш-логин>/<репозиторий>.git
git push -u origin main
```

## 3. Хостинг (Netlify, бесплатно)
1. Netlify → **Add new site → Import from Git** → выберите репозиторий. Build command оставьте пустым, publish directory — `.` (всё уже есть в `netlify.toml`).
2. **Site settings → Environment variables** — добавьте `BUNNY_LIBRARY_ID`, `BUNNY_API_KEY`, `BUNNY_CDN_HOSTNAME` (см. `.env.example`).
3. Сделайте **Deploy**. Каждый `git push` в `main` будет деплоиться автоматически.

## Локальный запуск
```bash
npm i -g netlify-cli
cp .env.example .env   # заполните значения
netlify dev
```
Откройте адрес из консоли (обычно http://localhost:8888).

> API-ключ никогда не попадает в браузер — он используется только в `netlify/functions/videos.js`.
