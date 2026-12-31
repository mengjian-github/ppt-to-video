# Site memory

<!-- site-memory/1 -->

What this site's agents (the engineer, its repairs, the designer and the maker) decided and learned, so a mistake fixed once stays fixed.
Every build, repair and design run reads it first. It is your file: edit, add or delete any line, and add sections of your own.
One line per entry: `- date · what — why: reason (from where)`.
An owner decision that relays your words reads `- date · intent — owner's words: "…" — examples, not rules: … — why: …`: your words kept verbatim, the intent in one sentence, and what you named only as an example.

## Owner decisions
_(none yet)_

## Never do
- 2026-12-31 · Home page length: the 12 frozen sections of "/" must keep their rendered anchors (QA content:section-anchor) and rendered copy must stay ≥80% of the frozen ~3068 words, so home depth can only be reworded/consolidated, ne — why: Post-launch finding asked for a ~5-screen home; trimming 476 duplicate words (to ratio 0.86) only cut 338px, and removing a section or more copy would fail the frozen-anchor and word-ratio checks. (from run_3649ec9c-253)

## Product decisions
- 2026-12-31 · 示例演示固定 6 帧、默认每帧 3 s，状态行总长写 0:18；把 Seconds per slide 改成 6 才是 0:36。首屏未就绪主按钮用 aria-disabled="true" 并写 'Add a deck first'，状态行必须含 'Add a deck'。 — why: tool_specs 的 acceptance（sample-deck-in-order 断言 0:18、timings-sum-into-duration 断言 0:36、nothing-to-export-yet 断言 aria-disabled 与 'Add a deck'）会逐条回放；设计文本里曾误写 0:36，已统一。 (from run_1e4f06f7-314)

## Open issues
- 2026-12-31 · 首屏 1440×900 与 390px 的真实渲染度量从未跑过：render_draft 在本设计阶段连续两轮返回 owner_browser_unavailable（Cloudflare 浏览器本月时长用尽），只有源码级 self_check_draft 通过。 — why: 工程的 build 与 QA 必须自己量工具占比 ≥35%、首屏一屏闭环、手机首屏主按钮在上半区与对比度像素值，不能假定设计阶段已经验证过。 (from run_1e4f06f7-314)

## Lessons
_(none yet)_
