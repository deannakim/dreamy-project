import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  computeSeriesProgressPercent,
  createInitialPersistedState,
  filterDiscoverSeries,
  getActiveVideoId,
  getEpisodeLikeCount,
  getSequentialUnlockPlan,
  isEpisodeUnlocked,
  parsePersistedState,
  resolveResumePosition,
  validateCommentBody,
} from '../src/contracts/rules.ts';
import type { CatalogData } from '../src/contracts/schema.ts';

const root = process.cwd();
const catalogRaw = JSON.parse(fs.readFileSync(path.join(root, 'src/data/catalog.json'), 'utf8'));
const uiStrings = JSON.parse(fs.readFileSync(path.join(root, 'src/data/uiStrings.json'), 'utf8'));
const catalog: CatalogData = { ...catalogRaw, uiStrings };

// 1. Catalog integrity
assert.equal(catalog.feedSeriesOrder.length, 4);
assert.equal(Object.keys(catalog.episodesById).length, 24);
for (const sid of catalog.feedSeriesOrder) {
  const s = catalog.seriesById[sid];
  assert.ok(s, `Missing series ${sid}`);
  assert.equal(s.episodeIds.length, s.totalEpisodes);
  if (s.badgeKey) assert.ok(uiStrings[s.badgeKey], `Missing badgeKey ${s.badgeKey}`);
  for (const gid of s.genreIds) {
    assert.ok(catalog.genres[gid], `Missing genre ${gid}`);
    assert.ok(uiStrings[catalog.genres[gid].labelKey], `Missing genre labelKey ${gid}`);
  }
  for (const eid of s.episodeIds) {
    const ep = catalog.episodesById[eid];
    assert.ok(ep, `Missing episode ${eid}`);
    assert.ok(ep.subtitles.length >= 3, `Subtitles missing on ${eid}`);
    for (const cid of ep.seedCommentIds) {
      assert.ok(catalog.seedCommentsById[cid], `Missing seed comment ${cid}`);
    }
  }
}

// 2. Unlock & coins rules
const ep3 = catalog.episodesById['ser_01_ep_03'];
const ep4 = catalog.episodesById['ser_01_ep_04'];
assert.equal(isEpisodeUnlocked(ep3, []), true);
assert.equal(isEpisodeUnlocked(ep4, []), false);
assert.equal(isEpisodeUnlocked(ep4, ['ser_01_ep_04']), true);

// 2b. Sequential unlock plan (no finale skipping)
const planEp4 = getSequentialUnlockPlan('ser_01_ep_04', [], catalog)!;
assert.equal(planEp4.isBundle, false);
assert.equal(planEp4.totalCostCoins, 20);
assert.deepEqual(planEp4.requiredEpisodes.map((e) => e.id), ['ser_01_ep_04']);

const planEp6All = getSequentialUnlockPlan('ser_01_ep_06', [], catalog)!;
assert.equal(planEp6All.isBundle, true);
assert.equal(planEp6All.totalCostCoins, 60);
assert.deepEqual(planEp6All.requiredEpisodes.map((e) => e.id), [
  'ser_01_ep_04',
  'ser_01_ep_05',
  'ser_01_ep_06',
]);

const planEp6Partial = getSequentialUnlockPlan('ser_01_ep_06', ['ser_01_ep_04'], catalog)!;
assert.equal(planEp6Partial.isBundle, true);
assert.equal(planEp6Partial.totalCostCoins, 40);
assert.deepEqual(planEp6Partial.requiredEpisodes.map((e) => e.id), [
  'ser_01_ep_05',
  'ser_01_ep_06',
]);

// 3. Single Active Video invariant
assert.equal(
  getActiveVideoId(
    {
      activeModal: 'NONE',
      currentScreen: 'SCR_FEED',
      activeFeedIndex: 1,
      player: {
        seriesId: null,
        episodeId: null,
        episodeIndex: 0,
        currentTimeSec: 0,
        playbackStatus: 'IDLE',
        pendingUnlockEpisodeId: null,
        isFallbackTimerMode: false,
      },
    },
    catalog,
  ),
  'ser_02_ep_01',
);
assert.equal(
  getActiveVideoId(
    {
      activeModal: 'MOD_EPISODES',
      currentScreen: 'SCR_FEED',
      activeFeedIndex: 0,
      player: {
        seriesId: null,
        episodeId: null,
        episodeIndex: 0,
        currentTimeSec: 0,
        playbackStatus: 'IDLE',
        pendingUnlockEpisodeId: null,
        isFallbackTimerMode: false,
      },
    },
    catalog,
  ),
  null,
);

// 4. Resume & progress rules
const ser1 = catalog.seriesById['ser_01'];
const resumeNext = resolveResumePosition(
  ser1,
  {
    seriesId: 'ser_01',
    lastEpisodeId: 'ser_01_ep_01',
    lastEpisodeNumber: 1,
    progressSec: 17,
    completedEpisodeIds: ['ser_01_ep_01'],
    updatedAt: 1,
  },
  [],
  catalog,
);
assert.equal(resumeNext.episodeId, 'ser_01_ep_02');
assert.equal(resumeNext.startTimeSec, 0);
assert.equal(
  computeSeriesProgressPercent(ser1, {
    seriesId: 'ser_01',
    lastEpisodeId: 'ser_01_ep_03',
    lastEpisodeNumber: 3,
    progressSec: 18,
    completedEpisodeIds: ['ser_01_ep_01', 'ser_01_ep_02', 'ser_01_ep_03'],
    updatedAt: 2,
  }),
  50,
);

// 5. Discover filter & likes & storage fallback & comment validation
assert.equal(
  filterDiscoverSeries(catalog, { sort: 'trending', selectedGenre: 'ALL', searchQuery: '' }).length,
  3,
);
assert.equal(
  filterDiscoverSeries(catalog, { sort: 'all', selectedGenre: 'thriller', searchQuery: '1304' }).length,
  1,
);
assert.equal(getEpisodeLikeCount(ep3, ['ser_01_ep_03']), ep3.baseLikeCount + 1);
assert.equal(validateCommentBody('   '), null);
assert.equal(validateCommentBody('  대박  '), '대박');
assert.deepEqual(parsePersistedState('{broken json'), createInitialPersistedState());

console.log('CONTRACT_VERIFY_PASS: 24 episodes, 4 series, all pure rules verified.');
