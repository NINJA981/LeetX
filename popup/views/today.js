import {
  MAX_FREEZES,
  computeLongestStreak,
  dailyQuests,
  questDay,
  focusAction,
  formatDuration,
  formatSince,
  fromDateKey,
  nextReward,
  QUEST_BONUS_XP,
  reviewsDueOn,
  rewardText,
  shiftDateKey,
  DAY_MS,
} from '../../scripts/core.js';
import { LeetCodeAPI } from '../../scripts/leetcode.js';
import {
  busy, button, difficultyTag, h, icon, iconButton, mount, openExternal, problemUrl, progressBar, skeleton, toast,
} from '../ui.js';
import { dueReviews } from './reviews.js';

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

let dailyCache = null;
// true / false once LeetCode answers; null while unknown (never show the banner then).
let lcSignedIn = null;
let signInChecked = false;
let pinnedCache = null;

export async function renderToday(ctx) {
  const d = ctx.derived();
  const data = ctx.store.data;
  const roadmaps = await ctx.getRoadmaps().catch(() => null);
  const open = (roadmaps?.[data.roadmap_type === 'neetcode150' ? 'neetcode150' : 'blind75'] || []).filter(p => !d.solvedSlugs.has(p.slug));
  const due = dueReviews(data);
  const contest = contestRow(data);

  return h('div.stack-lg',
    lcSignedIn === false ? signInBanner() : null,
    streakHero(ctx, d),
    focusCard(ctx, d, { due, open }),
    questCard(ctx, d, { due, open }),
    tomorrowCard(ctx, d),
    contest ? h('ul.list', contest) : null,
    await setupChecklist(ctx),
    githubRow(ctx, data),
  );
}

// ---------------------------------------------------------------------------

function signInBanner() {
  return h('div.banner',
    icon('logIn', { size: 16 }),
    h('div.banner-text', h('strong', 'Sign in to LeetCode'), h('span', 'LeetX reads your solves from your leetcode.com session.')),
    button('Open', { size: 'sm', onclick: () => openExternal('https://leetcode.com/accounts/login/') }),
  );
}

function streakHero(ctx, d) {
  const data = ctx.store.data;
  const risk = !d.solvedToday && d.streak > 0 && d.msLeft < 3 * 3600 * 1000;
  const goalMet = d.todayCount >= d.goal;
  const longest = computeLongestStreak(data.solve_history, data.frozen_days);

  // Celebrate a streak that grew since the popup was last opened.
  const grew = d.streak > (data.streak_seen || 0);
  if (d.streak !== data.streak_seen) ctx.set({ streak_seen: d.streak });

  let tone = 'muted';
  let status;
  if (d.solvedToday && goalMet) {
    tone = 'success';
    status = d.goal > 1 ? `Goal hit: ${d.todayCount} solved today` : 'Done for today. See you tomorrow.';
  } else if (d.solvedToday) {
    tone = 'success';
    status = `Streak safe · ${d.goal - d.todayCount} more to hit your goal`;
  } else if (d.streak > 0) {
    tone = risk ? 'danger' : 'warning';
    status = `${formatDuration(d.msLeft)} left to keep your streak`;
  } else {
    // After a break, the old best is the thing to chase.
    status = longest > 1 ? `Your best run is ${longest} days. One solve starts the next.` : 'Solve one problem today to start a streak';
  }

  const best = longest > d.streak ? `Best ${longest} days` : d.streak > 1 ? 'Your best streak yet' : null;
  const freezeTitle = `Streak freezes cover a missed day automatically. You earn one every 7 streak days (max ${MAX_FREEZES}).`;

  return h('section.hero', { 'aria-label': 'Streak' },
    h('div.hero-main',
      h('div.hero-figure',
        h(`span.hero-flame.is-${d.solvedToday ? 'hot' : risk ? 'risk' : d.streak ? 'warm' : 'cold'}`, icon('flame', { size: 26 })),
        h(`span.hero-number${grew ? '.is-new' : ''}`, String(d.streak)),
        h('span.hero-unit', d.streak === 1 ? 'day' : 'days'),
      ),
      h(`p.hero-status.tone-${tone}`, h('span.status-dot'), status),
      h('p.hero-sub',
        best ? h('span', best) : null,
        h(`span.freeze${d.freezes ? '' : '.is-empty'}`, { title: freezeTitle },
          icon('snowflake', { size: 12 }),
          d.freezes ? `${d.freezes} ${d.freezes === 1 ? 'freeze' : 'freezes'}` : 'No freezes',
        ),
      ),
    ),
    goalRing(d),
    weekStrip(data.solve_history, d, { risk, grew }),
  );
}

