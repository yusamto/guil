(function () {
  'use strict';

  var $ = function (s) { return document.querySelector(s); };
  var grid = $('#grid'), statusEl = $('#status'), video = $('#video');
  var section = $('#player-section'), qualitySel = $('#quality'), speedSel = $('#speed');
  var searchEl = $('#search'), sortEl = $('#sort'), errEl = $('#player-error');

  var allVideos = [];
  var hls = null;
  var current = null;
  var lastSave = 0;

  $('#year').textContent = new Date().getFullYear();

  function fmtTime(sec) {
    sec = Math.max(0, Math.floor(sec || 0));
    var h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    var mm = h ? String(m).padStart(2, '0') : String(m);
    return (h ? h + ':' : '') + mm + ':' + String(s).padStart(2, '0');
  }
  function fmtDate(iso) {
    var d = new Date(iso);
    return isNaN(d) ? '' : d.toLocaleDateString('ru-RU', { year: 'numeric', month: 'long', day: 'numeric' });
  }
  function store(key, val) { try { if (val === null) localStorage.removeItem(key); else localStorage.setItem(key, String(val)); } catch (e) {} }
  function load(key) { try { return localStorage.getItem(key); } catch (e) { return null; } }

  // ---------- Список видео ----------
  function fetchVideos() {
    fetch('/api/videos')
      .then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (d) {
          if (!r.ok) throw new Error(d.error || 'HTTP ' + r.status);
          return d;
        });
      })
      .then(function (d) {
        allVideos = d.items || [];
        render();
        openFromHash();
      })
      .catch(function (e) {
        statusEl.textContent = 'Не удалось загрузить видео: ' + e.message;
      });
  }

  function render() {
    var q = searchEl.value.trim().toLowerCase();
    var list = allVideos.filter(function (v) { return !q || v.title.toLowerCase().indexOf(q) !== -1; });
    var mode = sortEl.value;
    list.sort(function (a, b) {
      if (mode === 'old') return new Date(a.date) - new Date(b.date);
      if (mode === 'views') return b.views - a.views;
      if (mode === 'title') return a.title.localeCompare(b.title, 'ru');
      return new Date(b.date) - new Date(a.date);
    });

    grid.textContent = '';
    statusEl.hidden = list.length > 0;
    if (!list.length) statusEl.textContent = allVideos.length ? 'Ничего не найдено.' : 'Видео пока нет.';

    list.forEach(function (v) {
      var card = document.createElement('button');
      card.type = 'button';
      card.className = 'card' + (current && current.id === v.id ? ' active' : '');
      card.addEventListener('click', function () { play(v); });

      var thumb = document.createElement('div');
      thumb.className = 'thumb';
      var img = document.createElement('img');
      img.loading = 'lazy';
      img.alt = '';
      img.src = v.thumb;
      img.addEventListener('error', function () { img.style.visibility = 'hidden'; });
      var dur = document.createElement('span');
      dur.className = 'dur';
      dur.textContent = fmtTime(v.length);
      thumb.appendChild(img);
      thumb.appendChild(dur);

      var info = document.createElement('div');
      info.className = 'info';
      var h = document.createElement('h3');
      h.textContent = v.title;
      var p = document.createElement('p');
      p.textContent = v.views + ' просм. · ' + fmtDate(v.date);
      info.appendChild(h);
      info.appendChild(p);

      card.appendChild(thumb);
      card.appendChild(info);
      grid.appendChild(card);
    });
  }

  // ---------- Плеер ----------
  function destroyHls() {
    if (hls) { hls.destroy(); hls = null; }
  }

  function showError(msg) {
    errEl.textContent = msg;
    errEl.hidden = !msg;
  }

  function buildQuality() {
    qualitySel.textContent = '';
    var auto = document.createElement('option');
    auto.value = '-1';
    auto.textContent = 'Авто';
    qualitySel.appendChild(auto);
    if (!hls) return;
    hls.levels.forEach(function (lvl, i) {
      var o = document.createElement('option');
      o.value = String(i);
      o.textContent = (lvl.height ? lvl.height + 'p' : Math.round(lvl.bitrate / 1000) + ' kbps');
      qualitySel.appendChild(o);
    });
  }

  function play(v, fromHash) {
    current = v;
    showError('');
    destroyHls();
    section.hidden = false;
    $('#now-title').textContent = v.title;
    $('#now-meta').textContent = v.views + ' просмотров · ' + fmtDate(v.date);
    document.title = v.title;
    if (!fromHash) history.replaceState(null, '', '#' + encodeURIComponent(v.id));
    video.poster = v.thumb;

    var saved = parseFloat(load('pos:' + v.id));
    var startAt = isFinite(saved) && saved > 5 && saved < v.length - 10 ? saved : 0;

    function resume() {
      if (startAt) { try { video.currentTime = startAt; } catch (e) {} }
      video.removeEventListener('loadedmetadata', resume);
    }
    video.addEventListener('loadedmetadata', resume);

    if (window.Hls && Hls.isSupported()) {
      hls = new Hls({ enableWorker: true });
      hls.on(Hls.Events.MANIFEST_PARSED, function () {
        buildQuality();
        video.playbackRate = parseFloat(speedSel.value);
        var p = video.play();
        if (p && p.catch) p.catch(function () { /* автозапуск заблокирован браузером — пользователь нажмёт Play */ });
      });
      hls.on(Hls.Events.ERROR, function (ev, data) {
        if (!data.fatal) return;
        if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
          showError('Ошибка сети. Пробую переподключиться…');
          hls.startLoad();
        } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
          hls.recoverMediaError();
        } else {
          showError('Не удалось воспроизвести видео. Проверьте настройки Bunny (Hotlink Protection / CDN hostname).');
          destroyHls();
        }
      });
      hls.loadSource(v.hls);
      hls.attachMedia(video);
    } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = v.hls; // Safari / iOS
      var p2 = video.play();
      if (p2 && p2.catch) p2.catch(function () {});
    } else {
      showError('Ваш браузер не поддерживает воспроизведение HLS.');
    }

    section.scrollIntoView({ behavior: 'smooth', block: 'start' });
    render();
  }

  function closePlayer() {
    video.pause();
    destroyHls();
    video.removeAttribute('src');
    video.load();
    section.hidden = true;
    current = null;
    document.title = 'Моё видео';
    history.replaceState(null, '', location.pathname + location.search);
    render();
  }

  function openFromHash() {
    var id = decodeURIComponent(location.hash.slice(1));
    if (!id) return;
    var v = allVideos.filter(function (x) { return x.id === id; })[0];
    if (v) play(v, true);
  }

  // ---------- События ----------
  qualitySel.addEventListener('change', function () { if (hls) hls.currentLevel = parseInt(qualitySel.value, 10); });
  speedSel.addEventListener('change', function () { video.playbackRate = parseFloat(speedSel.value); });
  $('#close-player').addEventListener('click', closePlayer);
  $('#logo').addEventListener('click', function (e) { e.preventDefault(); if (current) closePlayer(); window.scrollTo(0, 0); });
  $('#copy-link').addEventListener('click', function () {
    var btn = this;
    var done = function () { btn.textContent = 'Скопировано ✓'; setTimeout(function () { btn.textContent = 'Скопировать ссылку'; }, 1500); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(location.href).then(done, function () {});
    else done();
  });
  searchEl.addEventListener('input', render);
  sortEl.addEventListener('change', render);
  window.addEventListener('hashchange', openFromHash);

  video.addEventListener('timeupdate', function () {
    if (!current) return;
    var now = Date.now();
    if (now - lastSave > 3000) { lastSave = now; store('pos:' + current.id, video.currentTime); }
  });
  video.addEventListener('ended', function () { if (current) store('pos:' + current.id, null); });

  fetchVideos();
})();
