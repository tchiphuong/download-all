/**
 * Chrome Native Messaging Host cho SocialVault.
 * Chỉ được Chrome khởi chạy khi người dùng bấm tải YouTube/Zing/SoundCloud,
 * xử lý xong sẽ tự thoát ngay lập tức (0% RAM/CPU khi không sử dụng).
 */
import { spawn } from 'node:child_process';
import { createReadStream, existsSync, mkdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const YTDLP_BIN = join(
  process.env.LOCALAPPDATA || '',
  'Packages',
  'PythonSoftwareFoundation.Python.3.13_qbz5n2kfra8p0',
  'LocalCache',
  'local-packages',
  'Python313',
  'Scripts',
  'yt-dlp.exe',
);
const FFMPEG_DIR = join(
  process.env.LOCALAPPDATA || '',
  'Microsoft',
  'WinGet',
  'Packages',
  'yt-dlp.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe',
  'ffmpeg-N-126374-g089a48eb36-win64-gpl',
  'bin',
);

function sanitizePart(input) {
  return String(input || 'SocialVault')
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
    .replace(/\s+/g, '_')
    .slice(0, 48);
}

function sanitizeFileName(input) {
  return String(input || '')
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[. ]+$/, '')
    .slice(0, 100);
}

/**
 * Trích tập tên nhạc sĩ/tác giả từ description (Composer:, Lyricist:) để không ghép nhầm vào ca sĩ.
 * @param {string} description
 * @returns {Set<string>}
 */
function extractComposers(description) {
  const composers = new Set();
  const lines = String(description || '').split(/\r?\n/);
  for (const line of lines) {
    const match = line.match(/^\s*(?:Composer|Lyricist|Writer|Songwriter)\s*:\s*(.+)$/i);
    if (!match) continue;
    for (const part of match[1].split(/[,/&·]/)) {
      const name = part.trim().toLowerCase();
      if (name) composers.add(name);
    }
  }
  return composers;
}

/**
 * Làm sạch danh sách ca sĩ, loại bỏ chữ thừa (- Topic, Official), nhạc sĩ và chống lặp tên.
 * @param {string|string[]} rawArtists
 * @param {Set<string>} [composers]
 * @returns {string}
 */
function cleanArtists(rawArtists, composers = new Set()) {
  const list = Array.isArray(rawArtists)
    ? rawArtists
    : String(rawArtists || '').split(',');

  const seen = new Set();
  const unique = [];
  for (const item of list) {
    const cleaned = String(item || '')
      .replace(/\s*-\s*Topic$/i, '')
      .replace(/\s+Official$/i, '')
      .trim();
    if (!cleaned || cleaned.toLowerCase() === 'anonymous') continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(cleaned);
  }

  // Nếu có nhiều tên và một số tên là Composer/Lyricist thì lọc bỏ tên nhạc sĩ đó
  if (unique.length > 1 && composers.size > 0) {
    const performers = unique.filter((name) => !composers.has(name.toLowerCase()));
    if (performers.length > 0) {
      return performers.join(', ');
    }
  }
  return unique.join(', ');
}

/**
 * Gỡ các tag rác thường gặp trên tiêu đề MV YouTube.
 * @param {string} rawTitle
 * @returns {string}
 */
function cleanTrackTitle(rawTitle) {
  return sanitizeFileName(
    String(rawTitle || '')
      .replace(/\[[^\]]*\]/g, ' ')
      .replace(/\{[^}]*\}/g, ' ')
      .replace(/\((?:official\s*(?:music\s*)?video|official\s*mv|mv\s*official|lyric\s*video|audio|official\s*audio)\)/gi, ' ')
      .replace(/(?:[-|]\s*)?(?:official\s*music\s*video|official\s*mv|mv\s*official)\b/gi, ' '),
  );
}

/**
 * Tạo tên file chuẩn "<Tên bài hát> - <Ca sĩ>" từ metadata của yt-dlp.
 * @param {object} meta
 * @param {string} fallbackId
 * @returns {string}
 */
function buildCleanTrackName(meta, fallbackId) {
  const title = cleanTrackTitle(meta?.track || meta?.title || meta?.fulltitle);
  if (!title) return fallbackId;

  const composers = extractComposers(meta?.description);
  const explicitArtists = cleanArtists(meta?.artists || meta?.artist || '', composers);
  const fallbackChannel = cleanArtists(meta?.uploader || meta?.channel || '');
  const artist = explicitArtists || fallbackChannel;

  if (!artist) return title;
  // Tránh nối thêm tên kênh nếu tiêu đề đã chứa sẵn tên ca sĩ
  if (title.toLowerCase().includes(artist.toLowerCase())) {
    return title;
  }
  return sanitizeFileName(`${title} - ${artist}`);
}