function questCard(ctx, d, { due, open }) {
  const data = ctx.store.data;
  const day = questDay(data.today_solves, d.today, due.length);
  // Remember that a review was on offer, so clearing it does not swap the quest out.
  if (day.hasReview && data.today_solves?.hasReview !== true) ctx.set({ today_solves: day });
  const quests = dailyQuests({ ...day, solves: day.items });
  const done = quests.filter(q => q.done).length;
  const cleared = done === quests.length || data.quests_rewarded === d.today;
  // Every open quest leads straight to a problem that completes it.
  const target = {
    solve: () => due[0] || open[0],
    review: () => due[0],
    new: () => open[0],
    stretch: () => open.find(p => p.difficulty !== 'Easy'),
  };
  const go = id => {
    const problem = target[id]();
    openExternal(problem ? problemUrl(problem.slug) : 'https://leetcode.com/problemset/');
  };

  return h(`section.quests${cleared ? '.is-cleared' : ''}`, { 'aria-label': 'Daily quests' },
    h('div.quests-head',
      h('h2.section-title', 'Daily quests'),
      h('span.section-meta', cleared ? 'All done. New ones tomorrow.' : `+${QUEST_BONUS_XP} XP for all ${quests.length}`),
    ),
    h('div.segments', { role: 'img', 'aria-label': `${done} of ${quests.length} quests done` },
      quests.map((_, i) => h(`span.segment-pip${i < done ? '.is-filled' : ''}`))),
    h('ul.quest-list', quests.map(q => {
      const content = [icon(q.done ? 'circleCheck' : 'circle', { size: 16 }), h('span.quest-title', q.title)];
      return h(`li.quest${q.done ? '.is-done' : ''}`, q.done
        ? h('div.quest-row', content, h('span.sr-only', 'done'))
        : h('button.quest-row', { type: 'button', onclick: () => go(q.id) }, content, icon('chevronRight', { size: 14 })));
    })),
  );
}

/** Why to open LeetX again: what is waiting and what is close. */
function tomorrowCard(ctx, d) {
  const reviews = reviewsDueOn(ctx.store.data.review_schedule, Date.now() + DAY_MS);
  // The streak that will be on the line tomorrow counts today once it is solved.
  const reward = nextReward({ streak: d.streak, freezes: d.freezes });
  return h('section.tomorrow', { 'aria-label': 'Coming up' },
    h('h2.section-title', d.solvedToday ? 'Tomorrow' : 'Coming up'),
    h('p.tomorrow-reward', rewardText(reward)),
    progressBar(reward.progress, { tone: 'accent', label: rewardText(reward) }),
    h('p.tomorrow-sub', [
      'A fresh daily challenge and three new quests',
      reviews ? `${reviews} ${reviews === 1 ? 'review' : 'reviews'} waiting` : null,
    ].filter(Boolean).join(' · ')),
  );
}

function goalRing(d) {
  const pct = Math.min(1, d.todayCount / d.goal);
  const r = 22;
  const c = 2 * Math.PI * r;
  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('viewBox', '0 0 56 56');
  svg.setAttribute('class', 'ring');
  for (const [cls, dash] of [['ring-track', null], ['ring-fill', `${c * pct} ${c}`]]) {
    const circle = document.createElementNS(svgNS, 'circle');
    circle.setAttribute('cx', 28);
    circle.setAttribute('cy', 28);
    circle.setAttribute('r', r);
    circle.setAttribute('class', cls);
    if (dash) circle.setAttribute('stroke-dasharray', dash);
    svg.appendChild(circle);
  }
  return h(`div.goal${pct >= 1 ? '.is-done' : pct === 0 ? '.is-empty' : ''}`, { title: `Daily goal: ${d.todayCount} of ${d.goal}`, role: 'img', 'aria-label': `Daily goal ${d.todayCount} of ${d.goal}` },
    svg,
    h('div.goal-label',
      pct >= 1 ? icon('check', { size: 18 }) : h('span.goal-count', `${Math.min(d.todayCount, d.goal)}/${d.goal}`),
    ),
    h('span.goal-caption', 'today'),
  );
}

