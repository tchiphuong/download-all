import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDownloadPath,
  detectPlatformFromUrl,
  extractVideoUrlsFromPayload,
  inferExtension,
  isDownloadableUrl,
} from '../src/shared/mediaUtils.js';
import { MSG_TYPES } from '../src/shared/constants.js';

test('detectPlatformFromUrl nhận diện đúng 6 mạng xã hội', () => {
  assert.equal(detectPlatformFromUrl('https://www.facebook.com/watch?v=123')?.id, 'facebook');
  assert.equal(detectPlatformFromUrl('https://www.instagram.com/reel/abc')?.id, 'instagram');
  assert.equal(detectPlatformFromUrl('https://www.tiktok.com/@user/video/1')?.id, 'tiktok');
  assert.equal(detectPlatformFromUrl('https://www.douyin.com/video/1')?.id, 'douyin');
  assert.equal(detectPlatformFromUrl('https://x.com/elonmusk/status/1')?.id, 'x');
  assert.equal(detectPlatformFromUrl('https://www.threads.net/@zuck')?.id, 'threads');
  assert.equal(detectPlatformFromUrl('chrome://extensions/'), null);
});

test('isDownloadableUrl loại bỏ blob: và data:', () => {
  assert.equal(isDownloadableUrl('https://cdn.example.com/a.mp4'), true);
  assert.equal(isDownloadableUrl('blob:https://www.facebook.com/123'), false);
  assert.equal(isDownloadableUrl('data:image/png;base64,AAA'), false);
});

test('inferExtension và buildDownloadPath tạo đường dẫn hợp lệ', () => {
  assert.equal(inferExtension('https://pbs.twimg.com/media/abc?format=jpg&name=orig', 'image'), 'jpg');
  const path = buildDownloadPath({
    platform: 'x',
    type: 'image',
    url: 'https://pbs.twimg.com/media/abc?format=png&name=orig',
    author: 'test:user',
    subFolder: 'SocialVault',
  });
  assert.match(
    path,
    /^SocialVault\/x\/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.png$/i,
  );
});

test('Background Worker xử lý SCAN_TAB_MEDIA khi tab chưa có content script', async () => {
  const listeners = [];
  let executeCalls = 0;
  let sendMessageCalls = 0;

  globalThis.chrome = {
    sidePanel: { setPanelBehavior: async () => {} },
    declarativeNetRequest: { updateDynamicRules: async () => {} },
    runtime: {
      onInstalled: { addListener: () => {} },
      onStartup: { addListener: () => {} },
      onMessage: { addListener: (fn) => listeners.push(fn) },
      sendMessage: async () => {},
    },
    tabs: {
      onRemoved: { addListener: () => {} },
      onUpdated: { addListener: () => {} },
      get: async () => ({ id: 99, url: 'https://x.com/home' }),
      sendMessage: async () => {
        sendMessageCalls += 1;
        if (sendMessageCalls === 1) {
          throw new Error('Could not establish connection. Receiving end does not exist.');
        }
        return {
          ok: true,
          items: [{ url: 'https://pbs.twimg.com/media/test.jpg', type: 'image', platform: 'x' }],
        };
      },
    },
    scripting: {
      executeScript: async () => {
        executeCalls += 1;
      },
    },
    storage: {
      local: {
        get: async () => ({}),
        set: async () => {},
      },
    },
    downloads: {
      download: async () => 1,
    },
  };

  await import('../src/background/serviceWorker.js');
  assert.equal(listeners.length, 1);

  const response = await new Promise((resolve) => {
    listeners[0](
      { type: MSG_TYPES.SCAN_TAB_MEDIA, payload: { tabId: 99 } },
      {},
      resolve,
    );
  });

  assert.equal(response.ok, true);
  assert.equal(executeCalls, 2);
  assert.equal(response.items.length, 1);
  assert.equal(response.items[0].url, 'https://pbs.twimg.com/media/test.jpg');
});

test('extractVideoUrlsFromPayload bắt đúng video_versions trên Threads/IG và FB/X', () => {
  const threadsPayload = '{"video_versions":[{"type":101,"url":"https:\\/\\/instagram.fvca1-2.fna.fbcdn.net\\/v\\/t50.2886-16\\/sample.mp4?efg=123\\u0026_nc_ht=instagram.com"}]}';
  const fbPayload = '{"browser_native_hd_url":"https:\\/\\/video.fsgn5-2.fna.fbcdn.net\\/v\\/t42.1790-2\\/hd.mp4"}';

  const threadsVideos = extractVideoUrlsFromPayload(threadsPayload);
  assert.equal(threadsVideos.length, 1);
  assert.equal(threadsVideos[0].url, 'https://instagram.fvca1-2.fna.fbcdn.net/v/t50.2886-16/sample.mp4?efg=123&_nc_ht=instagram.com');

  const fbVideos = extractVideoUrlsFromPayload(fbPayload);
  assert.equal(fbVideos.length, 1);
  assert.equal(fbVideos[0].url, 'https://video.fsgn5-2.fna.fbcdn.net/v/t42.1790-2/hd.mp4');

  const tiktokPayload = JSON.stringify({
    itemList: [
      {
        author: { uniqueId: 'atrass_sekaiichi' },
        video: {
          cover: 'https://p16-common-sign.tiktokcdn.com/cover.jpeg',
          PlayAddrStruct: {
            UrlList: ['https://v16-webapp.tiktok.com/abc/video/tos/alisg/sample/?mime_type=video_mp4'],
          },
        },
      },
    ],
  });
  const ttVideos = extractVideoUrlsFromPayload(tiktokPayload);
  assert.equal(ttVideos.length, 1);
  assert.equal(ttVideos[0].author, 'atrass_sekaiichi');
  assert.equal(ttVideos[0].thumbnail, 'https://p16-common-sign.tiktokcdn.com/cover.jpeg');

  const stickerPayload = JSON.stringify({
    comments: [
      {
        user: { unique_id: 'comment_user' },
        sticker: {
          animate_url: {
            url_list: ['https://p16-tiktokcdn.com/obj/sticker_anim.webp'],
          },
        },
      },
    ],
  });
  const stickers = extractVideoUrlsFromPayload(stickerPayload);
  assert.equal(stickers.length, 1);
  assert.equal(stickers[0].type, 'image');
  assert.equal(stickers[0].quality, 'Sticker');
  assert.equal(stickers[0].author, 'comment_user');
});
