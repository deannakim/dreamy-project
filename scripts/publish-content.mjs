#!/usr/bin/env node
/**
 * Dreamy Project — 1-Command Content Drop Publisher
 * 사용법:
 *   npm run content:publish              (content-drop/ 내 새 시리즈 검증 + public/ 복사 + catalog.json 자동 반영)
 *   npm run content:publish -- --dry-run (파일 변경 없이 검증만 수행)
 */

import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const dropDir = path.join(root, 'content-drop');
const catalogPath = path.join(root, 'src/data/catalog.json');
const publicPostersDir = path.join(root, 'public/posters');
const publicVideosDir = path.join(root, 'public/videos');
const isDryRun = process.argv.includes('--dry-run');
const r2Base = (process.env.VITE_R2_PUBLIC_BASE_URL || '').replace(/\/+$/, '');

if (!fs.existsSync(dropDir)) {
  console.log('content-drop/ 폴더가 없습니다.');
  process.exit(0);
}

const catalog = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));
const validGenres = new Set(Object.keys(catalog.genres));

const folders = fs
  .readdirSync(dropDir, { withFileTypes: true })
  .filter((d) => d.isDirectory() && !d.name.startsWith('TEMPLATE_') && !d.name.startsWith('.'));

if (folders.length === 0) {
  console.log('게시할 새 시리즈 폴더가 없습니다. (TEMPLATE_SERIES를 복사해 새 드라마 폴더를 만드세요)');
  process.exit(0);
}

let addedSeries = 0;
let updatedSeries = 0;

for (const dir of folders) {
  const folderPath = path.join(dropDir, dir.name);
  const metaPath = path.join(folderPath, 'meta.json');
  if (!fs.existsSync(metaPath)) {
    console.warn(`[SKIP] ${dir.name}: meta.json 없음`);
    continue;
  }

  const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
  const sid = meta.id;
  if (!sid || !meta.title || !Array.isArray(meta.episodes) || meta.episodes.length === 0) {
    throw new Error(`[ERROR] ${dir.name}/meta.json 필수 필드(id, title, episodes[]) 누락`);
  }
  for (const g of meta.genreIds || []) {
    if (!validGenres.has(g)) {
      throw new Error(`[ERROR] ${dir.name}: 유효하지 않은 장르 ID "${g}" (허용: ${[...validGenres].join(', ')})`);
    }
  }

  // 포스터 처리
  let posterUrl = meta.posterUrl || '';
  if (meta.posterFile) {
    const srcPoster = path.join(folderPath, meta.posterFile);
    if (!fs.existsSync(srcPoster)) {
      throw new Error(`[ERROR] ${dir.name}: posterFile "${meta.posterFile}" 없음`);
    }
    const ext = path.extname(meta.posterFile) || '.jpg';
    const destName = `${sid}${ext}`;
    if (!isDryRun) {
      fs.mkdirSync(publicPostersDir, { recursive: true });
      fs.copyFileSync(srcPoster, path.join(publicPostersDir, destName));
    }
    posterUrl = r2Base ? `${r2Base}/posters/${destName}` : `./posters/${destName}`;
  }

  // 에피소드 처리
  const episodeIds = [];
  for (const ep of meta.episodes) {
    const epNum = Number(ep.episodeNumber);
    const eid = ep.id || `${sid}_ep_${String(epNum).padStart(2, '0')}`;
    episodeIds.push(eid);

    let videoUrl = ep.videoUrl || '';
    if (ep.videoFile) {
      const srcVid = path.join(folderPath, ep.videoFile);
      if (!fs.existsSync(srcVid)) {
        throw new Error(`[ERROR] ${dir.name}: videoFile "${ep.videoFile}" 없음`);
      }
      const ext = path.extname(ep.videoFile) || '.mp4';
      const destName = `${eid}${ext}`;
      if (!isDryRun) {
        fs.mkdirSync(publicVideosDir, { recursive: true });
        fs.copyFileSync(srcVid, path.join(publicVideosDir, destName));
      }
      videoUrl = r2Base ? `${r2Base}/videos/${destName}` : `./videos/${destName}`;
    }

    let epPosterUrl = ep.posterUrl || posterUrl;
    if (ep.posterFile) {
      const srcEpPoster = path.join(folderPath, ep.posterFile);
      if (!fs.existsSync(srcEpPoster)) {
        throw new Error(`[ERROR] ${dir.name}: ep posterFile "${ep.posterFile}" 없음`);
      }
      const ext = path.extname(ep.posterFile) || '.jpg';
      const destName = `${eid}${ext}`;
      if (!isDryRun) {
        fs.mkdirSync(publicPostersDir, { recursive: true });
        fs.copyFileSync(srcEpPoster, path.join(publicPostersDir, destName));
      }
      epPosterUrl = r2Base ? `${r2Base}/posters/${destName}` : `./posters/${destName}`;
    }

    const isFree = typeof ep.isFree === 'boolean' ? ep.isFree : epNum <= (meta.freeEpisodeCount ?? 3);
    catalog.episodesById[eid] = {
      id: eid,
      seriesId: sid,
      episodeNumber: epNum,
      title: ep.title || `EP ${epNum}`,
      durationSec: Number(ep.durationSec || 60),
      videoUrl,
      posterUrl: epPosterUrl,
      subtitles: Array.isArray(ep.subtitles) ? ep.subtitles : [],
      baseLikeCount: Number(ep.baseLikeCount ?? 0),
      isFree,
      unlockCostCoins: isFree ? 0 : Number(ep.unlockCostCoins ?? 20),
      seedCommentIds: Array.isArray(ep.seedCommentIds) ? ep.seedCommentIds : [],
    };
  }

  const existed = Boolean(catalog.seriesById[sid]);
  catalog.seriesById[sid] = {
    id: sid,
    title: meta.title,
    synopsis: meta.synopsis || '',
    genreIds: meta.genreIds || ['romance'],
    posterUrl,
    posterGradient: meta.posterGradient || 'linear-gradient(160deg, #1f102e 0%, #09090d 100%)',
    badgeKey: meta.badgeKey ?? 'badge.new',
    isTrending: Boolean(meta.isTrending),
    totalEpisodes: episodeIds.length,
    freeEpisodeCount: Number(meta.freeEpisodeCount ?? 3),
    viewCountLabel: meta.viewCountLabel || '신작',
    episodeIds,
  };

  if (!catalog.feedSeriesOrder.includes(sid)) {
    catalog.feedSeriesOrder.unshift(sid);
  }

  if (existed) updatedSeries += 1;
  else addedSeries += 1;
  console.log(`[OK] ${sid} ("${meta.title}") — ${episodeIds.length}화 검증 완료`);
}

if (!isDryRun) {
  fs.writeFileSync(catalogPath, JSON.stringify(catalog, null, 2) + '\n', 'utf8');
  console.log(`\n반영 완료: 신규 ${addedSeries}편, 갱신 ${updatedSeries}편 → src/data/catalog.json 저장됨`);
} else {
  console.log(`\n[DRY-RUN] 검증 통과: 신규 ${addedSeries}편, 갱신 ${updatedSeries}편`);
}
