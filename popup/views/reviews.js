/** Due spaced reviews, shared by Practice (and anywhere else that lists them). */
import { dailyQuests, isReviewDue, nextReview, QUEST_BONUS_XP, questDay, toDateKey } from '../../scripts/core.js';
import { awardXp } from '../../scripts/state.js';
import { busy, button, h, icon, openExternal, problemUrl, sectionHeader, toast } from '../ui.js';

const MAX_ROWS = 3;

export function dueReviews(data) {
  return Object.entries(data.review_schedule || {})
    .filter(([, item]) => isReviewDue(item))
    .sort((a, b) => a[1].dueDate - b[1].dueDate)
    .map(([slug, item]) => ({ ...item, slug }));
}

async function rate(ctx, slug, rating) {
  const schedule = { ...(ctx.store.data.review_schedule || {}) };
  const next = nextReview(schedule[slug], rating);
  if (next) schedule[slug] = next;
  else delete schedule[slug];
  await ctx.set({ review_schedule: schedule, reviews_done: (ctx.store.data.reviews_done || 0) + (rating === 'again' ? 0 : 1) });
  if (rating !== 'again') await creditReviewQuest(ctx);
  if (rating === 'again') toast("It'll come back tomorrow");
  else toast(next ? `Nice. Next review in ${next.interval} days` : 'Mastered. Dropped from reviews', { tone: 'success' });
  ctx.rerender();
}

/** "Got it" counts toward today's quests, and pays the bonus if it was the last one. */
async function creditReviewQuest(ctx) {
  const today = toDateKey();
  const day = { ...questDay(ctx.store.data.today_solves, today, 1), reviewed: true };
  await ctx.set({ today_solves: day });
  if (ctx.store.data.quests_rewarded === today || !dailyQuests({ ...day, solves: day.items }).every(q => q.done)) return;
  await ctx.set({ quests_rewarded: today });
  await awardXp(QUEST_BONUS_XP);
}

export function reviewQueue(ctx) {
  const due = dueReviews(ctx.store.data);
  if (!due.length) return null;
  const more = due.length - MAX_ROWS;
  return h('section',
    sectionHeader('Due for review', more > 0 ? h('span.section-meta', `+${more} more`) : null),
    h('ul.list', due.slice(0, MAX_ROWS).map(item => h('li.list-row',
      h('button.list-main', { type: 'button', onclick: () => openExternal(problemUrl(item.slug)), title: 'Solving it again counts as the review' },
        h('span.list-icon.tone-accent', icon('rotate', { size: 14 })),
        h('span.list-text',
          h('span.list-title', item.title),
          h('span.list-sub', item.reps ? `Round ${item.reps + 1}` : 'First review'),
        ),
      ),
      h('div.review-actions',
        button('Again', { size: 'sm', variant: 'ghost', title: 'Struggled: see it again tomorrow', onclick: busy(() => rate(ctx, item.slug, 'again')) }),
        button('Got it', { size: 'sm', title: 'Remembered it: push the next review out', onclick: busy(() => rate(ctx, item.slug, 'good')) }),
      ),
    ))),
  );
}
