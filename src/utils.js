const SITE_ORIGIN = 'https://tik2text.com';
export const STORAGE_LANG_KEY = 'tik2text_ext_lang';
export const STORAGE_BATCH_IMPORT_KEY = 'tik2text_ext_batch_import';
export const MAX_BATCH_SELECTION = 10;

const TIKTOK_WEB_HOSTS = new Set([
  'tiktok.com',
  'www.tiktok.com',
  'm.tiktok.com',
]);

const TIKTOK_SHORT_HOSTS = new Set([
  'vm.tiktok.com',
  'vt.tiktok.com',
]);

const DOUYIN_WEB_HOSTS = new Set([
  'douyin.com',
  'www.douyin.com',
  'm.douyin.com',
]);

const DOUYIN_SHORT_HOSTS = new Set([
  'v.douyin.com',
]);

const IESDOUYIN_HOSTS = new Set([
  'iesdouyin.com',
  'www.iesdouyin.com',
]);

const TIKTOK_PHOTO_PATH = /^\/@[^/]+\/photo\/\d+\/?$/;
const DOUYIN_PHOTO_PATH = /^\/(?:share\/)?note\/\d+\/?$/;

/**
 * Resolve preferred language ('zh' by default unless explicitly set to 'en').
 * @param {string} preferredLang
 * @returns {'zh' | 'en'}
 */
export function resolveLang(preferredLang = '') {
  return String(preferredLang).toLowerCase().startsWith('en') ? 'en' : 'zh';
}

/**
 * Read persisted extension language preference shared between popup and background worker.
 * @returns {Promise<'zh' | 'en'>}
 */
export async function getSavedLang() {
  try {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      const result = await chrome.storage.local.get(STORAGE_LANG_KEY);
      if (result && STORAGE_LANG_KEY in result) {
        return resolveLang(result[STORAGE_LANG_KEY]);
      }
    }
  } catch {
    // Fallback to localStorage below when available.
  }
  try {
    if (typeof localStorage !== 'undefined') {
      return resolveLang(localStorage.getItem(STORAGE_LANG_KEY) || 'zh');
    }
  } catch {
    // Ignore storage unavailability.
  }
  return 'zh';
}

/**
 * Persist extension language preference for both popup and background context menus.
 * @param {'zh' | 'en'} lang
 * @returns {Promise<void>}
 */
export async function setSavedLang(lang) {
  const normalized = resolveLang(lang);
  try {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      await chrome.storage.local.set({ [STORAGE_LANG_KEY]: normalized });
    }
  } catch {
    // Ignore storage errors in non-extension environments.
  }
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_LANG_KEY, normalized);
    }
  } catch {
    // Ignore localStorage restrictions (e.g. Service Worker).
  }
}

/**
 * Extract the first supported post link and identify explicit photo-post routes.
 * Skips unrelated websites, feeds, homepages, and profiles. Strips trailing punctuation.
 * @param {string} rawInput
 * @returns {{ platform: 'tiktok' | 'douyin' | null, url: string, rawUrl: string, isPhotoPost: boolean }}
 */