function normalizeMediaUrl(rawUrl) {
  try {
    const u = new URL(rawUrl);
    const isYtHost = u.hostname.endsWith('youtube.com');
    const videoId = u.searchParams.get('v');
    if (isYtHost && videoId) {
      return `https://www.youtube.com/watch?v=${videoId}`;
    }
    return rawUrl;
  } catch {
    return rawUrl;
  }
}

function isValidHttpUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const u = new URL(rawUrl);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

function runCommand(cmd, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { shell: false, windowsHide: true });
    let stderr = '';
    child.stderr.on('data', (d) => {
      stderr += d.toString();
    });
    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(stderr.trim() || `Tiến trình thoát với mã ${code}`));
      }
    });
  });
}

function sendNativeMessage(payload) {
  const jsonBuf = Buffer.from(JSON.stringify(payload), 'utf8');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32LE(jsonBuf.length, 0);
  process.stdout.write(Buffer.concat([lenBuf, jsonBuf]));
}

function readNativeMessage() {
  return new Promise((resolve, reject) => {
    let chunks = Buffer.alloc(0);
    let expectedLength = null;

    process.stdin.on('data', (chunk) => {
      chunks = Buffer.concat([chunks, chunk]);
      if (expectedLength === null && chunks.length >= 4) {
        expectedLength = chunks.readUInt32LE(0);
      }
      if (expectedLength !== null && chunks.length >= 4 + expectedLength) {
        const body = chunks.subarray(4, 4 + expectedLength).toString('utf8');
        try {
          resolve(JSON.parse(body));
        } catch {
          reject(new Error('Dữ liệu Native Message không hợp lệ.'));
        }
      }
    });

    process.stdin.on('error', reject);
  });
}

