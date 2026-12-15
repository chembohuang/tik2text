import {
  buildAudioUploadUrl,
  buildDouyinUserSearchUrl,
  buildTargetUrl,
  extractDouyinProfileUrl,
  extractSupportedVideoUrl,
  getSavedLang,
  resolveLang,
  setSavedLang,
} from './utils.js';

const TRANSLATIONS = {
  zh: {
    brandBadge: 'AI 转写',
    popupSubtitle: 'AI 语音大模型 · 一键提取视频文案',
    engineLabel: '智能链接检测',
    engineModel: 'Qwen3-ASR 引擎',
    labelInput: '视频链接 / 博主主页链接 / 抖音号',
    inputPlaceholder: '粘贴抖音/TikTok视频链接、博主主页链接，或输入抖音号搜索博主批量选视频...',
    chipPunctuation: '✨ AI 自动标点',
    chipSrt: '⏱️ TXT / SRT 导出',
    chipClean: '🎯 博主批量选视频',
    ctaTranscribe: 'AI 一键提取文案',
    ctaCheckPost: '到 Tik2Text 检查作品',
    ctaOpenDrawer: '展开本页视频勾选面板',
    ctaOpenProfile: '打开博主主页并勾选视频',
    ctaSearchCreator: '在抖音搜索该博主主页 →',
    ctaAudio: '本地音频 AI 转写 →',
    statusDetectedTikTok: '已识别 TikTok 链接',
    statusDetectedDouyin: '已识别抖音链接',
    statusDetectedProfileCurrent: '已识别抖音博主主页 · 可直接勾选多条视频',
    statusDetectedProfileLink: '已识别抖音博主主页链接 · 打开后可勾选视频',
    statusSearchCreator: '输入抖音号/昵称，将打开抖音搜索定位博主主页',
    statusPhotoPost: '这是图文作品。仅支持转写作品中视频的人声。',
    statusReadyPaste: '打开抖音视频/博主主页，或在下方粘贴链接',
    errorInvalidUrl: '请输入有效的视频链接、抖音博主主页链接或抖音号。',
    footerNote: '免注册 · 每日 3 分钟免费 AI 额度',
    toggleLabel: '中文 / EN',
    toggleTitle: '切换为英文界面与英文站',
  },
  en: {
    brandBadge: 'AI TRANSCRIBER',
    popupSubtitle: 'AI Speech-to-Text · One-Click Link Handoff',
    engineLabel: 'Smart Link Detector',
    engineModel: 'Qwen3-ASR AI',
    labelInput: 'Video URL, Douyin creator URL, or handle',
    inputPlaceholder: 'Paste a TikTok/Douyin video link, Douyin profile URL, or creator handle...',
    chipPunctuation: '✨ AI Punctuation',
    chipSrt: '⏱️ TXT / SRT Export',
    chipClean: '🎯 Creator Batch Pick',
    ctaTranscribe: 'AI Transcribe Video',
    ctaCheckPost: 'Check post on Tik2Text',
    ctaOpenDrawer: 'Open Creator Video Picker',
    ctaOpenProfile: 'Open Profile & Pick Videos',
    ctaSearchCreator: 'Search Creator on Douyin →',
    ctaAudio: 'AI Audio Upload →',
    statusDetectedTikTok: 'TikTok link detected',
    statusDetectedDouyin: 'Douyin link detected',
    statusDetectedProfileCurrent: 'Douyin creator profile detected · Pick videos to batch import',
    statusDetectedProfileLink: 'Douyin creator profile link detected',
    statusSearchCreator: 'Creator handle detected · Open Douyin search to pick profile',
    statusPhotoPost: 'This is a photo post. Transcription requires a video with speech.',
    statusReadyPaste: 'Open a TikTok/Douyin video or creator profile, or paste below',
    errorInvalidUrl: 'Please enter a valid video link, Douyin profile URL, or creator handle.',
    footerNote: 'No sign-up · 3 free AI min/day',
    toggleLabel: 'EN / 中文',
    toggleTitle: 'Switch to Chinese UI and site',
  },
};

const inputEl = document.getElementById('videoUrlInput');
const statusPillEl = document.getElementById('statusPill');
const statusTextEl = document.getElementById('statusText');
const errorEl = document.getElementById('errorMsg');
const formEl = document.getElementById('handoffForm');
const submitLabelEl = document.getElementById('submitLabel');
const langToggleEl = document.getElementById('langToggle');
const audioBtnEl = document.getElementById('audioBtn');

let currentLang = 'zh';
let activeTabIndex = undefined;
let activeTabId = undefined;
let activeTabProfileUrl = '';

function t(key) {
  return TRANSLATIONS[currentLang]?.[key] || TRANSLATIONS.zh[key] || '';
}

