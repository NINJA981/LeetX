# Popup redesign for retention

Status: approved to build ("plan and proceed"), 2026-12-22.

## Intent
People should know what to do within a second of opening LeetX, feel the result, and leave knowing why to come back. No fake urgency and no penalties.

## Problem
Today shows a streak, quests, a daily card, a checklist, an up-next list and a GitHub row with similar weight. The user has to decide what to do. After solving, nothing says what tomorrow holds.

## Approaches
1. **Restyle each screen.** Low risk, but the decision burden stays.
2. **One next action, plus tomorrow's reason (chosen).** Reorganises around the habit loop and reuses existing data and views.
3. **Gamified map (levels, path, mascot).** Most novel, but needs new art and state, and risks feeling childish to this audience.

## Design
- **Today:** compact streak and week, then one focus card, quests, "Tomorrow" preview. Setup checklist, contest and GitHub rows below.
- **Focus card priority:** before today's first solve: due review, daily challenge, next plan problem. Under the daily goal: daily, then plan. Goal met: a finished state.
- **Practice** (was Roadmap): review queue and focus topic above the problem list.
- **Progress:** "Almost there" (closest goals) first.
- **Onboarding:** choose a daily goal and reminder time before GitHub.
- **Return triggers:** popup always opens on Today (notifications may still deep-link); the reminder and the solve toast name the next reward.

## Non-goals
New backend, new data collection, a new visual identity, landing page.

## Measuring
The extension has no analytics, so retention change cannot be measured today. Adding any needs consent and a privacy note, and is a separate decision.
