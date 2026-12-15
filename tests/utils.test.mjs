import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  MAX_BATCH_SELECTION,
  STORAGE_BATCH_IMPORT_KEY,
  STORAGE_LANG_KEY,
  buildAudioUploadUrl,
  buildBatchImportUrl,
  buildBatchStorageKey,
  buildDouyinUserSearchUrl,
  buildTargetUrl,
  extractDouyinProfileUrl,
  extractSupportedVideoUrl,
  getSavedLang,
  resolveLang,
  setSavedLang,
} from '../src/utils.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

test('extractSupportedVideoUrl extracts and cleans TikTok video URL', () => {
  const input = 'Check this out https://www.tiktok.com/@creator/video/7438291048291048?is_from_webapp=1&sender_device=pc';
  const result = extractSupportedVideoUrl(input);
  assert.equal(result.platform, 'tiktok');
  assert.equal(result.url, 'https://www.tiktok.com/@creator/video/7438291048291048');
});

test('extractSupportedVideoUrl keeps TikTok shortlinks and strips trailing CJK punctuation', () => {
  const shortlink = extractSupportedVideoUrl('https://vm.tiktok.com/ZM8abc123/');
  assert.equal(shortlink.platform, 'tiktok');
  assert.equal(shortlink.url, 'https://vm.tiktok.com/ZM8abc123/');

  const cjkPunct = extractSupportedVideoUrl('看这个视频 https://v.douyin.com/iR8K92mQ/。');
  assert.equal(cjkPunct.platform, 'douyin');
  assert.equal(cjkPunct.url, 'https://v.douyin.com/iR8K92mQ/');

  const cjkGlued = extractSupportedVideoUrl('7.48 复制打开抖音 https://v.douyin.com/iR8K92mQ/复制此链接');
  assert.equal(cjkGlued.platform, 'douyin');
  assert.equal(cjkGlued.url, 'https://v.douyin.com/iR8K92mQ/');
});

test('extractSupportedVideoUrl skips earlier non-video URLs and finds later valid video link', () => {
  const multi = extractSupportedVideoUrl('参考文档 https://example.com/guide 和推荐页 https://www.tiktok.com/foryou 还有这个 https://v.douyin.com/iR8K92mQ/！');
  assert.equal(multi.platform, 'douyin');
  assert.equal(multi.url, 'https://v.douyin.com/iR8K92mQ/');
});

test('extractSupportedVideoUrl rejects TikTok feed/profile and Douyin homepage/profile pages', () => {
  for (const invalidUrl of [
    'https://www.tiktok.com/',
    'https://www.tiktok.com/foryou',
    'https://www.tiktok.com/following',
    'https://www.tiktok.com/@creator',
    'https://vm.tiktok.com/',
    'https://www.douyin.com/',
    'https://www.douyin.com/discover',
    'https://www.douyin.com/user/MS4wLjABAAAA12345',
    'https://v.douyin.com/',
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
  ]) {
    const result = extractSupportedVideoUrl(invalidUrl);
    assert.equal(result.platform, null, `expected null platform for ${invalidUrl}`);
    assert.equal(result.url, '', `expected empty url for ${invalidUrl}`);
  }
});

test('extractSupportedVideoUrl normalizes Douyin modal_id and video paths', () => {
  const modal = extractSupportedVideoUrl('https://www.douyin.com/discover?modal_id=7441122334455667788&tab=all');
  assert.equal(modal.platform, 'douyin');
  assert.equal(modal.url, 'https://www.douyin.com/video/7441122334455667788');

  const direct = extractSupportedVideoUrl('https://www.douyin.com/video/7441122334455667788?previous_page=main');
  assert.equal(direct.platform, 'douyin');
  assert.equal(direct.url, 'https://www.douyin.com/video/7441122334455667788');
});

test('extractSupportedVideoUrl labels direct photo posts and preserves their links for website checks', () => {
  for (const photoUrl of [
    'https://www.tiktok.com/@creator/photo/7438291048291048',
    'https://www.douyin.com/note/7441122334455667788',
    'https://www.iesdouyin.com/share/note/7441122334455667788',
  ]) {
    const result = extractSupportedVideoUrl(`${photoUrl}/?modal_id=7441122334455667788`);
    assert.equal(result.isPhotoPost, true, photoUrl);
    assert.equal(result.url, photoUrl);
  }

  for (const videoOrShortUrl of [
    'https://www.tiktok.com/@creator/video/7438291048291048',
    'https://www.douyin.com/video/7441122334455667788',
    'https://www.douyin.com/discover?modal_id=7441122334455667788',
    'https://v.douyin.com/iR8K92mQ/',
    'https://vm.tiktok.com/ZM8abc123/',
  ]) {
    const result = extractSupportedVideoUrl(videoOrShortUrl);
    assert.equal(result.isPhotoPost, false, videoOrShortUrl);
    assert.ok(result.url);
  }
});

