(() => {
  'use strict';

  const STORAGE_PREFIX = 'tik2text_ext_batch_import';
  const TTL_MS = 5 * 60 * 1000;

  async function importBatchFromExtension() {
    const params = new URLSearchParams(location.search);
    const batchId = params.get('ext_batch') || '';
    if (!batchId || !/^[A-Za-z0-9_-]{1,32}$/.test(batchId)) return;

    const storageKey = batchId === '1' ? STORAGE_PREFIX : `${STORAGE_PREFIX}_${batchId}`;
    let payload = null;
    try {
      const stored = await chrome.storage.local.get(storageKey);
      payload = stored?.[storageKey] || null;
    } catch {
      return;
    }

    const cleanup = async () => {
      try {
        await chrome.storage.local.remove(storageKey);
      } catch {
        // Ignore cleanup failures.
      }
      try {
        params.delete('ext_batch');
        const nextSearch = params.toString();
        const nextUrl = location.pathname + (nextSearch ? '?' + nextSearch : '') + location.hash;
        history.replaceState(null, '', nextUrl);
      } catch {
        // Ignore history API restrictions.
      }
    };

    if (!payload || !Array.isArray(payload.urls) || !payload.urls.length) {
      await cleanup();
      return;
    }
    if (typeof payload.createdAt === 'number' && Date.now() - payload.createdAt > TTL_MS) {
      await cleanup();
      return;
    }

    const cleanUrls = payload.urls
      .filter((u) => typeof u === 'string' && /^https:\/\/(?:www\.)?douyin\.com\/video\/\d+\/?$/.test(u.trim()))
      .slice(0, 10);
    if (!cleanUrls.length) {
      await cleanup();
      return;
    }

    const applyToInput = () => {
      const input = document.getElementById('shareUrlInput');
      if (!input) return false;
      input.value = cleanUrls.join('\n');
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.focus();
      input.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return true;
    };

    if (applyToInput()) {
      await cleanup();
      return;
    }

    let attempts = 0;
    let timer = null;
    timer = setInterval(() => {
      attempts += 1;
      if (applyToInput()) {
        clearInterval(timer);
        void cleanup();
      } else if (attempts >= 20) {
        clearInterval(timer);
      }
    }, 150);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => void importBatchFromExtension(), { once: true });
  } else {
    void importBatchFromExtension();
  }
})();
