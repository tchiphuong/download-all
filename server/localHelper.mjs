/**
 * Local Media Helper Server (chạy trên 127.0.0.1:47821)
 * Hỗ trợ Chrome Extension tải MP3 / MP4 từ YouTube, YouTube Music, SoundCloud, Zing MP3...
 * thông qua yt-dlp và ffmpeg đã cài sẵn trên máy.
 */
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';

const HOST = '127.0.0.1';
const PORT = 47821;

function sanitizePart(input) {
  return String(input || 'SocialVault')
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
    .replace(/\s+/g, '_')
    .slice(0, 48);
}

function sendJson(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  });
  res.end(JSON.stringify(data));
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 100000) {
        reject(new Error('Dữ liệu gửi lên quá lớn.'));
      }
    });
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('JSON không hợp lệ.'));
      }
    });
    req.on('error', reject);
  });
}

function runCommand(cmd, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { shell: false, windowsHide: true });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => {
      stdout += d.toString();
    });
    child.stderr.on('data', (d) => {
      stderr += d.toString();
    });
    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) {
        resolve(stdout.trim());
      } else {
        reject(new Error(stderr.trim() || `Lệnh thoát với mã ${code}`));
      }
    });
  });
}

function normalizeMediaUrl(rawUrl) {
  try {
    const u = new URL(rawUrl);
    if (u.hostname === 'music.youtube.com' && u.searchParams.get('v')) {
      return `https://www.youtube.com/watch?v=${u.searchParams.get('v')}`;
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

const server = createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    sendJson(res, 204, {});
    return;
  }

  try {
    if (req.method === 'GET' && req.url === '/health') {
      sendJson(res, 200, { ok: true, service: 'SocialVault Helper' });
      return;
    }

    if (req.method === 'POST' && req.url === '/info') {
      const body = await readJsonBody(req);
      if (!isValidHttpUrl(body.url)) {
        sendJson(res, 400, { ok: false, error: 'URL không hợp lệ.' });
        return;
      }
      const raw = await runCommand('python', [
        '-m',
        'yt_dlp',
        '--dump-json',
        '--no-playlist',
        '--skip-download',
        normalizeMediaUrl(body.url),
      ]);
      const info = JSON.parse(raw);
      sendJson(res, 200, {
        ok: true,
        info: {
          title: info.title || '',
          uploader: info.uploader || info.channel || '',
          duration: info.duration || 0,
          thumbnail: info.thumbnail || '',
        },
      });
      return;
    }

    if (req.method === 'POST' && req.url === '/download') {
      const body = await readJsonBody(req);
      if (!isValidHttpUrl(body.url)) {
        sendJson(res, 400, { ok: false, error: 'URL không hợp lệ.' });
        return;
      }

      const mode = body.mode === 'mp4' ? 'mp4' : 'mp3';
      const subFolder = sanitizePart(body.subFolder || 'SocialVault');
      const platform = sanitizePart(body.platform || 'youtube');
      const outDir = join(homedir(), 'Downloads', subFolder, platform);
      mkdirSync(outDir, { recursive: true });

      const uuid = randomUUID();
      const outputTemplate = join(outDir, `${uuid}.%(ext)s`);

      const targetUrl = normalizeMediaUrl(body.url);
      const args =
        mode === 'mp3'
          ? [
              '-m',
              'yt_dlp',
              '--no-playlist',
              '-x',
              '--audio-format',
              'mp3',
              '--audio-quality',
              '0',
              '--embed-thumbnail',
              '--convert-thumbnails',
              'jpg',
              '--add-metadata',
              '-o',
              outputTemplate,
              targetUrl,
            ]
          : [
              '-m',
              'yt_dlp',
              '--no-playlist',
              '-f',
              'bv*[ext=mp4]+ba[ext=m4a]/b[ext=mp4]/b',
              '--merge-output-format',
              'mp4',
              '-o',
              outputTemplate,
              targetUrl,
            ];

      await runCommand('python', args);
      const savedPath = join(outDir, `${uuid}.${mode}`);
      sendJson(res, 200, { ok: true, filename: `${subFolder}/${platform}/${uuid}.${mode}`, savedPath });
      return;
    }

    sendJson(res, 404, { ok: false, error: 'Endpoint không tồn tại.' });
  } catch (err) {
    console.error('Lỗi Local Helper:', err);
    sendJson(res, 500, { ok: false, error: 'Không thể xử lý yêu cầu tải từ yt-dlp.' });
  }
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    // Đã có tiến trình Local Helper đang chạy sẵn ở cổng 47821
    process.exit(0);
  }
  console.error('Lỗi khởi động Local Helper:', err);
  process.exit(1);
});

server.listen(PORT, HOST, () => {
  console.log(`SocialVault Local Helper đang chạy tại http://${HOST}:${PORT}`);
});
