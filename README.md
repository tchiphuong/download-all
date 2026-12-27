# SocialVault — Extension Tải Ảnh, Video & Nhạc Đa Nền Tảng

Chrome Extension (Manifest V3) hỗ trợ bắt và tải ảnh gốc, video HD, GIF/Sticker động và nhạc MP3 trực tiếp từ bài viết hoặc qua Chrome Side Panel ở cạnh phải trình duyệt.

## Nền tảng hỗ trợ

- **Mạng xã hội (bắt trực tiếp trên trình duyệt):** Facebook, Instagram, TikTok, Douyin, X (Twitter), Threads.
- **Nhạc & Video qua Chrome Native Messaging (`yt-dlp` + `ffmpeg`):** YouTube, YouTube Music, Zing MP3, NhacCuaTui, SoundCloud.

## Tính năng chính

- **Chrome Side Panel (`sidepanel.html`):** Giao diện React 19 + Tailwind CSS v4 + HeroUI v3, tự động cập nhật media khi cuộn trang, lọc theo Ảnh / Video / Tất cả, chọn tải hàng loạt, quản lý lịch sử và cài đặt.
- **Nút tải trực tiếp trên trang:** Gắn icon tải SVG gọn nhẹ lên ảnh/video (hiện khi rê chuột vào media) và gắn trực tiếp vào từng dòng bài hát trong playlist YouTube / YouTube Music (không cần bấm Play).
- **Xem trước media (`PreviewModal`):** Phóng to ảnh (có preload ảnh trước/sau), phát lặp video/GIF ngay trong Side Panel, hỗ trợ chuyển đổi sang WebP hoặc GIF động (`GIF89a`).
- **Tự động chuyển WebP / Sticker sang GIF:** Giải mã animated WebP (bao gồm sticker trong chat/bình luận TikTok) bằng `ImageDecoder` + `gifenc` thành file `.gif` động giữ nền trong suốt.
- **Tải MP3 có ảnh bìa vuông & tên chuẩn:** Tự động nhúng ảnh bìa album (`1:1`), metadata ID3, lọc tag rác MV và loại tên nhạc sĩ (`Composer:`/`Lyricist:`) khỏi tên ca sĩ để đặt tên theo chuẩn `<Tên bài hát> - <Ca sĩ>.mp3`.
- **Cơ chế Native Messaging tiết kiệm tài nguyên:** Chỉ chạy `yt-dlp` khi người dùng bấm tải, trả dữ liệu qua Offscreen Document để tải chính thức bằng `chrome.downloads` (hiện trong `Ctrl + J`, không chạy tiến trình nền, không bị IDM bắt ngang).

## Cấu trúc thư mục

```text
download-all/
├── public/
│   ├── icons/                 # Bộ icon PNG (16, 48, 128)
│   ├── manifest.json          # Cấu hình Chrome Extension Manifest V3
│   └── offscreen.html         # Offscreen Document hỗ trợ tải blob/data URL
├── native-host/
│   ├── host.mjs               # Native Messaging Host gọi yt-dlp & ffmpeg
│   └── host.bat               # Script khởi chạy Native Host trên Windows
├── scripts/
│   ├── build-ext.mjs          # Đóng gói background, content, inject, offscreen bằng esbuild
│   ├── generate-icons.mjs     # Tạo icon PNG từ vector
│   └── install-native-host.ps1# Đăng ký Native Host vào Windows Registry (HKCU)
├── src/
│   ├── background/            # Service Worker quản lý tải xuống, DNR rules, lịch sử
│   ├── content/               # Content Script, bộ lọc DOM & các adapter nền tảng
│   ├── hooks/                 # Custom React hooks (useSidePanelData)
│   ├── inject/                # Network Interceptor chạy ở MAIN world
│   ├── offscreen/             # Xử lý chuyển stream local sang data URL
│   ├── shared/                # Hằng số, tiện ích URL, bộ xuất GIF/WebP
│   └── sidepanel/             # Giao diện React + HeroUI v3
└── tests/
    └── extension.test.mjs     # Unit test bằng node:test
```

## Yêu cầu môi trường

- **Node.js** >= 20 (đã kiểm thử với Node.js v22)
- **Python + `yt-dlp` + `ffmpeg`** (chỉ cần khi sử dụng tính năng tải MP3/MP4 từ YouTube, Zing MP3, SoundCloud qua Native Host)

## Hướng dẫn cài đặt & Build

1. Cài đặt dependencies và build extension ra thư mục `dist/`:

```bash
npm install
npm run build
```

2. Nạp extension vào Chrome / Edge / Brave:
   - Mở `chrome://extensions/`
   - Bật **Developer mode**
   - Chọn **Load unpacked** và trỏ vào thư mục `dist/`

3. Kích hoạt Native Messaging (chỉ làm 1 lần cho YouTube / Zing MP3 / SoundCloud):
   - Mở Side Panel trên một tab YouTube, bấm **Copy lệnh cài**, hoặc chạy trực tiếp trong PowerShell với `Extension ID` của bạn:

```powershell
powershell -ExecutionPolicy Bypass -File "e:\Coding\download-all\scripts\install-native-host.ps1" -ExtensionId "<EXTENSION_ID>"
```

## Kiểm thử

Chạy bộ unit test tích hợp:

```bash
node --test tests/extension.test.mjs
```

## Lưu ý

- Các nội dung được bảo vệ bằng **DRM (Widevine)** trên YouTube / YouTube Music không được hỗ trợ tải xuống.
- Sau mỗi lần bấm **Reload** extension ở `chrome://extensions/`, cần tải lại (`F5`) các tab mạng xã hội đang mở sẵn để cập nhật script mới.