test('buildTargetUrl defaults to Chinese /zh and supports English /', () => {
  assert.equal(
    buildTargetUrl('https://v.douyin.com/iR8K92mQ/'),
    'https://tik2text.com/zh?url=https%3A%2F%2Fv.douyin.com%2FiR8K92mQ%2F',
  );
  assert.equal(
    buildTargetUrl('https://v.douyin.com/iR8K92mQ/', 'en'),
    'https://tik2text.com/?url=https%3A%2F%2Fv.douyin.com%2FiR8K92mQ%2F',
  );
  assert.equal(buildTargetUrl('', 'zh'), 'https://tik2text.com/zh');
  assert.equal(buildTargetUrl('', 'en'), 'https://tik2text.com/');
});

test('resolveLang defaults to zh and respects explicit en', () => {
  assert.equal(resolveLang(''), 'zh');
  assert.equal(resolveLang('zh-CN'), 'zh');
  assert.equal(resolveLang('en'), 'en');
  assert.equal(resolveLang('en-US'), 'en');
});

test('buildAudioUploadUrl returns valid Chinese and English audio pages', () => {
  assert.equal(buildAudioUploadUrl('zh'), 'https://tik2text.com/zh/audio-to-text');
  assert.equal(buildAudioUploadUrl('en'), 'https://tik2text.com/audio-to-text');
});

test('getSavedLang and background context menu respect shared chrome.storage language', async () => {
  const storageData = {};
  const createdTabs = [];
  globalThis.chrome = {
    storage: {
      local: {
        async get(key) { return key in storageData ? { [key]: storageData[key] } : {}; },
        async set(items) { Object.assign(storageData, items); },
      },
    },
    i18n: { getMessage: () => '' },
    contextMenus: { removeAll: () => {}, create: () => {}, onClicked: { addListener: () => {} } },
    runtime: { onInstalled: { addListener: () => {} } },
    tabs: { create: (opts) => createdTabs.push(opts) },
  };

  assert.equal(await getSavedLang(), 'zh');
  await setSavedLang('en');
  assert.equal(storageData[STORAGE_LANG_KEY], 'en');
  assert.equal(await getSavedLang(), 'en');

  const { handleContextMenuClick } = await import('../src/background.js');
  await handleContextMenuClick(
    { menuItemId: 'tik2text-transcribe-page', pageUrl: 'https://www.douyin.com/video/7441122334455667788' },
    { index: 2 },
  );
  assert.equal(createdTabs.length, 1);
  assert.equal(createdTabs[0].url, 'https://tik2text.com/?url=https%3A%2F%2Fwww.douyin.com%2Fvideo%2F7441122334455667788');
  assert.equal(createdTabs[0].index, 3);

  await handleContextMenuClick(
    { menuItemId: 'tik2text-transcribe-page', pageUrl: 'https://www.tiktok.com/foryou' },
    { index: 4 },
  );
  assert.equal(createdTabs.length, 2);
  assert.equal(createdTabs[1].url, 'https://tik2text.com/');
});

test('popup warns about photo posts and keeps the link available for a website check', async (t) => {
  const originalGlobals = { chrome: globalThis.chrome, document: globalThis.document, window: globalThis.window };
  t.after(() => Object.assign(globalThis, originalGlobals));

  class PopupElement extends EventTarget {
    value = '';
    setAttribute(name, value) { this[name] = value; }
  }

  const elements = new Map([
    'videoUrlInput', 'statusPill', 'statusText', 'errorMsg', 'handoffForm',
    'submitLabel', 'langToggle', 'audioBtn',
  ].map(id => [id, new PopupElement()]));
  const photoUrl = 'https://www.douyin.com/note/7441122334455667788';
  const opened = [];
  globalThis.document = {
    documentElement: {},
    getElementById: id => elements.get(id),
    querySelectorAll: () => [],
  };
  globalThis.window = { close() {} };
  globalThis.chrome = {
    storage: { local: { get: async () => ({ [STORAGE_LANG_KEY]: 'zh' }), set: async () => {} } },
    tabs: { query: async () => [{ url: photoUrl }], create: ({ url }) => opened.push(new URL(url)) },
  };

  await import('../src/popup.js');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(elements.get('statusPill')['data-state'], 'photo');
  assert.match(elements.get('statusText').textContent, /图文作品/);
  assert.match(elements.get('submitLabel').textContent, /检查作品/);

  elements.get('langToggle').dispatchEvent(new Event('click'));
  assert.match(elements.get('statusText').textContent, /photo post/);
  elements.get('handoffForm').dispatchEvent(new Event('submit'));
  assert.equal(opened[0].searchParams.get('url'), photoUrl);
  assert.equal(opened[0].pathname, '/');

  const input = elements.get('videoUrlInput');
  input.value = 'https://v.douyin.com/iR8K92mQ/';
  input.dispatchEvent(new Event('input'));
  assert.equal(elements.get('statusPill')['data-state'], 'detected');
  assert.equal(elements.get('submitLabel').textContent, 'AI Transcribe Video');
});

