# «Лыжня» (ski)
Side-view cross-country race; see the header of `Scene.ts` for controls, URL params and the file map.
Tuning lives in `run.ts`: `push()` (rhythm windows, impulse, stamina), `physics()` (glide, climb, jumps), `rivals()` (pace of Vaska / Semyonych).
Calibrate with `?skiGo=ridge&skiAuto=0.6&skiSpeed=5&skiSeed=5` and read `__ski.run` (`t`, `win`, `endGap` px, breath).
Semyonych should be neck and neck with a steady 0.6–0.85 autopilot, Vaska should lose to it by 3–6 s.