async function main() {
  try {
    const req = await readNativeMessage();

    if (req?.action === 'ping') {
      sendNativeMessage({ ok: true, service: 'SocialVault Native Host' });
      process.exit(0);
    }

    if (req?.action === 'download') {
      if (!isValidHttpUrl(req.url)) {
        sendNativeMessage({ ok: false, error: 'URL không hợp lệ.' });
        process.exit(0);
      }

      const mode = req.mode === 'mp4' ? 'mp4' : 'mp3';
      const subFolder = sanitizePart(req.subFolder || 'SocialVault');
      const platform = sanitizePart(req.platform || 'youtube');
      const tempDir = join(tmpdir(), 'socialvault-native');
      mkdirSync(tempDir, { recursive: true });

      const uuid = randomUUID();
      const outputTemplate = join(tempDir, `${uuid}.%(ext)s`);
      const targetUrl = normalizeMediaUrl(req.url);

      const ytdlpCmd = existsSync(YTDLP_BIN) ? YTDLP_BIN : 'yt-dlp';
      const ffmpegArgs = existsSync(FFMPEG_DIR) ? ['--ffmpeg-location', FFMPEG_DIR] : [];

      const args =
        mode === 'mp3'
          ? [
              '--no-playlist',
              '--write-info-json',
              ...ffmpegArgs,
              '-x',
              '--audio-format',
              'mp3',
              '--audio-quality',
              '0',
              '--embed-thumbnail',
              '--convert-thumbnails',
              'jpg',
              '--ppa',
              'ThumbnailsConvertor:-vf crop=ih:ih',
              '--add-metadata',
              '-o',
              outputTemplate,
              targetUrl,
            ]
          : [
              '--no-playlist',
              '--write-info-json',
              ...ffmpegArgs,
              '-f',
              'bv*[ext=mp4]+ba[ext=m4a]/b[ext=mp4]/b',
              '--merge-output-format',
              'mp4',
              '-o',
              outputTemplate,
              targetUrl,
            ];

      try {
        await runCommand(ytdlpCmd, args);
      } catch (firstErr) {
        if (String(firstErr?.message || '').includes('403') && targetUrl.includes('youtube.com')) {
          await runCommand(ytdlpCmd, ['--extractor-args', 'youtube:player_client=tv,mweb', ...args]);
        } else {
          throw firstErr;
        }
      }

      const savedPath = join(tempDir, `${uuid}.${mode}`);

      // Nếu có coverUrl gốc (từ YouTube Music player bar), tải và nhúng thay thế thumbnail 16:9
      if (mode === 'mp3' && isValidHttpUrl(req.coverUrl)) {
        try {
          const coverRes = await fetch(req.coverUrl);
          if (coverRes.ok) {
            const coverBuf = Buffer.from(await coverRes.arrayBuffer());
            const coverPath = join(tempDir, `${uuid}_cover.jpg`);
            const mergedPath = join(tempDir, `${uuid}_merged.mp3`);
            writeFileSync(coverPath, coverBuf);
            const ffmpegExe = existsSync(FFMPEG_DIR) ? join(FFMPEG_DIR, 'ffmpeg.exe') : 'ffmpeg';
            await runCommand(ffmpegExe, [
              '-y',
              '-i',
              savedPath,
              '-i',
              coverPath,
              '-map',
              '0:a',
              '-map',
              '1:v',
              '-c',
              'copy',
              '-id3v2_version',
              '3',
              mergedPath,
            ]);
            unlinkSync(savedPath);
            unlinkSync(coverPath);
            writeFileSync(savedPath, readFileSync(mergedPath));
            unlinkSync(mergedPath);
          }
        } catch {
          // Giữ thumbnail mặc định của yt-dlp nếu tải coverUrl thất bại
        }
      }
      const infoPath = join(tempDir, `${uuid}.info.json`);
      let displayBaseName = uuid;

      try {
        if (existsSync(infoPath)) {
          const meta = JSON.parse(readFileSync(infoPath, 'utf8'));
          displayBaseName = buildCleanTrackName(meta, uuid);
          unlinkSync(infoPath);
        }
      } catch {
        // Giữ nguyên UUID nếu không đọc được info.json
      }

      const fileSize = statSync(savedPath).size;
      const token = randomUUID();
      const mimeType = mode === 'mp4' ? 'video/mp4' : 'audio/mpeg';
      const urlFileName = encodeURIComponent(`${displayBaseName}.${mode}`);

      // Mở HTTP loopback tạm thời để extension fetch thành blob: URL, xong tự xóa & thoát
      const fileServer = createServer((httpReq, httpRes) => {
        if (httpReq.url !== `/${token}/${urlFileName}`) {
          httpRes.writeHead(404);
          httpRes.end();
          return;
        }
        httpRes.writeHead(200, {
          'Content-Type': mimeType,
          'Content-Length': String(fileSize),
          'Access-Control-Allow-Origin': '*',
        });
        const stream = createReadStream(savedPath);
        stream.pipe(httpRes);
        httpRes.on('finish', () => {
          setTimeout(() => {
            try {
              unlinkSync(savedPath);
            } catch {
              // Bỏ qua nếu file đã dọn
            }
            fileServer.close(() => process.exit(0));
          }, 400);
        });
      });

      await new Promise((resolve) => {
        fileServer.listen(0, '127.0.0.1', resolve);
      });

      const address = fileServer.address();
      const downloadUrl = `http://127.0.0.1:${address.port}/${token}/${urlFileName}`;

      setTimeout(() => {
        try {
          unlinkSync(savedPath);
        } catch {
          // Bỏ qua
        }
        process.exit(0);
      }, 60000);

      sendNativeMessage({
        ok: true,
        filename: `${subFolder}/${platform}/${displayBaseName}.${mode}`,
        downloadUrl,
      });
      return;
      return;
    }

    sendNativeMessage({ ok: false, error: 'Hành động không được hỗ trợ.' });
    process.exit(0);
  } catch (err) {
    const rawMsg = String(err?.message || 'Lỗi Native Host');
    try {
      writeFileSync(join(__dirname, 'last-error.log'), `[${new Date().toISOString()}]\n${rawMsg}\n`, 'utf8');
    } catch {
      // Bỏ qua nếu không ghi được log
    }
    const errorLine =
      rawMsg
        .split(/\r?\n/)
        .find((line) => line.includes('ERROR:'))
        ?.replace(/^.*ERROR:\s*/, '')
        .slice(0, 180) || 'Không thể tải bằng yt-dlp. Kiểm tra lại link hoặc cập nhật yt-dlp.';
    sendNativeMessage({
      ok: false,
      error: errorLine,
    });
    process.exit(0);
  }
}

main();
