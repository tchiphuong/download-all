/**
 * Hằng số dùng chung giữa Background Worker, Content Script và Side Panel.
 */

export const PLATFORMS = {
  facebook: {
    id: 'facebook',
    label: 'Facebook',
    hosts: ['facebook.com', 'fb.com', 'fb.watch'],
    referer: 'https://www.facebook.com/',
    accent: '#1877F2',
  },
  instagram: {
    id: 'instagram',
    label: 'Instagram',
    hosts: ['instagram.com'],
    referer: 'https://www.instagram.com/',
    accent: '#E4405F',
  },
  tiktok: {
    id: 'tiktok',
    label: 'TikTok',
    hosts: ['tiktok.com'],
    referer: 'https://www.tiktok.com/',
    accent: '#0F172A',
  },
  douyin: {
    id: 'douyin',
    label: 'Douyin',
    hosts: ['douyin.com'],
    referer: 'https://www.douyin.com/',
    accent: '#111827',
  },
  x: {
    id: 'x',
    label: 'X (Twitter)',
    hosts: ['x.com', 'twitter.com'],
    referer: 'https://x.com/',
    accent: '#0F172A',
  },
  threads: {
    id: 'threads',
    label: 'Threads',
    hosts: ['threads.net', 'threads.com'],
    referer: 'https://www.threads.net/',
    accent: '#18181B',
  },
  youtube: {
    id: 'youtube',
    label: 'YouTube',
    hosts: ['youtube.com', 'music.youtube.com', 'youtu.be'],
    referer: 'https://www.youtube.com/',
    accent: '#DC2626',
    useLocalHelper: true,
  },
  zingmp3: {
    id: 'zingmp3',
    label: 'Zing MP3',
    hosts: ['zingmp3.vn'],
    referer: 'https://zingmp3.vn/',
    accent: '#7C3AED',
    useLocalHelper: true,
  },
  nhaccuatui: {
    id: 'nhaccuatui',
    label: 'NhacCuaTui',
    hosts: ['nhaccuatui.com'],
    referer: 'https://www.nhaccuatui.com/',
    accent: '#0EA5E9',
    useLocalHelper: true,
  },
  soundcloud: {
    id: 'soundcloud',
    label: 'SoundCloud',
    hosts: ['soundcloud.com'],
    referer: 'https://soundcloud.com/',
    accent: '#EA580C',
    useLocalHelper: true,
  },
};

export const MSG_TYPES = {
  MEDIA_DETECTED: 'SV_MEDIA_DETECTED',
  MEDIA_UPDATED: 'SV_MEDIA_UPDATED',
  GET_TAB_MEDIA: 'SV_GET_TAB_MEDIA',
  SCAN_TAB_MEDIA: 'SV_SCAN_TAB_MEDIA',
  CLEAR_TAB_MEDIA: 'SV_CLEAR_TAB_MEDIA',
  DOWNLOAD_ONE: 'SV_DOWNLOAD_ONE',
  DOWNLOAD_BATCH: 'SV_DOWNLOAD_BATCH',
  GET_SETTINGS: 'SV_GET_SETTINGS',
  UPDATE_SETTINGS: 'SV_UPDATE_SETTINGS',
  GET_HISTORY: 'SV_GET_HISTORY',
  CLEAR_HISTORY: 'SV_CLEAR_HISTORY',
  NATIVE_PING: 'SV_NATIVE_PING',
  NATIVE_DOWNLOAD: 'SV_NATIVE_DOWNLOAD',
};

export const NATIVE_HOST_NAME = 'com.socialvault.helper';

export const DEFAULT_SETTINGS = {
  showFloatingButton: true,
  autoConvertWebpToGif: true,
  subFolder: 'SocialVault',
  enabledPlatforms: {
    facebook: true,
    instagram: true,
    tiktok: true,
    douyin: true,
    x: true,
    threads: true,
    youtube: true,
    zingmp3: true,
    nhaccuatui: true,
    soundcloud: true,
  },
};

export const STORAGE_KEYS = {
  SETTINGS: 'sv_settings',
  HISTORY: 'sv_history',
};

export const MAX_HISTORY_ITEMS = 100;
