(function () {
  'use strict';
  var MOVES = window.STRETCH_MOVES || [];
  var FAV_KEY = 'stretch-library-move-fav';
  var $ = function (id) { return document.getElementById(id); };

  var FACETS = [
    { key: 'parts', el: 'f-parts', order: ['全身', '頸部', '肩膀', '胸部', '背部', '腰部', '手臂手腕', '髖部臀部', '大腿', '小腿足部'], get: function (m) { return m.parts; } },
    { key: 'type', el: 'f-type', order: ['靜態伸展', '動態伸展', '關節活動', '雙人協助'], get: function (m) { return [m.type]; } },
    { key: 'pose', el: 'f-pose', order: ['站姿', '坐椅子', '坐地板', '跪姿', '仰躺', '俯臥', '側躺'], get: function (m) { return [m.pose]; } },
    { key: 'gear', el: 'f-gear', order: ['徒手', '椅子', '牆面', '毛巾或彈力帶', '棍棒', '抗力球', '台階', '單槓'], get: function (m) { return [m.gear]; } },
    { key: 'level', el: 'f-level', order: ['入門', '進階'], get: function (m) { return [m.level]; } }
  ];
  var state = { q: '', favOnly: false, parts: {}, type: {}, pose: {}, gear: {}, level: {} };
  var favs = loadFavs();
  var shown = [], current = -1, lastFocus = null;

  function loadFavs() { try { return JSON.parse(localStorage.getItem(FAV_KEY)) || {}; } catch (e) { return {}; } }
  function saveFavs() { try { localStorage.setItem(FAV_KEY, JSON.stringify(favs)); } catch (e) { /* 無痕模式：收藏只留在這次瀏覽 */ } }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }
  function img(m, k) { return 'img/' + encodeURIComponent(m.id) + '-' + k + '.jpg'; }

  MOVES.forEach(function (m) {
    m.hay = [m.zh, m.en, m.muscle, m.type, m.pose, m.gear, m.level, m.tip].concat(m.parts, m.steps).join(' ').toLowerCase();
  });

  function selected(key) { return Object.keys(state[key]).filter(function (k) { return state[key][k]; }); }
  function matches(m, skipKey) {
    if (state.favOnly && !favs[m.id]) return false;
    if (state.q) {
      var words = state.q.toLowerCase().split(/\s+/).filter(Boolean);
      for (var i = 0; i < words.length; i++) if (m.hay.indexOf(words[i]) < 0) return false;
    }
    for (var f = 0; f < FACETS.length; f++) {
      var F = FACETS[f];
      if (F.key === skipKey) continue;
      var sel = selected(F.key);
      if (!sel.length) continue;
      var vals = F.get(m), hit = false;
      for (var j = 0; j < sel.length; j++) if (vals.indexOf(sel[j]) >= 0) { hit = true; break; }
      if (!hit) return false;
    }
    return true;
  }

  function renderChips() {
    FACETS.forEach(function (F) {
      var pool = MOVES.filter(function (m) { return matches(m, F.key); });
      $(F.el).innerHTML = F.order.map(function (name) {
        var n = pool.filter(function (m) { return F.get(m).indexOf(name) >= 0; }).length;
        var on = !!state[F.key][name];
        if (!n && !on) return '';
        return '<button type="button" class="chip" data-facet="' + F.key + '" data-val="' + esc(name) +
          '" aria-pressed="' + on + '">' + esc(name) + '<small>' + n + '</small></button>';
      }).join('');
    });
  }

  function cardHtml(m, i) {
    var fav = !!favs[m.id];
    return '<article class="card">' +
      '<button type="button" class="star" data-fav="' + esc(m.id) + '" aria-pressed="' + fav + '" aria-label="' +
        (fav ? '取消收藏' : '加入收藏') + '">' + (fav ? '★' : '☆') + '</button>' +
      '<button type="button" class="cardbtn" data-open="' + i + '" data-mid="' + esc(m.id) + '">' +
        '<div class="thumb"><img loading="lazy" alt="" src="' + img(m, m.art === 'ai' ? 2 : 1) + '">' +
        (m.art === 'ai' ? '<span class="badge ai">示意圖</span>' : '') +
        '<span class="badge" data-p="' + esc(m.parts[0]) + '">' + esc(m.parts[0]) + '</span></div>' +
        '<div class="cbody"><h3 class="ctitle">' + esc(m.zh) + '</h3>' +
        '<div class="cen">' + esc(m.en) + '</div>' +
        '<div class="cdose">' + esc(m.dose) + '</div>' +
        '<div class="ctags"><span class="tag k">' + esc(m.type) + '</span><span class="tag">' + esc(m.pose) + '</span>' +
          (m.gear !== '徒手' ? '<span class="tag">' + esc(m.gear) + '</span>' : '') +
          (m.level === '進階' ? '<span class="tag">進階</span>' : '') +
        '</div></div>' +
      '</button></article>';
  }

  function render() {
    shown = MOVES.filter(function (m) { return matches(m); });
    renderChips();
    // 沒選部位時依部位分區；選了部位或在搜尋時直接排成一區
    var html = '';
    if (!selected('parts').length && !state.q) {
      var idx = 0, ordered = [];
      FACETS[0].order.forEach(function (p) {
        var g = shown.filter(function (m) { return m.parts[0] === p; });
        if (!g.length) return;
        html += '<h2 class="sec" data-p="' + esc(p) + '">' + esc(p) + '<small>' + g.length + '</small></h2><div class="grid moves">' +
          g.map(function (m) { return cardHtml(m, idx++); }).join('') + '</div>';
        ordered = ordered.concat(g);
      });
      shown = ordered;
    } else if (shown.length) {
      html = '<div class="grid moves" style="margin-top:14px">' + shown.map(cardHtml).join('') + '</div>';
    }
    $('grid').innerHTML = html;
    $('empty').hidden = shown.length > 0;
    $('empty').textContent = state.favOnly && !Object.keys(favs).length
      ? '還沒有收藏。點動作右上角的 ☆ 就能加入收藏。'
      : '找不到符合的動作，換個關鍵字或清除篩選試試。';
    var filtered = state.q || state.favOnly || FACETS.some(function (F) { return selected(F.key).length; });
    $('count').textContent = filtered ? '符合 ' + shown.length + ' 個（共 ' + MOVES.length + ' 個）' : '全部 ' + MOVES.length + ' 個，依主要部位排列';
    $('clear').hidden = !filtered;
    var nFav = Object.keys(favs).length;
    $('favCount').textContent = nFav ? '(' + nFav + ')' : '';
    $('copyFav').hidden = !nFav;
    $('favOnly').setAttribute('aria-pressed', state.favOnly);
  }

  function toggleFav(id) { if (favs[id]) delete favs[id]; else favs[id] = 1; saveFavs(); }
  function toast(msg) {
    var t = $('toast');
    t.textContent = msg; t.hidden = false;
    clearTimeout(toast.timer);
    toast.timer = setTimeout(function () { t.hidden = true; }, 2200);
  }
  function copy(text, ok) {
    var done = function () { toast(ok); };
    var fallback = function () {
      var ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); done(); } catch (e) { toast('複製失敗，請手動複製'); }
      ta.remove();
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, fallback);
    else fallback();
  }
  function textOf(m) {
    return m.zh + '（' + m.type + '・' + m.pose + (m.gear !== '徒手' ? '・' + m.gear : '') + '）\n' +
      m.steps.map(function (s, i) { return (i + 1) + '. ' + s; }).join('\n') +
      '\n做多久：' + m.dose + '\n提醒：' + m.tip;
  }

  function openAt(i) {
    var m = shown[i];
    if (!m) return;
    if ($('modal').hidden) lastFocus = document.activeElement;
    current = i;
    $('m-img0').src = img(m, 0); $('m-img1').src = img(m, 1);
    $('m-box').classList.toggle('ai', m.art === 'ai');
    $('m-src').textContent = m.art === 'ai' ? '圖片：AI 生成的示意圖（ChatGPT），姿勢僅供參考，請以文字步驟為準。' : '照片：Free Exercise DB（公眾領域）。';
    $('m-img0').alt = m.zh + '：起始姿勢'; $('m-img1').alt = m.zh + '：完成姿勢';
    $('m-title').textContent = m.zh;
    $('m-en').textContent = m.en;
    $('m-steps').innerHTML = m.steps.map(function (s) { return '<li><span>' + esc(s) + '</span></li>'; }).join('');
    $('m-dose').textContent = m.dose;
    $('m-muscle').textContent = m.muscle;
    $('m-tip').textContent = m.tip;
    $('m-tags').innerHTML = '<span class="tag k">' + esc(m.type) + '</span>' +
      m.parts.concat([m.pose, m.gear, m.level]).map(function (t) { return '<span class="tag">' + esc(t) + '</span>'; }).join('');
    $('m-video').href = 'index.html?part=' + encodeURIComponent(m.parts[0]);
    $('m-video').textContent = '看「' + m.parts[0] + '」的影片';
    $('m-pos').textContent = (i + 1) + ' / ' + shown.length;
    $('m-prev').disabled = i === 0;
    $('m-next').disabled = i === shown.length - 1;
    syncModalFav();
    $('modal').hidden = false;
    $('modal').scrollTop = 0;
    document.body.style.overflow = 'hidden';
    if (location.hash !== '#m=' + m.id) history.replaceState(null, '', '#m=' + m.id);
    $('m-close').focus();
  }
  function syncModalFav() {
    var m = shown[current];
    if (!m) return;
    $('m-fav').textContent = favs[m.id] ? '★ 已收藏' : '☆ 收藏';
    $('m-fav').setAttribute('aria-pressed', !!favs[m.id]);
  }
  function closeModal() {
    if ($('modal').hidden) return;
    var id = shown[current] && shown[current].id;
    $('modal').hidden = true;
    document.body.style.overflow = '';
    history.replaceState(null, '', location.pathname + location.search);
    current = -1;
    render();
    var back = id && document.querySelector('[data-open][data-mid="' + id + '"]');
    if (back) back.focus(); else if (lastFocus && document.contains(lastFocus)) lastFocus.focus();
  }

  $('q').addEventListener('input', function (e) { state.q = e.target.value.trim(); render(); });
  $('favOnly').addEventListener('click', function () { state.favOnly = !state.favOnly; render(); });
  $('clear').addEventListener('click', function () {
    state.q = ''; state.favOnly = false;
    FACETS.forEach(function (F) { state[F.key] = {}; });
    $('q').value = ''; render();
  });
  $('copyFav').addEventListener('click', function () {
    var list = MOVES.filter(function (m) { return favs[m.id]; });
    copy('伸展動作清單（' + list.length + ' 個）\n\n' + list.map(textOf).join('\n\n'), '已複製 ' + list.length + ' 個動作的說明');
  });
  document.querySelector('.filters').addEventListener('click', function (e) {
    var b = e.target.closest('.chip');
    if (!b) return;
    var f = b.dataset.facet, val = b.dataset.val;
    state[f][val] = !state[f][val];
    render();
    var again = document.querySelector('.chip[data-facet="' + f + '"][data-val="' + val + '"]');
    if (again && e.isTrusted) again.focus();
  });
  $('grid').addEventListener('click', function (e) {
    var s = e.target.closest('[data-fav]');
    if (s) {
      toggleFav(s.dataset.fav);
      if (state.favOnly) { render(); return; }
      var on = !!favs[s.dataset.fav];
      s.setAttribute('aria-pressed', on);
      s.setAttribute('aria-label', on ? '取消收藏' : '加入收藏');
      s.textContent = on ? '★' : '☆';
      var n = Object.keys(favs).length;
      $('favCount').textContent = n ? '(' + n + ')' : '';
      $('copyFav').hidden = !n;
      return;
    }
    var o = e.target.closest('[data-open]');
    if (o) openAt(+o.dataset.open);
  });
  $('m-close').addEventListener('click', closeModal);
  $('modal').addEventListener('click', function (e) { if (e.target === $('modal')) closeModal(); });
  $('m-prev').addEventListener('click', function () { openAt(current - 1); });
  $('m-next').addEventListener('click', function () { openAt(current + 1); });
  $('m-fav').addEventListener('click', function () { toggleFav(shown[current].id); syncModalFav(); });
  $('m-copy').addEventListener('click', function () { copy(textOf(shown[current]), '已複製動作說明'); });
  document.addEventListener('keydown', function (e) {
    if ($('modal').hidden) return;
    if (e.key === 'Escape') closeModal();
    else if (e.key === 'ArrowLeft' && current > 0) openAt(current - 1);
    else if (e.key === 'ArrowRight' && current < shown.length - 1) openAt(current + 1);
  });

  $('total').textContent = MOVES.length;
  $('s-free').textContent = MOVES.filter(function (m) { return m.gear === '徒手'; }).length;
  $('s-easy').textContent = MOVES.filter(function (m) { return m.level === '入門'; }).length;
  $('s-chair').textContent = MOVES.filter(function (m) { return m.pose === '坐椅子'; }).length;
  render();

  // 分享連結 #m=動作ID 直接開啟
  var h = /^#m=(.+)$/.exec(location.hash);
  if (h) {
    var want = decodeURIComponent(h[1]);
    for (var i = 0; i < shown.length; i++) if (shown[i].id === want) { openAt(i); break; }
  }
})();