test('extractDouyinProfileUrl recognizes creator profiles and rejects non-profiles', () => {
  assert.equal(
    extractDouyinProfileUrl('看看这个博主 https://www.douyin.com/user/MS4wLjABAAAA1234567890。'),
    'https://www.douyin.com/user/MS4wLjABAAAA1234567890',
  );
  assert.equal(extractDouyinProfileUrl('https://www.douyin.com/video/7441122334455667788'), '');
  assert.equal(extractDouyinProfileUrl('https://example.com/user/MS4wLjABAAAA1234567890'), '');
});

test('buildDouyinUserSearchUrl builds encoded search URL for handles and rejects URLs', () => {
  assert.equal(
    buildDouyinUserSearchUrl('@东方甄选'),
    'https://www.douyin.com/search/%E4%B8%9C%E6%96%B9%E7%94%84%E9%80%89?type=user',
  );
  assert.equal(buildDouyinUserSearchUrl('https://example.com'), '');
  assert.equal(buildDouyinUserSearchUrl('   '), '');
});

test('buildBatchImportUrl routes to localized ext_batch endpoint with batchId', () => {
  assert.equal(buildBatchImportUrl('zh', 'abc123'), 'https://tik2text.com/zh?ext_batch=abc123');
  assert.equal(buildBatchImportUrl('en', 'xyz789'), 'https://tik2text.com/?ext_batch=xyz789');
});

test('profile-parser.js deduplicates videos, excludes recommended/external anchors, and preserves virtual-scrolled items', () => {
  const parserCode = fs.readFileSync(path.resolve(__dirname, '../src/profile-parser.js'), 'utf8');
  const ctx = { URL, globalThis: {} };
  vm.runInNewContext(parserCode, ctx);
  const parser = ctx.globalThis.Tik2TextProfileParser;

  assert.equal(parser.getProfileKeyFromPathname('/user/MS4wLjABAAAA1234567890'), 'MS4wLjABAAAA1234567890');
  assert.equal(parser.getProfileKeyFromPathname('/discover'), '');
  assert.equal(parser.getProfileKeyFromPathname('/video/7441122334455667701'), '');

  const firstBatch = parser.extractProfileVideosFromAnchors([
    { href: '/video/7441122334455667701', imgAlt: '第一条爆款口播' },
    { href: 'https://www.douyin.com/user/MS4w?modal_id=7441122334455667701', text: '重复项' },
    { href: '/note/7441122334455667702', imgAlt: '图文笔记应跳过' },
    { href: '/video/7441122334455667703', imgAlt: '12345', text: '   第二条带货视频   ' },
    { href: '/video/7441122334455667704', imgAlt: '侧边栏推荐视频', excluded: true },
    { href: 'https://example.com/video/999', imgAlt: '站外链接' },
  ]);
  assert.deepEqual(JSON.parse(JSON.stringify(firstBatch)), [
    { id: '7441122334455667701', url: 'https://www.douyin.com/video/7441122334455667701', title: '第一条爆款口播' },
    { id: '7441122334455667703', url: 'https://www.douyin.com/video/7441122334455667703', title: '第二条带货视频' },
  ]);

  // Simulate virtual scroll: first video leaves DOM, third video enters DOM.
  const videosById = new Map();
  assert.equal(parser.mergeProfileVideos(videosById, firstBatch), true);
  const afterScroll = parser.extractProfileVideosFromAnchors([
    { href: '/video/7441122334455667703', imgAlt: '第二条带货视频' },
    { href: '/video/7441122334455667705', imgAlt: '第三条滚动后新加载' },
  ]);
  assert.equal(parser.mergeProfileVideos(videosById, afterScroll), true);
  assert.deepEqual([...videosById.keys()], ['7441122334455667701', '7441122334455667703', '7441122334455667705']);
});

