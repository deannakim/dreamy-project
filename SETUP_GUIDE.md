# Dreamy Project — 실서비스 출시 & 콘텐츠 투입 가이드

이 프로젝트는 **코드·DB 스키마·결제 어댑터·네이티브 앱 패키징 설정이 모두 준비된 턴키 상태**입니다.
아래 순서대로 계정 키만 연결하면 App Store / Google Play 출시와 실결제가 바로 동작합니다.

---

## 1단계. Supabase 연결 (DB + 로그인 + 서버 코인 검증, 무료 시작)
1. [supabase.com](https://supabase.com)에서 새 프로젝트 생성 (리전: `Northeast Asia (Seoul)` 권장)
2. 좌측 **SQL Editor** → [supabase/schema.sql](./supabase/schema.sql) 전체 복사 → **Run** 클릭
3. **Authentication > Providers**에서 `Apple`, `Google`, `Email` 활성화
4. **Project Settings > API**에서 `Project URL`, `anon public key` 복사 → 프로젝트 루트 `.env`에 입력:
   ```env
   VITE_SUPABASE_URL=...
   VITE_SUPABASE_ANON_KEY=...
   ```

## 2단계. Cloudflare R2 연결 (영상 저장 · 송신 트래픽 0원)
1. Cloudflare 대시보드 → **R2 Object Storage** → 버킷 생성 (`dreamy-media`) → Public URL 연결
2. `.env`에 `VITE_R2_PUBLIC_BASE_URL=https://your-r2-domain` 입력

## 3단계. RevenueCat 인앱결제 연결 (Apple / Google 결제)
1. App Store Connect & Google Play Console에 아래 4개 소모성(Consumable) 상품 ID 등록:
   - `com.dreamystudio.dreamy.coins.60` (₩1,500)
   - `com.dreamystudio.dreamy.coins.200` (₩4,400)
   - `com.dreamystudio.dreamy.coins.500` (₩9,900)
   - `com.dreamystudio.dreamy.coins.1200` (₩22,000)
2. RevenueCat 프로젝트 생성 → Apple/Google 연결 → SDK 키를 `.env`에 입력:
   - `VITE_REVENUECAT_IOS_KEY`, `VITE_REVENUECAT_ANDROID_KEY`
3. 네이티브 앱 빌드 시 RevenueCat Capacitor 플러그인 설치:
   ```bash
   npm install @revenuecat/purchases-capacitor
   ```

## 4단계. iOS / Android 앱 빌드 (Capacitor)
```bash
npm install @capacitor/ios @capacitor/android
npx cap add ios
npx cap add android
npm run cap:ios      # Mac Xcode 열기 → TestFlight / App Store 제출
npm run cap:android  # Android Studio 열기 → Google Play 제출
```
- **스토어 제출용 필수 URL** (이미 포함됨):
  - 개인정보처리방침: `https://deannakim.github.io/dreamy-project/privacy.html`
  - 이용약관: `https://deannakim.github.io/dreamy-project/terms.html`
- **앱 내 계정 삭제(회원 탈퇴)**: 내 서재 → 계정 관리 → `계정 삭제 (회원 탈퇴)` 내장 완료

## 5단계. 새 드라마 콘텐츠 투입 (1줄 명령)
- `content-drop/TEMPLATE_SERIES`를 복사해 포스터·영상(`mp4` 또는 `.m3u8` URL)·`meta.json` 입력 후:
  ```bash
  npm run content:publish
  ```