/** A solved or frozen day keeps the streak line unbroken. */
function weekStrip(history = {}, d, { risk = false, grew = false } = {}) {
  const todayDate = fromDateKey(d.today);
  const monday = shiftDateKey(d.today, -((todayDate.getDay() + 6) % 7));
  const days = WEEKDAYS.map((label, i) => {
    const key = shiftDateKey(monday, i);
    const done = (history[key] || 0) > 0;
    const frozen = !done && d.frozenDays.has(key);
    const isToday = key === d.today;
    const state = frozen ? 'frozen' : done ? (isToday ? 'done today' : 'done') : isToday ? 'today' : key > d.today ? 'future' : 'missed';
    return { label, key, done, frozen, isToday, state, kept: done || frozen };
  });

  return h(`ol.week${grew ? '.is-drawing' : ''}`, { 'aria-label': 'This week' },
    days.map((day, i) => {
      const prev = days[i - 1];
      const classes = [day.state.split(' ').join('.')];
      if (prev?.kept && day.kept) classes.push('link', ...(prev.frozen || day.frozen ? ['is-ice'] : []));
      else if (prev?.kept && day.isToday) classes.push('pending', ...(risk ? ['is-risk'] : []));
      const title = `${fromDateKey(day.key).toDateString()}${day.done ? ` · ${history[day.key]} solved` : day.frozen ? ' · covered by a streak freeze' : ''}`;
      return h(`li.week-day.${classes.join('.')}`, { title },
        h('span.week-label', day.label),
        h('span.week-cell', day.done ? icon('check', { size: 12 }) : day.frozen ? icon('snowflake', { size: 12 }) : null),
      );
    }),
  );
}

// ---------------------------------------------------------------------------
// Setup checklist: shown to new users until done or dismissed
// ---------------------------------------------------------------------------

async function isPinned() {
  if (pinnedCache !== null) return pinnedCache;
  try {
    pinnedCache = chrome.action.getUserSettings ? Boolean((await chrome.action.getUserSettings()).isOnToolbar) : null;
  } catch {
    pinnedCache = null;
  }
  return pinnedCache;
}

async function setupChecklist(ctx) {
  const data = ctx.store.data;
  if (data.checklist_dismissed) return null;
  const pinned = await isPinned();
  const items = [
    { done: lcSignedIn ?? Boolean(data.leetcode_username), title: 'Sign in to LeetCode', action: () => openExternal('https://leetcode.com/accounts/login/') },
    { done: Boolean(data.last_solve), title: 'Solve a problem with LeetX on', action: () => openExternal('https://leetcode.com/problemset/') },
    { done: Boolean(data.github_token), title: 'Back up solutions to GitHub', action: () => ctx.navigate('settings') },
    { done: Boolean(data.my_squad_code || data.ever_joined_squad), title: 'Join or start a squad', action: () => ctx.navigate('squad') },
  ];
  if (pinned !== null) items.push({ done: pinned, title: 'Pin LeetX to your toolbar', hint: 'Puzzle icon → pin LeetX, so your streak is always visible' });
  const done = items.filter(i => i.done).length;
  if (done === items.length) return null;

  return h('section.checklist',
    h('div.checklist-head',
      h('div',
        h('div.checklist-title', 'Get set up'),
        h('div.muted', `${done} of ${items.length} done`),
      ),
      iconButton('x', 'Dismiss setup checklist', { onclick: async () => { await ctx.set({ checklist_dismissed: true }); ctx.rerender(); } }),
    ),
    progressBar(done / items.length, { tone: 'success', label: 'Setup progress' }),
    h('ul.checklist-items', items.map(item => h(`li.check-item${item.done ? '.is-done' : ''}`,
      h('span.check-mark', icon(item.done ? 'circleCheck' : 'circle', { size: 16 })),
      h('div.check-text', h('span', item.title), item.hint && !item.done ? h('span.check-hint', item.hint) : null),
      !item.done && item.action ? iconButton('chevronRight', item.title, { onclick: item.action }) : null,
    ))),
  );
}

// ---------------------------------------------------------------------------

const REASONS = {
  review: 'Due for review. The quickest way to keep your streak.',
  daily: "Today's daily challenge",
  plan: 'Next on your plan',
};