test('handleBatchImportMessage and tik2text-bridge.js isolate concurrent batches without overwriting each other', async (t) => {
  const prevChrome = globalThis.chrome;
  t.after(() => { globalThis.chrome = prevChrome; });

  const store = { [STORAGE_LANG_KEY]: 'zh' };
  const opened = [];
  globalThis.chrome = {
    runtime: {
      onInstalled: { addListener() {} },
      onMessage: { addListener() {} },
    },
    contextMenus: {
      removeAll() {},
      create() {},
      onClicked: { addListener() {} },
    },
    storage: {
      local: {
        get: async (key) => (key === null ? { ...store } : { [key]: store[key] }),
        set: async (obj) => Object.assign(store, obj),
        remove: async (keys) => {
          for (const k of (Array.isArray(keys) ? keys : [keys])) delete store[k];
        },
      },
    },
    tabs: {
      create: (opts) => opened.push(opts),
    },
  };

  const { handleBatchImportMessage } = await import('../src/background.js');

  // Single video goes directly to ?url=...
  const singleRes = await handleBatchImportMessage(
    { urls: ['https://www.douyin.com/video/7441122334455667701'] },
    { tab: { index: 2 } },
  );
  assert.deepEqual(singleRes, { ok: true, count: 1, batchId: '' });
  assert.equal(opened[0].index, 3);
  assert.equal(opened[0].url, 'https://tik2text.com/zh?url=https%3A%2F%2Fwww.douyin.com%2Fvideo%2F7441122334455667701');

  // Two back-to-back batches get distinct batchIds and storage keys
  const batchA = ['https://www.douyin.com/video/7441122334455667801', 'https://www.douyin.com/video/7441122334455667802'];
  const batchB = Array.from({ length: 12 }, (_, i) => `https://www.douyin.com/video/74411223344556679${String(i).padStart(2, '0')}`);
  const resA = await handleBatchImportMessage({ urls: batchA }, { tab: { index: 4 } });
  const resB = await handleBatchImportMessage({ urls: batchB }, { tab: { index: 5 } });

  assert.equal(resA.ok, true);
  assert.equal(resA.count, 2);
  assert.equal(resB.ok, true);
  assert.equal(resB.count, MAX_BATCH_SELECTION);
  assert.notEqual(resA.batchId, resB.batchId);
  assert.deepEqual(store[buildBatchStorageKey(resA.batchId)].urls, batchA);
  assert.equal(store[buildBatchStorageKey(resB.batchId)].urls.length, MAX_BATCH_SELECTION);

  // Run tik2text-bridge.js for tab A and verify it consumes ONLY batch A without touching batch B
  const bridgeCode = fs.readFileSync(path.resolve(__dirname, '../src/tik2text-bridge.js'), 'utf8');
  const inputA = { value: '', events: [], dispatchEvent(e) { this.events.push(e.type); }, focus() {}, scrollIntoView() {} };
  const replacedUrls = [];
  const bridgeCtxA = {
    URLSearchParams,
    Event,
    location: { search: `?ext_batch=${resA.batchId}`, pathname: '/zh', hash: '' },
    history: { replaceState: (_s, _t, u) => replacedUrls.push(u) },
    document: { readyState: 'complete', getElementById: (id) => (id === 'shareUrlInput' ? inputA : null) },
    chrome: globalThis.chrome,
  };
  vm.runInNewContext(bridgeCode, bridgeCtxA);
  await new Promise((r) => setImmediate(r));

  assert.equal(inputA.value, batchA.join('\n'));
  assert.deepEqual(inputA.events, ['input']);
  assert.equal(replacedUrls[0], '/zh');
  assert.equal(store[buildBatchStorageKey(resA.batchId)], undefined);
  assert.equal(store[buildBatchStorageKey(resB.batchId)].urls.length, MAX_BATCH_SELECTION);

  const emptyRes = await handleBatchImportMessage({ urls: ['https://example.com'] }, {});
  assert.deepEqual(emptyRes, { ok: false, error: 'no_valid_urls' });

  // Bridge preserves batch in storage when #shareUrlInput is absent so refresh can recover
  let intervalCalls = 0;
  const bridgeCtxMissing = {
    URLSearchParams,
    Event,
    location: { search: `?ext_batch=${resB.batchId}`, pathname: '/zh', hash: '' },
    history: { replaceState() { throw new Error('should not strip URL before input succeeds'); } },
    document: { readyState: 'complete', getElementById: () => null },
    chrome: globalThis.chrome,
    setInterval: (fn) => { while (intervalCalls < 20) { intervalCalls += 1; fn(); } return 1; },
    clearInterval() {},
  };
  vm.runInNewContext(bridgeCode, bridgeCtxMissing);
  await new Promise((r) => setImmediate(r));
  assert.equal(store[buildBatchStorageKey(resB.batchId)].urls.length, MAX_BATCH_SELECTION);

  // handleBatchImportMessage awaits chrome.tabs.create and surfaces failures
  globalThis.chrome.tabs.create = async () => { throw new Error('tab_open_failed'); };
  await assert.rejects(
    handleBatchImportMessage({ urls: batchA }, {}),
    /tab_open_failed/,
  );
});

