import {
  buildBatchImportUrl,
  buildBatchStorageKey,
  buildTargetUrl,
  extractSupportedVideoUrl,
  getSavedLang,
  MAX_BATCH_SELECTION,
  STORAGE_BATCH_IMPORT_KEY,
} from './utils.js';

const MENU_PAGE_ID = 'tik2text-transcribe-page';
const MENU_LINK_ID = 'tik2text-transcribe-link';

const PAGE_URL_PATTERNS = [
  '*://*.tiktok.com/@*/video/*',
  '*://*.tiktok.com/@*/photo/*',
  '*://*.tiktok.com/t/*',
  '*://vm.tiktok.com/*',
  '*://vt.tiktok.com/*',
  '*://*.douyin.com/*',
  '*://v.douyin.com/*',
  '*://*.iesdouyin.com/share/*',
];

const LINK_URL_PATTERNS = [
  '*://*.tiktok.com/@*/video/*',
  '*://*.tiktok.com/@*/photo/*',
  '*://*.tiktok.com/t/*',
  '*://vm.tiktok.com/*',
  '*://vt.tiktok.com/*',
  '*://*.douyin.com/video/*',
  '*://*.douyin.com/note/*',
  '*://*.douyin.com/discover*',
  '*://v.douyin.com/*',
  '*://*.iesdouyin.com/share/*',
];

/**
 * Register right-click context menu shortcuts for TikTok and Douyin video pages/links.
 */
function registerContextMenus() {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: MENU_PAGE_ID,
      title: chrome.i18n.getMessage('contextMenuPage') || '用 Tik2Text 转写当前视频',
      contexts: ['page'],
      documentUrlPatterns: PAGE_URL_PATTERNS,
    });

    chrome.contextMenus.create({
      id: MENU_LINK_ID,
      title: chrome.i18n.getMessage('contextMenuLink') || '用 Tik2Text 转写该视频链接',
      contexts: ['link'],
      targetUrlPatterns: LINK_URL_PATTERNS,
    });
  });
}

/**
 * Handle context menu clicks using the synced user language preference.
 */
export async function handleContextMenuClick(info, tab) {
  if (info.menuItemId !== MENU_PAGE_ID && info.menuItemId !== MENU_LINK_ID) {
    return;
  }

  const candidate = info.linkUrl || info.pageUrl || tab?.url || '';
  const { url } = extractSupportedVideoUrl(candidate);
  const lang = await getSavedLang();
  const targetUrl = buildTargetUrl(url, lang);

  const createOptions = { url: targetUrl, active: true };
  if (typeof tab?.index === 'number') {
    createOptions.index = tab.index + 1;
  }
  chrome.tabs.create(createOptions);
}

const BATCH_TTL_MS = 5 * 60 * 1000;

function createBatchId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().replace(/-/g, '').slice(0, 16);
  }
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

async function pruneExpiredBatches(now) {
  try {
    if (typeof chrome?.storage?.local?.get !== 'function' || typeof chrome?.storage?.local?.remove !== 'function') {
      return;
    }
    const all = await chrome.storage.local.get(null);
    if (!all || typeof all !== 'object') return;
    const prefix = `${STORAGE_BATCH_IMPORT_KEY}_`;
    const expired = Object.entries(all)
      .filter(([k, v]) => k.startsWith(prefix) && typeof v?.createdAt === 'number' && now - v.createdAt > BATCH_TTL_MS)
      .map(([k]) => k);
    if (expired.length) {
      await chrome.storage.local.remove(expired);
    }
  } catch {
    // Best-effort cleanup only.
  }
}

export async function handleBatchImportMessage(msg, sender) {
  const rawUrls = Array.isArray(msg?.urls) ? msg.urls : [];
  const validUrls = [];
  const seen = new Set();
  for (const item of rawUrls) {
    const { url } = extractSupportedVideoUrl(item);
    if (url && !seen.has(url)) {
      seen.add(url);
      validUrls.push(url);
      if (validUrls.length >= MAX_BATCH_SELECTION) break;
    }
  }
  if (!validUrls.length) {
    return { ok: false, error: 'no_valid_urls' };
  }

  const lang = await getSavedLang();
  let targetUrl;
  let batchId = '';
  if (validUrls.length === 1) {
    targetUrl = buildTargetUrl(validUrls[0], lang);
  } else {
    const now = Date.now();
    await pruneExpiredBatches(now);
    batchId = createBatchId();
    await chrome.storage.local.set({
      [buildBatchStorageKey(batchId)]: {
        urls: validUrls,
        createdAt: now,
      },
    });
    targetUrl = buildBatchImportUrl(lang, batchId);
  }

  const createOptions = { url: targetUrl, active: true };
  if (typeof sender?.tab?.index === 'number') {
    createOptions.index = sender.tab.index + 1;
  }
  await chrome.tabs.create(createOptions);
  return { ok: true, count: validUrls.length, batchId };
}

chrome.runtime.onInstalled.addListener(() => {
  registerContextMenus();
});

chrome.contextMenus.onClicked.addListener(handleContextMenuClick);

chrome.runtime?.onMessage?.addListener((msg, sender, sendResponse) => {
  if (msg?.type === 'OPEN_BATCH_IMPORT') {
    handleBatchImportMessage(msg, sender)
      .then((res) => sendResponse(res))
      .catch(() => sendResponse({ ok: false }));
    return true;
  }
});