function classifyInput(rawValue) {
  const video = extractSupportedVideoUrl(rawValue);
  if (video.url) {
    return { kind: 'video', ...video };
  }
  const profileUrl = extractDouyinProfileUrl(rawValue);
  if (profileUrl) {
    return {
      kind: activeTabProfileUrl && profileUrl === activeTabProfileUrl ? 'profile_current' : 'profile_link',
      url: profileUrl,
    };
  }
  const searchUrl = buildDouyinUserSearchUrl(rawValue);
  if (searchUrl) {
    return { kind: 'creator_search', url: searchUrl };
  }
  return { kind: 'idle', url: '' };
}

function setStatus(state) {
  if (state.kind === 'video') {
    submitLabelEl.textContent = t(state.isPhotoPost ? 'ctaCheckPost' : 'ctaTranscribe');
    if (state.isPhotoPost) {
      statusPillEl.setAttribute('data-state', 'photo');
      statusTextEl.textContent = t('statusPhotoPost');
    } else if (state.platform === 'tiktok') {
      statusPillEl.setAttribute('data-state', 'detected');
      statusTextEl.textContent = t('statusDetectedTikTok');
    } else {
      statusPillEl.setAttribute('data-state', 'detected');
      statusTextEl.textContent = t('statusDetectedDouyin');
    }
    return;
  }

  if (state.kind === 'profile_current') {
    submitLabelEl.textContent = t('ctaOpenDrawer');
    statusPillEl.setAttribute('data-state', 'detected');
    statusTextEl.textContent = t('statusDetectedProfileCurrent');
    return;
  }

  if (state.kind === 'profile_link') {
    submitLabelEl.textContent = t('ctaOpenProfile');
    statusPillEl.setAttribute('data-state', 'detected');
    statusTextEl.textContent = t('statusDetectedProfileLink');
    return;
  }

  if (state.kind === 'creator_search') {
    submitLabelEl.textContent = t('ctaSearchCreator');
    statusPillEl.setAttribute('data-state', 'detected');
    statusTextEl.textContent = t('statusSearchCreator');
    return;
  }

  submitLabelEl.textContent = t('ctaTranscribe');
  statusPillEl.setAttribute('data-state', 'idle');
  statusTextEl.textContent = t('statusReadyPaste');
}

function applyLanguage(lang) {
  currentLang = resolveLang(lang);
  document.documentElement.lang = currentLang === 'en' ? 'en' : 'zh-CN';

  for (const el of document.querySelectorAll('[data-i18n]')) {
    const key = el.getAttribute('data-i18n');
    const text = t(key);
    if (text) el.textContent = text;
  }
  for (const el of document.querySelectorAll('[data-i18n-placeholder]')) {
    const key = el.getAttribute('data-i18n-placeholder');
    const text = t(key);
    if (text) el.setAttribute('placeholder', text);
  }

  langToggleEl.textContent = t('toggleLabel');
  langToggleEl.title = t('toggleTitle');
  setStatus(classifyInput(inputEl.value));

  if (!errorEl.hidden) {
    errorEl.textContent = t('errorInvalidUrl');
  }
}

function openDestination(url) {
  const options = { url, active: true };
  if (typeof activeTabIndex === 'number') {
    options.index = activeTabIndex + 1;
  }
  chrome.tabs.create(options);
  window.close();
}

async function init() {
  applyLanguage(await getSavedLang());

  if (typeof chrome !== 'undefined' && chrome.tabs?.query) {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab) {
      activeTabIndex = tab.index;
      activeTabId = tab.id;
      const detected = extractSupportedVideoUrl(tab.url || '');
      if (detected.platform) {
        inputEl.value = detected.url;
        setStatus(classifyInput(inputEl.value));
      } else {
        const profileUrl = extractDouyinProfileUrl(tab.url || '');
        if (profileUrl) {
          activeTabProfileUrl = profileUrl;
          inputEl.value = profileUrl;
          setStatus(classifyInput(inputEl.value));
        }
      }
    }
  }
}

langToggleEl.addEventListener('click', () => {
  const nextLang = currentLang === 'zh' ? 'en' : 'zh';
  applyLanguage(nextLang);
  setSavedLang(nextLang);
});

inputEl.addEventListener('input', () => {
  errorEl.hidden = true;
  setStatus(classifyInput(inputEl.value));
});

formEl.addEventListener('submit', (event) => {
  event.preventDefault();
  const state = classifyInput(inputEl.value);
  if (state.kind === 'video') {
    openDestination(buildTargetUrl(state.url, currentLang));
    return;
  }
  if (state.kind === 'profile_current' && typeof activeTabId === 'number') {
    chrome.tabs.sendMessage(activeTabId, { type: 'OPEN_PROFILE_DRAWER' }, () => {
      if (chrome.runtime.lastError) {
        openDestination(`${state.url}#tik2text-collect`);
        return;
      }
      window.close();
    });
    return;
  }
  if (state.kind === 'profile_link') {
    openDestination(`${state.url}#tik2text-collect`);
    return;
  }
  if (state.kind === 'creator_search') {
    openDestination(state.url);
    return;
  }
  errorEl.textContent = t('errorInvalidUrl');
  errorEl.hidden = false;
  inputEl.focus();
});

audioBtnEl.addEventListener('click', () => {
  openDestination(buildAudioUploadUrl(currentLang));
});

init();