test('douyin-profile.js handles SPA route switches, feed-to-profile, likes tab, and reopening after import', () => {
  const parserCode = fs.readFileSync(path.resolve(__dirname, '../src/profile-parser.js'), 'utf8');
  const profileCode = fs.readFileSync(path.resolve(__dirname, '../src/douyin-profile.js'), 'utf8');

  class FakeClassList {
    constructor() { this.set = new Set(); }
    add(c) { this.set.add(c); }
    remove(c) { this.set.delete(c); }
    toggle(c, force) {
      if (force === undefined) {
        if (this.set.has(c)) this.set.delete(c); else this.set.add(c);
      } else if (force) {
        this.set.add(c);
      } else {
        this.set.delete(c);
      }
    }
    contains(c) { return this.set.has(c); }
  }

  class FakeEl {
    constructor(tag) {
      this.tagName = tag.toUpperCase();
      this.id = '';
      this.className = '';
      this.classList = new FakeClassList();
      this.style = {};
      this.children = [];
      this.listeners = {};
      this.attrs = {};
      this.textContent = '';
      this._innerHTML = '';
      this.disabled = false;
      this.checked = false;
    }
    set innerHTML(val) {
      this._innerHTML = val;
      this.children = [];
      for (const m of String(val).matchAll(/id="([^"]+)"/g)) {
        const child = new FakeEl('div');
        child.id = m[1];
        this.children.push(child);
      }
    }
    get innerHTML() { return this._innerHTML; }
    setAttribute(k, v) { this.attrs[k] = v; }
    getAttribute(k) { return this.attrs[k] ?? null; }
    append(...nodes) { this.children.push(...nodes); }
    appendChild(node) { this.children.push(node); return node; }
    addEventListener(ev, fn) { (this.listeners[ev] ||= []).push(fn); }
    dispatch(ev) { for (const fn of (this.listeners[ev] || [])) fn(); }
    attachShadow() {
      const root = new FakeEl('shadow');
      root.getElementById = (id) => {
        const stack = [...root.children];
        while (stack.length) {
          const cur = stack.shift();
          if (cur.id === id) return cur;
          stack.push(...cur.children);
        }
        return null;
      };
      this.shadowRoot = root;
      return root;
    }
  }

  const makeAnchor = (href, title, inLikeList = false) => ({
    getAttribute: (k) => (k === 'href' ? href : k === 'title' ? title : null),
    querySelector: () => null,
    closest: (sel) => (inLikeList && sel.includes('user-like-list') ? {} : null),
    textContent: title,
  });

  let postListAnchors = null; // null means [data-e2e="user-post-list"] not mounted yet
  const windowListeners = {};
  let intervalFn = null;
  let mutationCb = null;
  const sentMessages = [];
  const location = { origin: 'https://www.douyin.com', pathname: '/', hash: '' };
  const body = new FakeEl('body');

  const ctx = {
    URL,
    location,
    window: {
      addEventListener(ev, fn) { (windowListeners[ev] ||= []).push(fn); },
    },
    document: {
      body,
      documentElement: new FakeEl('html'),
      createElement: (tag) => new FakeEl(tag),
      getElementById: () => null,
      querySelector: (sel) => {
        if (sel === '[data-e2e="user-post-list"]' && postListAnchors !== null) {
          return { querySelectorAll: () => postListAnchors };
        }
        return null;
      },
      addEventListener() {},
    },
    MutationObserver: class {
      constructor(cb) { mutationCb = cb; }
      observe() {}
    },
    setInterval: (fn) => { intervalFn = fn; return 1; },
    setTimeout: () => 1, // intentionally never fires immediately to prove scroll-before-switch works without debounce
    clearTimeout() {},
    chrome: {
      runtime: {
        onMessage: { addListener() {} },
        sendMessage: (msg, cb) => { sentMessages.push(msg); cb({ ok: true, count: msg.urls.length }); },
      },
    },
  };
  ctx.globalThis = ctx;

  vm.runInNewContext(parserCode, ctx);
  vm.runInNewContext(profileCode, ctx);

  const host = body.children[0];
  const shadow = host.shadowRoot;
  const fab = shadow.children[1];
  const fabCount = shadow.getElementById('fabCount');
  const selectTopBtn = shadow.getElementById('selectTopBtn');
  const importBtn = shadow.getElementById('importBtn');

  // 1. 推荐页 -> 博主主页 A (feed has no user-post-list, then A mounts)
  assert.equal(fab.classList.contains('visible'), false);
  location.pathname = '/user/MS4wLjABAAAA_creator_A';
  intervalFn(); // URL changed before A's post list mounted
  assert.equal(fab.classList.contains('visible'), true);
  assert.equal(fabCount.textContent, '0');
  postListAnchors = [makeAnchor('/video/7441122334455660001', '博主A作品1')];
  windowListeners.popstate.forEach((fn) => fn());
  assert.equal(fabCount.textContent, '1');

  // 2. URL 先变化 (A -> B)，旧 DOM 仍在，随后 B 作品加载
  location.pathname = '/user/MS4wLjABAAAA_creator_B';
  intervalFn(); // A's anchor still in DOM, must NOT leak into B
  assert.equal(fabCount.textContent, '0');
  postListAnchors = [makeAnchor('/video/7441122334455660002', '博主B作品1')];
  windowListeners.popstate.forEach((fn) => fn());
  assert.equal(fabCount.textContent, '1');

  // 3. 作品先加载 (C's DOM renders before route check detects C)
  postListAnchors = [makeAnchor('/video/7441122334455660003', '博主C作品1')];
  location.pathname = '/user/MS4wLjABAAAA_creator_C';
  intervalFn();
  assert.equal(fabCount.textContent, '1');

  // 4. 切换回 A (C -> A): A's original video is NOT filtered out
  location.pathname = '/user/MS4wLjABAAAA_creator_A';
  postListAnchors = [makeAnchor('/video/7441122334455660001', '博主A作品1')];
  intervalFn();
  assert.equal(fabCount.textContent, '1');

  // 5. 切换至喜欢列表: liked videos inside user-like-list are excluded
  postListAnchors = [
    makeAnchor('/video/7441122334455660001', '博主A作品1'),
    makeAnchor('/video/7441122334455669999', '别人家的点赞视频', true),
  ];
  windowListeners.popstate.forEach((fn) => fn());
  assert.equal(fabCount.textContent, '1');

  // 6. 导入后重新打开面板: 按钮恢复可用状态，不再卡在“正在跳转…”
  fab.dispatch('click');
  selectTopBtn.dispatch('click');
  assert.equal(importBtn.disabled, false);
  importBtn.dispatch('click');
  assert.equal(sentMessages.length, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(sentMessages[0].urls)), ['https://www.douyin.com/video/7441122334455660001']);
  fab.dispatch('click');
  assert.equal(importBtn.disabled, false);
  assert.match(importBtn.textContent, /提取这 1 条视频文案/);

  // 7. 滚动后立即切换博主 (setTimeout 未触发前即切到 D，新滚出的 A 作品不混入 D)
  postListAnchors = [
    makeAnchor('/video/7441122334455660001', '博主A作品1'),
    makeAnchor('/video/7441122334455660011', '博主A刚滚出的新作品'),
  ];
  mutationCb(); // MutationObserver records 0011 for A immediately before switch
  location.pathname = '/user/MS4wLjABAAAA_creator_D';
  intervalFn(); // A's DOM (0001 + 0011) still mounted while on D
  assert.equal(fabCount.textContent, '0');

  // 8. 快速连续切换三个博主 (D 未加载完直接切到 E，A 的旧 DOM 仍残留，不能混入 E)
  location.pathname = '/user/MS4wLjABAAAA_creator_E';
  intervalFn();
  assert.equal(fabCount.textContent, '0');
  postListAnchors = [makeAnchor('/video/7441122334455660055', '博主E作品1')];
  mutationCb();
  assert.equal(fabCount.textContent, '1');
});
