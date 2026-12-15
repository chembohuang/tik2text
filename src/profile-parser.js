(() => {
  'use strict';

  const DOUYIN_WEB_HOSTS = new Set(['douyin.com', 'www.douyin.com', 'm.douyin.com']);
  const IESDOUYIN_HOSTS = new Set(['iesdouyin.com', 'www.iesdouyin.com']);
  const DOUYIN_PHOTO_PATH = /^\/(?:share\/)?note\/\d+\/?$/;
  const PROFILE_PATH_RE = /^\/user\/([A-Za-z0-9_-]{8,})\/?$/;

  function getProfileKeyFromPathname(pathname) {
    const match = String(pathname || '').match(PROFILE_PATH_RE);
    return match ? match[1] : '';
  }

  function extractProfileVideosFromAnchors(anchors = [], origin = 'https://www.douyin.com') {
    const results = [];
    const seen = new Set();

    for (const item of anchors) {
      if (item?.excluded) continue;
      const href = String(item?.href || '').trim();
      if (!href) continue;

      let parsed;
      try {
        parsed = new URL(href, origin);
      } catch {
        continue;
      }

      const host = parsed.hostname.toLowerCase();
      if (!DOUYIN_WEB_HOSTS.has(host) && !IESDOUYIN_HOSTS.has(host)) continue;
      if (DOUYIN_PHOTO_PATH.test(parsed.pathname)) continue;

      let videoId = '';
      const pathMatch = parsed.pathname.match(/^\/(?:share\/)?video\/(\d+)\/?$/);
      if (pathMatch) {
        videoId = pathMatch[1];
      } else {
        const modalId = parsed.searchParams.get('modal_id');
        if (modalId && /^\d+$/.test(modalId)) {
          videoId = modalId;
        }
      }

      if (!videoId || seen.has(videoId)) continue;
      seen.add(videoId);

      const rawCandidates = [item?.imgAlt, item?.title, item?.text];
      let cleanTitle = '';
      for (const c of rawCandidates) {
        const normalized = String(c || '').replace(/\s+/g, ' ').trim();
        if (normalized && !/^[\d.,万wW:]+$/.test(normalized)) {
          cleanTitle = normalized.slice(0, 72);
          break;
        }
      }
      if (!cleanTitle) {
        cleanTitle = `视频 ${videoId.slice(-6)}`;
      }

      results.push({
        id: videoId,
        url: `https://www.douyin.com/video/${videoId}`,
        title: cleanTitle,
      });
    }

    return results;
  }

  /**
   * Merge newly scanned videos into an existing Map so virtual-scrolled-out items
   * (especially checked ones) are never lost while staying on the same creator profile.
   */
  function mergeProfileVideos(existingMap, incomingList) {
    let changed = false;
    for (const item of incomingList) {
      const prev = existingMap.get(item.id);
      if (!prev) {
        existingMap.set(item.id, item);
        changed = true;
      } else if (prev.title.startsWith('视频 ') && !item.title.startsWith('视频 ')) {
        existingMap.set(item.id, { ...prev, title: item.title });
        changed = true;
      }
    }
    return changed;
  }

  globalThis.Tik2TextProfileParser = {
    getProfileKeyFromPathname,
    extractProfileVideosFromAnchors,
    mergeProfileVideos,
  };
})();
