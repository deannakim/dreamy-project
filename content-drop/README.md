# 콘텐츠 투입 폴더 (`content-drop/`)

새 숏폼 드라마가 준비되면 코드 수정 없이 아래 3단계만으로 앱에 반영됩니다.

1. `TEMPLATE_SERIES/` 폴더를 복사해 새 폴더를 만듭니다 (예: `content-drop/ser_05/`).
2. 폴더 안에 세로 포스터(`poster.jpg`)와 회차 영상(`ep01.mp4`, `ep02.mp4` ... 또는 `meta.json`의 `videoUrl`에 Cloudflare R2 `.mp4` / `.m3u8` URL 입력)을 넣고 `meta.json`을 작성합니다.
3. 프로젝트 루트에서 아래 1줄만 실행합니다:
   ```bash
   npm run content:publish
   ```
   - `public/posters/`, `public/videos/`, `src/data/catalog.json`이 자동 검증·갱신됩니다.
   - `videoUrl`이 채워진 회차는 앱에서 자동으로 실제 `<video>` / HLS 스트리밍 플레이어로 재생됩니다.
