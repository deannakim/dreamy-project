// LOCKED CONTRACT FILE — Orca 전용 (Aside 수정 금지)
// 정적 카탈로그 로더 + 참조 무결성 검증 + TextKey 보간 헬퍼

import catalogJson from '@/data/catalog.json';
import uiStringsJson from '@/data/uiStrings.json';
import type { CatalogData, TextKey } from '@/contracts/schema';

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