function focusCard(ctx, d, { due, open }) {
  const container = h('section.focus', { 'aria-label': 'Next step', 'aria-live': 'polite' }, skeleton(3));

  const paint = daily => {
    const action = focusAction({ todayCount: d.todayCount, goal: d.goal, due, daily, plan: open[0], solvedSlugs: d.solvedSlugs });
    container.classList.toggle('is-done', action.kind === 'done');
    if (action.kind === 'done') {
      mount(container,
        h('div.focus-done', icon('circleCheck', { size: 22 }),
          h('div',
            h('div.focus-name', "You're done for today"),
            h('p.focus-reason', `${d.todayCount} solved. Your ${d.streak}-day streak is safe.`),
          ),
        ),
        button('Solve one more', { variant: 'ghost', size: 'sm', onclick: () => ctx.navigate('roadmap') }),
      );
      return;
    }
    const p = action.problem;
    const url = action.kind === 'daily' ? p.url : problemUrl(p.slug);
    mount(container,
      h('p.focus-reason', REASONS[action.kind]),
      h('h2.focus-name', action.kind === 'daily' ? `${p.id}. ${p.title}` : p.title),
      h('div.daily-meta',
        p.difficulty ? difficultyTag(p.difficulty) : null,
        (action.kind === 'daily' ? p.topics.slice(0, 2) : [p.category]).filter(Boolean).map(t => h('span.topic', t)),
      ),
      button(action.kind === 'review' ? 'Review now' : d.solvedToday ? 'Keep going' : 'Start solving', { variant: 'primary', class: 'btn-block', iconRight: 'arrowRight', onclick: () => openExternal(url) }),
      h('button.link-btn.focus-alt', { type: 'button', onclick: () => ctx.navigate('roadmap') }, 'Choose a different problem'),
    );
  };

  if (dailyCache?.date === d.today) {
    paint(dailyCache.data);
  } else {
    (async () => {
      const [daily, signedIn] = await Promise.all([
        LeetCodeAPI.getDailyChallenge(),
        signInChecked ? Promise.resolve(lcSignedIn) : LeetCodeAPI.getSignInState(),
      ]);
      dailyCache = { date: d.today, data: daily };
      // Paint even if not mounted yet: a fast answer can beat the rest of the view.
      paint(daily);
      if (!signInChecked) {
        signInChecked = true;
        lcSignedIn = signedIn;
        // Refresh once so the sign-in banner and setup checklist reflect reality.
        if (signedIn !== null) ctx.rerender();
      }
    })();
  }
  return container;
}

// ---------------------------------------------------------------------------

function contestRow(data) {
  const now = Date.now();
  const contest = (data.contests_cache?.list || []).find(c => c.startTime > now && c.startTime - now < 24 * 3600 * 1000);
  if (!contest) return null;
  const url = `https://leetcode.com/contest/${encodeURIComponent(contest.slug)}/`;
  return h('li.list-row',
    h('button.list-main', { type: 'button', onclick: () => openExternal(url) },
      h('span.list-icon.tone-warning', icon('trophy', { size: 14 })),
      h('span.list-text',
        h('span.list-title', contest.title),
        h('span.list-sub', `Starts in ${formatDuration(contest.startTime - now)} · ${new Date(contest.startTime).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`),
      ),
      h('span.row-cta', 'Register'),
    ),
  );
}

function githubRow(ctx, data) {
  if (!data.github_token) {
    return h('section.gh-row',
      h('span.gh-icon', icon('github', { size: 16 })),
      h('div.gh-text', h('span.gh-title', 'Back up every solve to GitHub'), h('span.gh-sub', 'Code, notes and runtime, one commit per problem')),
      button('Connect', { size: 'sm', onclick: () => ctx.navigate('settings') }),
    );
  }

  const status = data.sync_status || {};
  const repo = `${data.github_repo_owner || ''}/${data.github_repo_name || 'leetcode-submissions'}`;
  const syncing = status.state === 'syncing' && Date.now() - (status.updatedAt || 0) < 120000;
  const err = status.state === 'error' ? status.message : data.github_last_error?.message;
  let sub;
  if (syncing) sub = status.message || 'Syncing…';
  else if (err) sub = err;
  else if (data.github_last_commit) sub = `Last commit ${formatSince(data.github_last_commit.at)} · ${data.github_last_commit.title}`;
  else if (status.lastSync) sub = `Synced ${formatSince(status.lastSync)}`;
  else sub = 'Every accepted solve is committed automatically';

  return h('section.gh-row', { class: err && !syncing ? 'has-error' : '' },
    h('span.gh-icon', icon('github', { size: 16 })),
    h('div.gh-text',
      h('a.gh-title', { href: `https://github.com/${repo}`, onclick: e => { e.preventDefault(); openExternal(`https://github.com/${repo}`); } }, repo),
      h(`span.gh-sub${err && !syncing ? '.tone-danger' : ''}`, sub),
      syncing ? progressBar((status.progress || 5) / 100, { label: 'Sync progress' }) : null,
    ),
    iconButton('refresh', syncing ? 'Syncing' : 'Sync all solutions', {
      class: syncing ? 'is-spinning' : '',
      disabled: syncing,
      onclick: busy(async () => {
        const res = await ctx.sendMessage({ type: 'START_FULL_SYNC' });
        if (res?.success === false) throw new Error(res.error);
        toast('Sync started. You can close this popup.');
      }),
    }),
  );
}
