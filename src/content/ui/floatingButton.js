/**
 * Tạo nút Download SVG gọn nhẹ, chỉ hiện rõ khi di chuột vào ảnh/video.
 */

const STYLE_ID = 'socialvault-injected-style';

export function ensureButtonStyles() {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    .sv-dl-btn {
      position: absolute;
      top: 8px;
      left: 8px;
      z-index: 2147483000;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 28px;
      height: 28px;
      padding: 0;
      border: 1px solid rgba(255, 255, 255, 0.2);
      border-radius: 9999px;
      background: rgba(15, 23, 42, 0.62);
      backdrop-filter: blur(6px);
      -webkit-backdrop-filter: blur(6px);
      color: #f8fafc;
      cursor: pointer;
      box-shadow: 0 2px 8px rgba(15, 23, 42, 0.22);
      opacity: 0;
      pointer-events: none;
      transform: scale(0.92);
      transition: opacity 0.16s ease, transform 0.16s ease, background-color 0.16s ease;
    }
    .sv-media-host:hover > .sv-dl-btn,
    .sv-dl-btn:focus-visible,
    .sv-dl-btn[data-state="loading"],
    .sv-dl-btn[data-state="done"],
    .sv-dl-btn[data-state="error"] {
      opacity: 1;
      pointer-events: auto;
      transform: scale(1);
    }
    .sv-dl-btn:hover {
      background: rgba(13, 148, 136, 0.96);
    }
    .sv-dl-btn[data-state="loading"] {
      background: rgba(30, 41, 59, 0.94);
      cursor: wait;
    }
    .sv-dl-btn[data-state="done"] {
      background: rgba(5, 150, 105, 0.96);
    }
    .sv-dl-btn[data-state="error"] {
      background: rgba(220, 38, 38, 0.96);
    }
    .sv-dl-btn svg {
      width: 15px;
      height: 15px;
      flex-shrink: 0;
    }
    .sv-dl-inline-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 28px;
      height: 28px;
      margin-left: 8px;
      margin-right: 4px;
      padding: 0;
      flex-shrink: 0;
      border: 1px solid rgba(148, 163, 184, 0.35);
      border-radius: 9999px;
      background: rgba(15, 23, 42, 0.72);
      color: #f8fafc;
      cursor: pointer;
      opacity: 0.65;
      transition: opacity 0.16s ease, transform 0.16s ease, background-color 0.16s ease;
    }
    .sv-dl-inline-btn:hover {
      opacity: 1;
      background: rgba(13, 148, 136, 0.96);
      transform: scale(1.06);
    }
    .sv-dl-inline-btn[data-state="loading"] {
      opacity: 1;
      background: rgba(30, 41, 59, 0.94);
      cursor: wait;
    }
    .sv-dl-inline-btn[data-state="done"] {
      opacity: 1;
      background: rgba(5, 150, 105, 0.96);
    }
    .sv-dl-inline-btn[data-state="error"] {
      opacity: 1;
      background: rgba(220, 38, 38, 0.96);
    }
    .sv-dl-inline-btn svg {
      width: 14px;
      height: 14px;
      flex-shrink: 0;
    }
    @keyframes sv-spin {
      from { transform: rotate(0deg); }
      to { transform: rotate(360deg); }
    }
    .sv-spin {
      animation: sv-spin 0.8s linear infinite;
    }
  `;
  document.head.appendChild(style);
}

const SVG_DOWNLOAD = `
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M12 3v12" />
    <path d="m7 10 5 5 5-5" />
    <path d="M5 21h14" />
  </svg>
`;

const SVG_CHECK = `
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M20 6 9 17l-5-5" />
  </svg>
`;

const SVG_ALERT = `
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <circle cx="12" cy="12" r="9" />
    <path d="M12 8v4" />
    <path d="M12 16h.01" />
  </svg>
`;

const SVG_SPINNER = `
  <svg class="sv-spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true">
    <path d="M21 12a9 9 0 1 1-6.219-8.56" />
  </svg>
`;

/**
 * Gắn nút Download vào container vừa khít với ảnh/video.
 * @param {HTMLElement} container
 * @param {() => Promise<void>} onDownload
 * @param {string} [label]
 */
export function attachDownloadButton(container, onDownload, label = 'Tải xuống') {
  if (!container || container.querySelector(':scope > .sv-dl-btn')) return;

  ensureButtonStyles();
  if (window.getComputedStyle(container).position === 'static') {
    container.style.position = 'relative';
  }
  container.classList.add('sv-media-host');

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'sv-dl-btn';
  btn.title = label;
  btn.setAttribute('data-state', 'idle');
  btn.setAttribute('aria-label', label);
  btn.innerHTML = SVG_DOWNLOAD;

  btn.addEventListener('click', async (event) => {
    event.preventDefault();
    event.stopPropagation();

    if (btn.getAttribute('data-state') === 'loading') return;
    btn.setAttribute('data-state', 'loading');
    btn.innerHTML = SVG_SPINNER;

    try {
      await onDownload();
      btn.setAttribute('data-state', 'done');
      btn.innerHTML = SVG_CHECK;
      setTimeout(() => {
        btn.setAttribute('data-state', 'idle');
        btn.innerHTML = SVG_DOWNLOAD;
      }, 2000);
    } catch (err) {
      btn.setAttribute('data-state', 'error');
      btn.title = err?.message || 'Không thể tải media này';
      btn.innerHTML = SVG_ALERT;
      setTimeout(() => {
        btn.setAttribute('data-state', 'idle');
        btn.title = label;
        btn.innerHTML = SVG_DOWNLOAD;
      }, 2600);
    }
  });

  container.appendChild(btn);
}

/**
 * Gắn nút icon Download gọn vào cuối một dòng bài hát trong playlist (không cần play).
 * @param {HTMLElement} row
 * @param {() => Promise<void>} onDownload
 * @param {string} [label]
 */
export function attachInlineDownloadButton(row, onDownload, label = 'Tải MP3') {
  if (!row || row.querySelector('.sv-dl-inline-btn')) return;

  ensureButtonStyles();

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'sv-dl-inline-btn';
  btn.title = label;
  btn.setAttribute('data-state', 'idle');
  btn.setAttribute('aria-label', label);
  btn.innerHTML = SVG_DOWNLOAD;

  btn.addEventListener('click', async (event) => {
    event.preventDefault();
    event.stopPropagation();

    if (btn.getAttribute('data-state') === 'loading') return;
    btn.setAttribute('data-state', 'loading');
    btn.innerHTML = SVG_SPINNER;

    try {
      await onDownload();
      btn.setAttribute('data-state', 'done');
      btn.innerHTML = SVG_CHECK;
      setTimeout(() => {
        btn.setAttribute('data-state', 'idle');
        btn.innerHTML = SVG_DOWNLOAD;
      }, 2200);
    } catch (err) {
      btn.setAttribute('data-state', 'error');
      btn.title = err?.message || 'Không thể tải bài hát này';
      btn.innerHTML = SVG_ALERT;
      setTimeout(() => {
        btn.setAttribute('data-state', 'idle');
        btn.title = label;
        btn.innerHTML = SVG_DOWNLOAD;
      }, 2600);
    }
  });

  row.appendChild(btn);
}
