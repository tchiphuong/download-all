/**
 * Hàm tiện ích xử lý URL media, nhận diện nền tảng và tạo tên file an toàn.
 */
import { PLATFORMS } from './constants.js';

/**
 * Xác định nền tảng mạng xã hội từ URL trang web.
 * @param {string} rawUrl
 * @returns {object|null}
 */
export function detectPlatformFromUrl(rawUrl) {
  if (!rawUrl) return null;
  try {
    const { hostname } = new URL(rawUrl);
    const host = hostname.toLowerCase();
    for (const platform of Object.values(PLATFORMS)) {
      if (platform.hosts.some((h) => host === h || host.endsWith(`.${h}`))) {
        return platform;
      }
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Kiểm tra URL media có hợp lệ để tải hay không (loại bỏ blob:, data:, icon nhỏ).
 * @param {string} url
 * @returns {boolean}
 */
export function isDownloadableUrl(url) {
  if (!url || typeof url !== 'string') return false;
  return url.startsWith('https://') || url.startsWith('http://');
}

/**
 * Chuẩn hóa tên file hợp lệ trên Windows/macOS/Linux.
 * @param {string} input
 * @returns {string}
 */
export function sanitizeFilePart(input) {
  return String(input || 'media')
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
    .replace(/\s+/g, '_')
    .slice(0, 48);
}

/**
 * Đoán phần mở rộng file từ URL và loại media.
 * @param {string} url
 * @param {'image'|'video'} type
 * @returns {string}
 */
export function inferExtension(url, type) {
  try {
    const parsed = new URL(url);
    const formatParam = parsed.searchParams.get('format');
    if (formatParam && /^[a-z0-9]{2,5}$/i.test(formatParam)) {
      return formatParam.toLowerCase();
    }
    const mimeParam = parsed.searchParams.get('mime') || '';
    if (mimeParam.includes('audio/mp4')) return 'm4a';
    if (mimeParam.includes('audio/webm')) return 'webm';
    const match = parsed.pathname.match(/\.([a-z0-9]{2,5})$/i);
    if (match) {
      const ext = match[1].toLowerCase();
      if (['jpg', 'jpeg', 'png', 'webp', 'gif', 'mp4', 'mov', 'webm', 'm4v', 'm4a', 'mp3', 'opus'].includes(ext)) {
        return ext === 'jpeg' ? 'jpg' : ext;
      }
    }
    if (parsed.pathname.includes('.webp') || parsed.search.includes('webp')) {
      return 'webp';
    }
  } catch {
    // Bỏ qua nếu URL không parse được, dùng đuôi mặc định theo loại media
  }
  if (type === 'video') return 'mp4';
  if (type === 'audio') return 'm4a';
  return 'jpg';
}

/**
 * Tạo đường dẫn file tải xuống gọn gàng theo thư mục con và nền tảng.
 * @param {object} params
 * @param {string} params.platform
 * @param {'image'|'video'} params.type
 * @param {string} params.url
 * @param {string} [params.author]
 * @param {string} [params.subFolder]
 * @returns {string}
 */
export function buildDownloadPath({ platform, type, url, subFolder }) {
  const folder = sanitizeFilePart(subFolder || 'SocialVault');
  const safePlatform = sanitizeFilePart(platform || 'social');
  const uuid = crypto.randomUUID();
  const ext = inferExtension(url, type);
  return `${folder}/${safePlatform}/${uuid}.${ext}`;
}

/**
 * Băm chuỗi đơn giản để tạo mã định danh ổn định chống trùng lặp media.
 * @param {string} str
 * @returns {number}
 */
export function hashString(str) {
  let hash = 0;
  for (let i = 0; i < str.length; i += 1) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  return hash;
}

/**
 * Chuẩn hóa URL bị escape trong chuỗi JSON (\/ hoặc \u0026).
 * @param {string} raw
 * @returns {string}
 */
export function unescapeJsonUrl(raw) {
  if (!raw || typeof raw !== 'string') return '';
  return raw
    .replace(/\\u0026/g, '&')
    .replace(/\\u002F/gi, '/')
    .replace(/\\\//g, '/')
    .trim();
}

/**
 * Rút trích URL video MP4/HD từ payload text (GraphQL, REST API, hoặc SSR script JSON).
 * @param {string} text
 * @returns {Array<{url: string, type: 'video', quality: string}>}
 */
export function extractVideoUrlsFromPayload(text) {
  if (!text || text.length < 20) return [];

  const found = [];
  const seen = new Set();
  const pushUrl = (raw, quality = 'HD') => {
    const url = unescapeJsonUrl(raw);
    if (!isDownloadableUrl(url) || seen.has(url)) return;
    seen.add(url);
    found.push({ url, type: 'video', quality });
  };

  // 1. Facebook / Threads / IG GraphQL keys
  const keyPatterns = [
    { regex: /"browser_native_hd_url"\s*:\s*"(https?:[^"]+)"/g, quality: 'HD' },
    { regex: /"playable_url_quality_hd"\s*:\s*"(https?:[^"]+)"/g, quality: 'HD' },
    { regex: /"browser_native_sd_url"\s*:\s*"(https?:[^"]+)"/g, quality: 'SD' },
    { regex: /"playable_url"\s*:\s*"(https?:[^"]+)"/g, quality: 'SD' },
  ];
  for (const { regex, quality } of keyPatterns) {
    let match;
    while ((match = regex.exec(text)) !== null) {
      pushUrl(match[1], quality);
    }
  }

  // 2. Instagram & Threads video_versions (hỗ trợ cả cdninstagram.com và *.fbcdn.net)
  if (text.includes('video_versions')) {
    const blockRegex = /"video_versions"\s*:\s*\[([^\]]+)\]/g;
    let blockMatch;
    while ((blockMatch = blockRegex.exec(text)) !== null) {
      const urlRegex = /"url"\s*:\s*"(https?:[^"]+)"/g;
      const firstUrl = urlRegex.exec(blockMatch[1]);
      if (firstUrl) {
        pushUrl(firstUrl[1], 'HD');
      }
    }
  }

  // 3. X (Twitter) video.twimg.com mp4
  if (text.includes('video.twimg.com') || text.includes('video_info')) {
    const mp4Matches = text.match(/https?:\\?\/\\?\/video\.twimg\.com\\?\/[^"'\s\\]+\.mp4[^"'\s\\]*/g) || [];
    for (const rawUrl of mp4Matches) {
      pushUrl(rawUrl, 'MP4');
    }
  }

  // 4. TikTok / Douyin JSON (itemList, aweme_list, comments sticker, PlayAddrStruct.UrlList)
  if (
    text.includes('PlayAddrStruct') ||
    text.includes('UrlList') ||
    text.includes('tiktokcdn') ||
    text.includes('tiktok.com/aweme') ||
    text.includes('douyinvod') ||
    text.includes('playAddr') ||
    text.includes('play_addr') ||
    text.includes('"sticker"')
  ) {
    try {
      const parsed = JSON.parse(text);
      const list = parsed?.itemList || parsed?.aweme_list || [];
      if (Array.isArray(list)) {
        for (const entry of list) {
          const video = entry?.video;
          const urls =
            video?.PlayAddrStruct?.UrlList ||
            video?.bitrateInfo?.[0]?.PlayAddr?.UrlList ||
            video?.play_addr?.url_list ||
            [];
          const bestUrl = urls.find((u) => typeof u === 'string' && u.startsWith('http'));
          if (bestUrl && !seen.has(bestUrl)) {
            seen.add(bestUrl);
            found.push({
              url: bestUrl,
              type: 'video',
              quality: 'HD',
              thumbnail: video?.cover || video?.originCover || '',
              author: entry?.author?.uniqueId || entry?.author?.nickname || '',
            });
          }
        }
      }

      // Bắt sticker và ảnh trong bình luận TikTok (/api/comment/list/)
      if (Array.isArray(parsed?.comments)) {
        for (const c of parsed.comments) {
          const commentAuthor = c?.user?.unique_id || c?.user?.nickname || '';
          const stickerUrls =
            c?.sticker?.animate_url?.url_list ||
            c?.sticker?.static_url?.url_list ||
            [];
          const stickerUrl = stickerUrls.find((u) => typeof u === 'string' && u.startsWith('http'));
          if (stickerUrl && !seen.has(stickerUrl)) {
            seen.add(stickerUrl);
            found.push({
              url: stickerUrl,
              thumbnail: stickerUrl,
              type: 'image',
              quality: 'Sticker',
              author: commentAuthor,
            });
          }
        }
      }
    } catch {
      // Nếu không phải JSON thuần, dùng regex bên dưới
    }

    const ttRegex =
      /"(?:playAddr|downloadAddr|url)"\s*:\s*"(https?:[^"]*(?:tiktokcdn|tiktokv|douyinvod|byte)[^"]*)"|"(https?:[^"]*webapp[^"]*\.tiktok\.com[^"]*\/video\/[^"]*)"/g;
    let match;
    while ((match = ttRegex.exec(text)) !== null) {
      const candidate = match[1] || match[2];
      const url = unescapeJsonUrl(candidate);
      if (!url.includes('.jpg') && !url.includes('.jpeg') && !url.includes('.webp') && !url.includes('.png')) {
        pushUrl(url, 'HD');
      }
    }

    // Bắt sticker/ảnh trong API chat TikTok
    if (text.includes('sticker') || text.includes('animate_url') || text.includes('static_url')) {
      const chatStickerRegex =
        /"(?:sticker_url|animate_url|static_url|image_url)"\s*:\s*(?:\{[^}]*"url_list"\s*:\s*\[\s*"(https?:[^"]+)"|"(https?:[^"]+)")/g;
      let sMatch;
      while ((sMatch = chatStickerRegex.exec(text)) !== null) {
        const stickerUrl = unescapeJsonUrl(sMatch[1] || sMatch[2]);
        if (isDownloadableUrl(stickerUrl) && !seen.has(stickerUrl)) {
          seen.add(stickerUrl);
          found.push({
            url: stickerUrl,
            thumbnail: stickerUrl,
            type: 'image',
            quality: 'Sticker',
          });
        }
      }
    }
  }

  return found;
}
