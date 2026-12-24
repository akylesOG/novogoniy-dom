# Blind playtest: can a 12-year-old pick this up and enjoy it?

The builder's own tests know the answers. You don't, and that is your value. The user's words: "check if they are playable, if everything can be
understood even by middle schoolers, and if everything works clearly in practice, not only in theory. If not, fix it."

## 1. Play blind
Do NOT read the game's source, README, e2e script or test hooks first. Use only `node scripts/play.mjs` (its header explains it; use your own `--port`)
and look at every picture. You are twelve, impatient, reading little, holding a phone in one hand. The game is paused while you think.
- Before each action write one line in your notes: what I think I should do, what I expect. After it: what really happened. Mismatches are the findings.
- Play a first visit from a fresh save to the end, then two or three more runs, then the later content. Also do what children do: tap everything, ignore the hint,
  hold too long, drag off the edge, go back in the middle, come back again (`reload` keeps the save), do nothing for a while.
- Use `--film 6` to judge movement and feedback. Repeat a run with `--short --quality 2`, and look at `--lang en` once.
- Judge: do I know what to do within 10 seconds, and why I won or lost? Can I read the text (size, contrast, length, hard words)? Are icons clear without a legend? Do I see
  what is touchable? Does my thumb cover what matters? Is anything unfair, dull, too long, stuck, overlapping, cut off? Did I want one more go, and what for?

## 2. Then read the code and fix
Fix the causes, most harmful first. Prefer showing over telling: a ghost finger, a glow on the thing to touch, a slower first round, one idea at a time, a clearer reaction, larger targets.
Do not add walls of text, tutorials that must be clicked through, or more steps, and do not flatten the challenge or the charm. Real bugs are always fixed. If the first minutes are
confusing by design, redesign them. Keep Russian simple and lively; explain or replace rare words.

## 3. Play blind again
Fresh save, same way, and check that each finding is gone and nothing new appeared. Unlike the first time you now know the game: be strict. Repeat 2–3 until you would hand the phone to
a child without saying a word. Then `npm run typecheck`, `npx vitest run` and the game's e2e (update it only where behaviour changed on purpose).

## Report (at most 14 lines per game)
Verdict before and after (understood within 10 s? finished without help? wanted more?), findings with fixes, what you left alone and why, test results, before/after pictures, anything only a real phone or ear can tell.
