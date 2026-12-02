// LOCKED CONTRACT FILE — Orca 전용 (Aside 수정 금지)
// 정적 카탈로그 로더 + 참조 무결성 검증 + TextKey 보간 헬퍼

import catalogJson from '@/data/catalog.json';
import uiStringsJson from '@/data/uiStrings.json';
import type { CatalogData, Episode, Series, SeriesId, TextKey } from '@/contracts/schema';
import {
  STUDIO_STORAGE_KEY,
  convertSubmissionToCatalogEntries,
  parseStudioState,
} from '@/contracts/studioRules';

function buildAndValidateCatalog(): CatalogData {
  const data: CatalogData = {
    genres: catalogJson.genres as CatalogData['genres'],
    seriesById: catalogJson.seriesById as CatalogData['seriesById'],
    episodesById: catalogJson.episodesById as CatalogData['episodesById'],
    seedCommentsById: catalogJson.seedCommentsById as CatalogData['seedCommentsById'],
    feedSeriesOrder: catalogJson.feedSeriesOrder,
    uiStrings: uiStringsJson as Record<TextKey, string>,
  };

  for (const seriesId of data.feedSeriesOrder) {
    const series = data.seriesById[seriesId];
    if (!series) {
      throw new Error(`[CatalogError] Missing series in feedSeriesOrder: ${seriesId}`);
    }
    if (series.badgeKey && !(series.badgeKey in data.uiStrings)) {
      throw new Error(`[CatalogError] Missing badgeKey in uiStrings: ${series.badgeKey}`);
    }
    for (const genreId of series.genreIds) {
      const genre = data.genres[genreId];
      if (!genre || !(genre.labelKey in data.uiStrings)) {
        throw new Error(`[CatalogError] Invalid genreId on ${seriesId}: ${genreId}`);
      }
    }
    for (const episodeId of series.episodeIds) {
      const ep = data.episodesById[episodeId];
      if (!ep) {
        throw new Error(`[CatalogError] Missing episode ${episodeId} in ${seriesId}`);
      }
      for (const cmtId of ep.seedCommentIds) {
        if (!data.seedCommentsById[cmtId]) {
          throw new Error(`[CatalogError] Missing seedComment ${cmtId} in ${episodeId}`);
        }
      }
    }
  }

  return data;
}

export const catalog: CatalogData = buildAndValidateCatalog();

export function registerPublishedSeries(series: Series, episodes: Episode[]): void {
  catalog.seriesById[series.id] = series;
  for (const ep of episodes) {
    catalog.episodesById[ep.id] = ep;
  }
  if (!catalog.feedSeriesOrder.includes(series.id)) {
    catalog.feedSeriesOrder.unshift(series.id);
  }
}

export function unregisterPublishedSeries(seriesId: SeriesId): void {
  const existing = catalog.seriesById[seriesId];
  if (existing) {
    for (const eid of existing.episodeIds) {
      delete catalog.episodesById[eid];
    }
    delete catalog.seriesById[seriesId];
  }
  const idx = catalog.feedSeriesOrder.indexOf(seriesId);
  if (idx >= 0) {
    catalog.feedSeriesOrder.splice(idx, 1);
  }
}

// 부팅 시 스튜디오에서 이미 승인(published)된 크리에이터 작품을 카탈로그에 자동 반영
if (typeof window !== 'undefined') {
  try {
    const rawStudio = window.localStorage.getItem(STUDIO_STORAGE_KEY);
    if (rawStudio) {
      const studio = parseStudioState(rawStudio);
      const publishedList = Object.values(studio.submissionsById)
        .filter((sub) => sub.status === 'published')
        .sort((a, b) => (a.reviewedAt ?? a.updatedAt) - (b.reviewedAt ?? b.updatedAt));
      for (const sub of publishedList) {
        const { series, episodes } = convertSubmissionToCatalogEntries(sub);
        registerPublishedSeries(series, episodes);
      }
    }
  } catch {
    // ignore storage read error
  }
}

export function t(key: TextKey, params?: Record<string, string | number>): string {
  const template = catalog.uiStrings[key];
  if (!template) {
    return key;
  }
  if (!params) {
    return template;
  }
  return Object.entries(params).reduce(
    (acc, [paramKey, paramValue]) => acc.replaceAll(`{${paramKey}}`, String(paramValue)),
    template,
  );
}
