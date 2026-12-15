(() => {
  'use strict';

  if (window.__TIK2TEXT_PROFILE_COLLECTOR__) return;
  window.__TIK2TEXT_PROFILE_COLLECTOR__ = true;

  const parser = globalThis.Tik2TextProfileParser;
  if (!parser) return;

  const MAX_SELECT = 10;
  const MAX_CACHED_PROFILES = 20;
  const POST_CONTAINER_SELECTORS = [
    '[data-e2e="user-post-list"]',
  ];
  const EXCLUDED_ANCESTOR_SELECTOR = 'aside, nav, header, footer, [data-e2e="user-like-list"], [data-e2e*="recommend"], [data-e2e*="related"]';

  let currentProfileKey = '';
  const profileCache = new Map();
  const knownOwnerByVideoId = new Map();
  let videosById = new Map();
  let selectedIds = new Set();
  let drawerOpen = false;
  let needsRender = true;
  let renderTimer = null;

  function getOrCreateProfileState(profileKey) {
    let state = profileCache.get(profileKey);
    if (state) {
      // Refresh LRU position.
      profileCache.delete(profileKey);
      profileCache.set(profileKey, state);
      return state;
    }
    state = { videosById: new Map(), selectedIds: new Set() };
    profileCache.set(profileKey, state);
    while (profileCache.size > MAX_CACHED_PROFILES) {
      const oldestKey = profileCache.keys().next().value;
      const evicted = profileCache.get(oldestKey);
      profileCache.delete(oldestKey);
      if (evicted) {
        for (const id of evicted.videosById.keys()) {
          if (knownOwnerByVideoId.get(id) === oldestKey) {
            knownOwnerByVideoId.delete(id);
          }
        }
      }
    }
    return state;
  }

  function findScanRoot() {
    for (const selector of POST_CONTAINER_SELECTORS) {
      const el = document.querySelector(selector);
      if (el) return el;
    }
    return null;
  }

  function scanDomAnchors() {
    const root = findScanRoot();
    if (!root) return [];
    const anchors = root.querySelectorAll('a[href*="/video/"], a[href*="modal_id="]');
    const items = [];
    for (const a of anchors) {
      const excluded = typeof a.closest === 'function' && !!a.closest(EXCLUDED_ANCESTOR_SELECTOR);
      const img = a.querySelector('img');
      items.push({
        href: a.getAttribute('href') || '',
        imgAlt: img?.getAttribute('alt') || '',
        title: a.getAttribute('title') || '',
        text: a.querySelector('p')?.textContent || a.textContent || '',
        excluded,
      });
    }
    return parser.extractProfileVideosFromAnchors(items, location.origin);
  }

  // Mount isolated Shadow DOM UI
  const host = document.createElement('div');
  host.id = 'tik2text-profile-root';
  const shadow = host.attachShadow({ mode: 'open' });

  const style = document.createElement('style');
  style.textContent = `
    :host { all: initial; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", sans-serif; }
    .fab {
      position: fixed; right: 20px; bottom: 24px; z-index: 2147483640;
      display: none; align-items: center; gap: 8px;
      padding: 10px 16px; border-radius: 999px; border: 1px solid rgba(16,229,153,0.45);
      background: linear-gradient(135deg, #0d1726 0%, #10262b 100%);
      color: #f1f5f9; font-size: 13px; font-weight: 700; cursor: pointer;
      box-shadow: 0 10px 28px rgba(0,0,0,0.45), 0 0 16px rgba(16,229,153,0.18);
      transition: transform 0.15s ease, border-color 0.15s ease;
    }
    .fab.visible { display: inline-flex; }
    .fab:hover { transform: translateY(-2px); border-color: #10e599; }
    .fab-dot { width: 8px; height: 8px; border-radius: 50%; background: #10e599; box-shadow: 0 0 8px #10e599; }
    .fab-badge {
      padding: 2px 7px; border-radius: 999px; background: rgba(16,229,153,0.18);
      color: #6ee7b7; font-size: 11px; font-weight: 700;
    }
    .drawer {
      position: fixed; top: 16px; right: 16px; bottom: 16px; width: 340px; max-width: calc(100vw - 32px);
      z-index: 2147483641; display: none; flex-direction: column;
      background: #0a101d; color: #f1f5f9; border-radius: 18px;
      border: 1px solid rgba(16,229,153,0.3);
      box-shadow: 0 20px 50px rgba(0,0,0,0.65); overflow: hidden;
    }
    .drawer.open { display: flex; }
    .head {
      padding: 14px 16px 10px; border-bottom: 1px solid rgba(255,255,255,0.08);
      display: flex; align-items: center; justify-content: space-between; gap: 8px;
      background: linear-gradient(180deg, rgba(16,229,153,0.08) 0%, transparent 100%);
    }
    .head-title { font-size: 14px; font-weight: 800; color: #fff; margin: 0; }
    .head-sub { font-size: 11px; color: #94a3b8; margin: 2px 0 0; }
    .close-btn {
      width: 28px; height: 28px; border-radius: 8px; border: 1px solid rgba(255,255,255,0.12);
      background: rgba(255,255,255,0.05); color: #cbd5e1; font-size: 16px; cursor: pointer;
      display: grid; place-items: center;
    }
    .close-btn:hover { background: rgba(255,255,255,0.12); color: #fff; }
    .toolbar {
      padding: 8px 14px; display: flex; align-items: center; gap: 6px;
      border-bottom: 1px solid rgba(255,255,255,0.06); background: rgba(255,255,255,0.02);
    }
    .tool-btn {
      padding: 5px 9px; border-radius: 8px; border: 1px solid rgba(255,255,255,0.12);
      background: rgba(255,255,255,0.04); color: #cbd5e1; font-size: 11px; font-weight: 600; cursor: pointer;
    }
    .tool-btn:hover { border-color: rgba(16,229,153,0.45); color: #fff; }
    .counter { margin-left: auto; font-size: 11px; color: #6ee7b7; font-weight: 700; }
    .notice {
      padding: 6px 14px; font-size: 11px; color: #fcd34d; background: rgba(251,191,36,0.1);
      border-bottom: 1px solid rgba(251,191,36,0.2); display: none;
    }
    .notice.show { display: block; }
    .list { flex: 1; overflow-y: auto; padding: 8px 12px; display: flex; flex-direction: column; gap: 6px; }
    .empty { padding: 28px 12px; text-align: center; color: #94a3b8; font-size: 12px; line-height: 1.6; }
    .item {
      display: flex; align-items: flex-start; gap: 10px; padding: 9px 10px; border-radius: 11px;
      border: 1px solid rgba(255,255,255,0.08); background: rgba(255,255,255,0.03);
      cursor: pointer; transition: border-color 0.12s ease, background 0.12s ease;
    }
    .item:hover { border-color: rgba(16,229,153,0.35); background: rgba(255,255,255,0.06); }
    .item.checked { border-color: rgba(16,229,153,0.65); background: rgba(16,229,153,0.09); }
    .item input[type="checkbox"] { margin-top: 2px; accent-color: #10e599; width: 15px; height: 15px; cursor: pointer; flex: none; }
    .item-body { min-width: 0; flex: 1; }
    .item-title {
      font-size: 12px; line-height: 1.45; color: #f1f5f9;
      display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
      word-break: break-word;
    }
    .item-id { margin-top: 3px; font-size: 10px; color: #64748b; font-family: ui-monospace, monospace; }
    .foot {
      padding: 12px 14px; border-top: 1px solid rgba(255,255,255,0.08);
      background: rgba(5,10,18,0.85); display: flex; flex-direction: column; gap: 6px;
    }
    .cta {
      width: 100%; padding: 10px 14px; border-radius: 11px; border: none;
      background: linear-gradient(135deg, #10e599 0%, #22d3ee 100%);
      color: #04130e; font-size: 13px; font-weight: 800; cursor: pointer;
    }
    .cta:disabled { opacity: 0.4; cursor: not-allowed; }
    .foot-tip { font-size: 11px; color: #94a3b8; text-align: center; }
  `;

  const fab = document.createElement('button');
  fab.type = 'button';
  fab.className = 'fab';
  fab.innerHTML = '<span class="fab-dot"></span><span>Tik2Text 批量选视频</span><span class="fab-badge" id="fabCount">0</span>';

  const drawer = document.createElement('aside');
  drawer.className = 'drawer';
  drawer.setAttribute('aria-label', 'Tik2Text 博主视频勾选面板');
  drawer.innerHTML = `
    <div class="head">
      <div>
        <h3 class="head-title">Tik2Text 博主视频采集</h3>
        <p class="head-sub" id="subInfo">向下滚动页面可加载更多视频</p>
      </div>
      <button type="button" class="close-btn" id="closeBtn" aria-label="关闭">×</button>
    </div>
    <div class="toolbar">
      <button type="button" class="tool-btn" id="selectTopBtn">选前 10 条</button>
      <button type="button" class="tool-btn" id="clearBtn">清空</button>
      <button type="button" class="tool-btn" id="refreshBtn">刷新</button>
      <span class="counter" id="counter">已选 0 / 10</span>
    </div>
    <div class="notice" id="noticeBox" role="status"></div>
    <div class="list" id="videoList"></div>
    <div class="foot">
      <button type="button" class="cta" id="importBtn" disabled>请先勾选视频</button>
      <span class="foot-tip">每批最多 10 条 · 勾选后自动导入 Tik2Text 网页版</span>
    </div>
  `;

  shadow.append(style, fab, drawer);

  const fabCount = shadow.getElementById('fabCount');
  const subInfo = shadow.getElementById('subInfo');
  const counterEl = shadow.getElementById('counter');
  const noticeBox = shadow.getElementById('noticeBox');
  const listEl = shadow.getElementById('videoList');
  const importBtn = shadow.getElementById('importBtn');

  function showNotice(msg) {
    noticeBox.textContent = msg;
    noticeBox.classList.toggle('show', !!msg);
  }

  function updateSummary() {
    const count = selectedIds.size;
    fabCount.textContent = String(videosById.size);
    subInfo.textContent = `当前博主已累计识别 ${videosById.size} 条视频 · 向下滚动加载更多`;
    counterEl.textContent = `已选 ${count} / ${MAX_SELECT}`;
    importBtn.disabled = count === 0;
    if (count === 0) {
      importBtn.textContent = '请先勾选视频';
    } else if (count === 1) {
      importBtn.textContent = '提取这 1 条视频文案 →';
    } else {
      importBtn.textContent = `导入 Tik2Text 批量提取（${count} 条）→`;
    }
  }

  function renderList() {
    listEl.innerHTML = '';
    if (!videosById.size) {
      const empty = document.createElement('div');
      empty.className = 'empty';
      empty.textContent = '暂未检测到已渲染的博主视频。请等待页面加载完成或向下滚动后点「刷新」。';
      listEl.append(empty);
      updateSummary();
      return;
    }

    for (const v of videosById.values()) {
      const checked = selectedIds.has(v.id);
      const row = document.createElement('label');
      row.className = 'item' + (checked ? ' checked' : '');

      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = checked;
      cb.addEventListener('change', () => {
        showNotice('');
        if (cb.checked) {
          if (selectedIds.size >= MAX_SELECT) {
            cb.checked = false;
            showNotice(`单批最多选择 ${MAX_SELECT} 条视频，可分批导入。`);
            return;
          }
          selectedIds.add(v.id);
          row.classList.add('checked');
        } else {
          selectedIds.delete(v.id);
          row.classList.remove('checked');
        }
        updateSummary();
      });

      const body = document.createElement('div');
      body.className = 'item-body';
      const titleEl = document.createElement('div');
      titleEl.className = 'item-title';
      titleEl.textContent = v.title;
      const idEl = document.createElement('div');
      idEl.className = 'item-id';
      idEl.textContent = `ID: ${v.id}`;
      body.append(titleEl, idEl);

      row.append(cb, body);
      listEl.append(row);
    }
    needsRender = false;
    updateSummary();
  }

  function setDrawerOpen(open) {
    drawerOpen = open && !!currentProfileKey;
    drawer.classList.toggle('open', drawerOpen);
    fab.classList.toggle('visible', !!currentProfileKey && !drawerOpen);
    if (drawerOpen) {
      rescan();
      if (needsRender) renderList();
    }
  }

  function syncRouteState() {
    const nextKey = parser.getProfileKeyFromPathname(location.pathname);
    if (nextKey === currentProfileKey) return !!currentProfileKey;

    currentProfileKey = nextKey;
    needsRender = true;
    showNotice('');

    if (!currentProfileKey) {
      videosById = new Map();
      selectedIds = new Set();
      setDrawerOpen(false);
      return false;
    }

    const state = getOrCreateProfileState(currentProfileKey);
    videosById = state.videosById;
    selectedIds = state.selectedIds;

    setDrawerOpen(location.hash === '#tik2text-collect');
    return true;
  }

  function scheduleRender() {
    clearTimeout(renderTimer);
    renderTimer = setTimeout(() => {
      if (drawerOpen && needsRender) {
        renderList();
      } else {
        fabCount.textContent = String(videosById.size);
      }
    }, 120);
  }

  function rescan(immediateRender = true) {
    if (!syncRouteState()) return;
    const scanned = scanDomAnchors().filter((item) => {
      const owner = knownOwnerByVideoId.get(item.id);
      return !owner || owner === currentProfileKey;
    });
    const changed = parser.mergeProfileVideos(videosById, scanned);
    for (const item of scanned) {
      if (!knownOwnerByVideoId.has(item.id)) {
        knownOwnerByVideoId.set(item.id, currentProfileKey);
      }
    }
    if (changed) {
      needsRender = true;
      if (immediateRender) {
        if (drawerOpen) renderList();
        else fabCount.textContent = String(videosById.size);
      } else {
        fabCount.textContent = String(videosById.size);
        if (drawerOpen) scheduleRender();
      }
    } else if (needsRender && drawerOpen && immediateRender) {
      renderList();
    } else {
      fabCount.textContent = String(videosById.size);
    }
  }

  fab.addEventListener('click', () => setDrawerOpen(true));
  shadow.getElementById('closeBtn').addEventListener('click', () => setDrawerOpen(false));
  shadow.getElementById('refreshBtn').addEventListener('click', () => {
    showNotice('');
    rescan();
  });
  shadow.getElementById('clearBtn').addEventListener('click', () => {
    selectedIds.clear();
    showNotice('');
    renderList();
  });
  shadow.getElementById('selectTopBtn').addEventListener('click', () => {
    selectedIds.clear();
    showNotice('');
    let count = 0;
    for (const v of videosById.values()) {
      selectedIds.add(v.id);
      count += 1;
      if (count >= MAX_SELECT) break;
    }
    renderList();
  });

  importBtn.addEventListener('click', () => {
    const urls = [];
    for (const id of selectedIds) {
      const item = videosById.get(id);
      if (item) urls.push(item.url);
    }
    if (!urls.length) return;
    importBtn.disabled = true;
    importBtn.textContent = '正在跳转到 Tik2Text…';
    chrome.runtime.sendMessage({ type: 'OPEN_BATCH_IMPORT', urls }, (resp) => {
      if (chrome.runtime.lastError || !resp?.ok) {
        showNotice('跳转失败，请刷新页面后重试。');
        updateSummary();
        return;
      }
      updateSummary();
      setDrawerOpen(false);
    });
  });

  chrome.runtime?.onMessage?.addListener((msg, _sender, sendResponse) => {
    if (msg?.type === 'OPEN_PROFILE_DRAWER') {
      if (syncRouteState()) {
        setDrawerOpen(true);
        sendResponse({ ok: true, count: videosById.size });
      } else {
        sendResponse({ ok: false, error: 'not_profile_page' });
      }
    }
  });

  const mount = () => {
    if (!document.getElementById('tik2text-profile-root') && document.body) {
      document.body.appendChild(host);
      rescan();
    }
  };

  if (document.body) {
    mount();
  } else {
    document.addEventListener('DOMContentLoaded', mount, { once: true });
  }

  window.addEventListener('popstate', rescan);
  window.addEventListener('hashchange', rescan);
  setInterval(() => {
    if (parser.getProfileKeyFromPathname(location.pathname) !== currentProfileKey) {
      rescan();
    }
  }, 500);

  const observer = new MutationObserver(() => {
    const routeKey = parser.getProfileKeyFromPathname(location.pathname);
    if (!currentProfileKey && !routeKey) return;
    // Scan immediately so scrolled-in cards are bound to the current creator before any SPA navigation;
    // only the drawer DOM re-render is debounced.
    rescan(false);
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });
})();