export function extractSupportedVideoUrl(rawInput) {
  const text = String(rawInput || '').trim();
  if (!text) {
    return { platform: null, url: '', rawUrl: '', isPhotoPost: false };
  }

  // Match ASCII URL characters only so immediately trailing CJK text/punctuation (e.g. "。") never gets included.
  const matches = text.match(/https?:\/\/[A-Za-z0-9\-._~:/?#[\]@!$&'()*+,;=%]+/gi) || [];
  let firstParsedUrl = '';

  for (const candidate of matches) {
    const rawUrl = candidate.replace(/[),.;!?]+$/, '');
    if (!firstParsedUrl) {
      firstParsedUrl = rawUrl;
    }

    let parsed;
    try {
      parsed = new URL(rawUrl);
    } catch {
      continue;
    }

    const host = parsed.hostname.toLowerCase();
    if (TIKTOK_WEB_HOSTS.has(host) || TIKTOK_SHORT_HOSTS.has(host)) {
      const cleanUrl = normalizeTikTokUrl(parsed, host);
      if (cleanUrl) {
        return { platform: 'tiktok', url: cleanUrl, rawUrl, isPhotoPost: TIKTOK_PHOTO_PATH.test(parsed.pathname) };
      }
    } else if (
      DOUYIN_WEB_HOSTS.has(host) ||
      DOUYIN_SHORT_HOSTS.has(host) ||
      IESDOUYIN_HOSTS.has(host)
    ) {
      const cleanUrl = normalizeDouyinUrl(parsed, host);
      if (cleanUrl) {
        return { platform: 'douyin', url: cleanUrl, rawUrl, isPhotoPost: DOUYIN_PHOTO_PATH.test(parsed.pathname) };
      }
    }
  }

  return { platform: null, url: '', rawUrl: firstParsedUrl, isPhotoPost: false };
}

function hasShortCodePath(pathname) {
  const trimmed = pathname.replace(/^\/+|\/+$/g, '');
  return trimmed.length > 0 && !trimmed.includes('/');
}

function normalizeTikTokUrl(parsed, host) {
  const path = parsed.pathname;

  if (TIKTOK_SHORT_HOSTS.has(host)) {
    return hasShortCodePath(path) ? `${parsed.origin}${path}` : '';
  }

  if (/^\/t\/[^/]+\/?$/.test(path)) {
    return `${parsed.origin}${path}`;
  }

  if (TIKTOK_PHOTO_PATH.test(path) || /^\/@[^/]+\/video\/\d+\/?$/.test(path)) {
    return `${parsed.origin}${path.replace(/\/+$/, '')}`;
  }

  if (/^\/(?:v|share\/video)\/\d+(?:\.html)?\/?$/.test(path)) {
    return `${parsed.origin}${path}`;
  }

  const itemId = parsed.searchParams.get('item_id');
  if (itemId && /^\d+$/.test(itemId)) {
    return `https://www.tiktok.com/share/video/${itemId}`;
  }

  return '';
}

function normalizeDouyinUrl(parsed, host) {
  const path = parsed.pathname;

  if (DOUYIN_SHORT_HOSTS.has(host)) {
    return hasShortCodePath(path) ? `${parsed.origin}${path}` : '';
  }

  if (DOUYIN_PHOTO_PATH.test(path) && (!path.startsWith('/share/') || IESDOUYIN_HOSTS.has(host))) {
    return `${parsed.origin}${path.replace(/\/+$/, '')}`;
  }

  const modalId = parsed.searchParams.get('modal_id');
  if (modalId && /^\d+$/.test(modalId)) {
    return `https://www.douyin.com/video/${modalId}`;
  }

  if (/^\/video\/\d+\/?$/.test(path)) {
    return `${parsed.origin}${path.replace(/\/+$/, '')}`;
  }

  if (IESDOUYIN_HOSTS.has(host) && /^\/share\/video\/\d+\/?$/.test(path)) {
    return `${parsed.origin}${path.replace(/\/+$/, '')}`;
  }

  return '';
}

/**
 * Build the destination Tik2Text page URL with optional prefilled video link.
 * @param {string} videoUrl
 * @param {'en' | 'zh'} lang
 * @param {string} hash
 * @returns {string}
 */
export function buildTargetUrl(videoUrl = '', lang = 'zh', hash = '') {
  const basePath = resolveLang(lang) === 'en' ? '/' : '/zh';
  const target = new URL(basePath, SITE_ORIGIN);
  if (videoUrl) {
    target.searchParams.set('url', videoUrl);
  }
  if (hash) {
    target.hash = hash.startsWith('#') ? hash : `#${hash}`;
  }
  return target.toString();
}

/**
 * Build the destination Tik2Text local audio transcription URL.
 * @param {'en' | 'zh'} lang
 * @returns {string}
 */
export function buildAudioUploadUrl(lang = 'zh') {
  return resolveLang(lang) === 'en'
    ? `${SITE_ORIGIN}/audio-to-text`
    : `${SITE_ORIGIN}/zh/audio-to-text`;
}

/**
 * Extract a Douyin creator profile URL from raw text or a page URL.
 * @param {string} rawInput
 * @returns {string}
 */
export function extractDouyinProfileUrl(rawInput) {
  const text = String(rawInput || '').trim();
  if (!text) return '';
  const matches = text.match(/https?:\/\/[A-Za-z0-9\-._~:/?#[\]@!$&'()*+,;=%]+/gi) || [];
  for (const candidate of matches) {
    const rawUrl = candidate.replace(/[),.;!?]+$/, '');
    let parsed;
    try {
      parsed = new URL(rawUrl);
    } catch {
      continue;
    }
    const host = parsed.hostname.toLowerCase();
    if (!DOUYIN_WEB_HOSTS.has(host)) continue;
    const match = parsed.pathname.match(/^\/user\/([A-Za-z0-9_-]{8,})\/?$/);
    if (match) {
      return `https://www.douyin.com/user/${match[1]}`;
    }
  }
  return '';
}

/**
 * Build a Douyin user-search URL for a creator handle or nickname.
 * @param {string} rawQuery
 * @returns {string}
 */
export function buildDouyinUserSearchUrl(rawQuery) {
  const query = String(rawQuery || '').trim().replace(/^@+/, '');
  if (!query || /https?:\/\//i.test(query)) return '';
  return `https://www.douyin.com/search/${encodeURIComponent(query)}?type=user`;
}

/**
 * Build the per-batch chrome.storage.local key.
 * @param {string} batchId
 * @returns {string}
 */
export function buildBatchStorageKey(batchId) {
  return `${STORAGE_BATCH_IMPORT_KEY}_${batchId}`;
}

/**
 * Build the Tik2Text batch-import landing URL.
 * @param {'en' | 'zh'} lang
 * @param {string} batchId
 * @returns {string}
 */
export function buildBatchImportUrl(lang = 'zh', batchId = '1') {
  const basePath = resolveLang(lang) === 'en' ? '/' : '/zh';
  const target = new URL(basePath, SITE_ORIGIN);
  target.searchParams.set('ext_batch', batchId);
  return target.toString();
}
