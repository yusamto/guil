// Прокси к Bunny Stream API. API-ключ хранится только на сервере (переменные окружения Netlify).
const json = (statusCode, body, extraHeaders) => ({
  statusCode,
  headers: Object.assign({ 'Content-Type': 'application/json; charset=utf-8' }, extraHeaders || {}),
  body: JSON.stringify(body)
});

exports.handler = async () => {
  const lib = process.env.BUNNY_LIBRARY_ID;
  const key = process.env.BUNNY_API_KEY;
  const host = (process.env.BUNNY_CDN_HOSTNAME || '').replace(/^https?:\/\//, '').replace(/\/+$/, '');

  if (!lib || !key || !host) {
    return json(500, { error: 'Не заданы BUNNY_LIBRARY_ID, BUNNY_API_KEY или BUNNY_CDN_HOSTNAME' });
  }

  try {
    const url = new URL('https://video.bunnycdn.com/library/' + encodeURIComponent(lib) + '/videos');
    url.searchParams.set('page', '1');
    url.searchParams.set('itemsPerPage', '100');
    url.searchParams.set('orderBy', 'date');

    const res = await fetch(url, { headers: { AccessKey: key, accept: 'application/json' } });
    if (!res.ok) {
      return json(502, { error: 'Bunny API вернул ' + res.status + '. Проверьте ID библиотеки и API-ключ.' });
    }
    const data = await res.json();

    const items = (data.items || [])
      // 3 = транскодируется (уже воспроизводимо), 4 = готово
      .filter((v) => v.status === 3 || v.status === 4)
      .map((v) => ({
        id: v.guid,
        title: v.title || 'Без названия',
        length: v.length || 0,
        views: v.views || 0,
        date: v.dateUploaded,
        thumb: 'https://' + host + '/' + v.guid + '/' + (v.thumbnailFileName || 'thumbnail.jpg'),
        hls: 'https://' + host + '/' + v.guid + '/playlist.m3u8'
      }));

    return json(200, { items }, { 'Cache-Control': 'public, max-age=60' });
  } catch (e) {
    return json(500, { error: 'Ошибка сервера: ' + e.message });
  }
};
