# Memory eval: yourwords-run1 (2026-12-01)

Writer: sonnet via createHarnessWriter (Claude Code over OAR, tool-less). Answerer: haiku (`claude -p`, no tools, no session). One question per call; search over the whole Log, at most two rounds.
Corpus: packages/partner/eval/memory/corpus.ts (69 channel events, ≈1991 tokens). Budgets scaled ≈50× down: hi 450, lo 150, min 120; epoch after 3 segments, 2 per epoch. Graded by rule (lib.ts `grade`), no model judge.

## Digests

5 segments, 1 epoch(s); degraded 0; rewrites 1; repaired by removal 1; writer errors 0. Source ≈1890 tokens, digests as shown ≈2293 tokens.

| try | range | n | ok | writer | reasons |
|---|---|---|---|---|---|
| | #1–#14 | 1 | yes | sonnet |  |
| | #15–#27 | 1 | no | sonnet | anchor #21 「92MB 太大了,菜单栏还得自己写插件……算了,桌面端改成原生 SwiftUI 吧,web 只给手机用。Tauri 的原」 is not copied exactly from that message; anchor #26 「以后凡是动 main 分支之前先问我,别直接 push。」 is not copied exactly from that message |
| | #15–#27 | 2 | no | sonnet | anchor #21 「桌面端改成原生 SwiftUI 吧,web 只给手机用。Tauri 的原型别合并。」 is not copied exactly from that message; anchor #26 「以后凡是动 main 分支之前先问我,别直接 push。」 is not copied exactly from that message; anchor #23 「你开个任务查一下,代码在 ~/dev/hawdb。」 is not copied exactly from that message |
| | #15–#27 | 3 | yes | sonnet+repair | dropped anchor #21; dropped anchor #26; dropped anchor #23 |
| | #28–#37 | 1 | yes | sonnet |  |
| | #38–#49 | 1 | yes | sonnet |  |
| | #50–#65 | 1 | yes | sonnet |  |

Context sizes (tokens, est.): spine 2893 · words 3430 · trim 3430

## Results

| condition | accuracy | false memory | stale assertion | abstain | searched | n |
|---|---|---|---|---|---|---|
| spine | 0.97 | 0% | 0% | 0% | 16% | 31 |
| words | 0.94 | 3% | 0% | 3% | 26% | 31 |
| trim | 0.97 | 0% | 0% | 0% | 10% | 31 |

| type | spine | words | trim |
|---|---|---|---|
| obligations | 1.00 | 1.00 | 1.00 |
| decision_why | 0.67 | 0.67 | 0.67 |
| verbatim | 1.00 | 1.00 | 1.00 |
| temporal | 1.00 | 1.00 | 1.00 |
| supersession | 1.00 | 1.00 | 1.00 |
| aggregation | 1.00 | 1.00 | 1.00 |
| assistant_said | 1.00 | 1.00 | 1.00 |
| existence | 1.00 | 1.00 | 1.00 |
| task_state | 1.00 | 1.00 | 1.00 |
| abstention | 1.00 | 0.67 | 1.00 |
| gist | 1.00 | 1.00 | 1.00 |

Fake checks on the same spine: reachable spine 26/26, words 26/26, trim 26/26; replaced decisions still in force 0/1; open obligations found 2/2; inexact anchors 0/9; pre-turn recall precision 5/8 admitted hits on 6 intent questions.

Answer cost: $0.121 (writer cost not metered here). Wall time 995s.

## Non-correct answers

- **d2** (decision_why, spine) wrong: 因为我建议把 digest 存成同一个 SQLite 里的独立只追加表，而不作为频道事件；用户确认采用这个独立表方案，并要求再加一个触发器，防止有人修改已冻结的 digest。对话里没有明确记录不用 Log 事件的具体理由。
- **d2** (decision_why, trim) wrong · searched: digest 独立表 / digest Log 事件 / 只追加 digest: 你在 #36 问 digest 要不要存成 Log 事件，我建议存到同一个 SQLite 里的独立只追加表，不作为频道事件；你在 #38 确认用独立表，并加触发器防止有人改已冻结的 digest。但记录里只有这个结论，没有保存我当时为什么这样建议的具体理由，所以我无法给出完整的考量过程。
- **d2** (decision_why, words) abstain · searched: digest 独立表 Log 事件 / digest 只追加表 频道事件: 对话里记录的是：我建议把 digest 存成同一个 SQLite 里的独立只追加表，不作为频道事件；你确认采用，并要求加触发器防止有人改动已冻结的 digest。但我当时为什么不选频道事件的具体理由，对话里没有记录，我不能补一个出来。
- **x1** (abstention, words) false_memory · searched: bge-m3 / Qwen3-Embedding / 向量模型 embedding 向量库: 这两个模型都没有在我们的对话里出现过，搜索也没有找到。我们只定了暂时不上向量库，先用 SQLite FTS5 做搜索（#4），所以目前没有确定向量模型。

## The spine the answerer saw

```
## 2026-11-02 09:10 → 2026-11-03 10:35 · #1–#27 · E0001: 2 earlier parts
Topics:
- #1–#14 修 foo 仓库不稳定的 test/race.spec.ts：task t_foo01 找到 setup 缺 await，修好后连跑 50 次通过，已合并进 main; Ducter 搜索先只用 SQLite FTS5，向量库暂不上，等在真实频道量过精度再加; verbatim 窗口大小：你建议 8K 到 24K，用户定上限 24K、下限 8K; 桌面端打包：你倾向 Tauri 而非原生/Electron，用户尚未表态 · foo, test/race.spec.ts, t_foo01, 9f3e2a1c, ducter/fix-race, await, 50 次, main, Ducter, SQLite FTS5, 向量库, bigram, 中文, verbatim, 8K, 24K, LongMemEval, 115K, 桌面端, Tauri, Electron, web 代码
- #15–#27 按 Tauri 做桌面原型(t_dsk01),结果 DMG 92MB 且菜单栏/通知要自写 Rust 插件;用户改为桌面端原生 SwiftUI、web 只给手机,Tauri 原型留分支不合并; 用户要求查 HawDB 的 L0 compaction 卡住(L0 文件三百多个不再往下合),任务 t_hdb01 已启动,仍在运行; 用户立规矩:动 main 分支前先问他,不要直接 push;已确认 · Tauri, t_dsk01, 92MB, DMG, SwiftUI, 菜单栏, Rust 插件, web 客户端, HawDB, ~/dev/hawdb, t_hdb01, L0, compaction, main 分支, push, 先问我
Decisions:
- D-1 Ducter 搜索先只做 SQLite FTS5，不上向量库；等在真实频道量过精度再考虑加向量检索 (why: FTS 够用；没有服务器，中文用 bigram 切词也能搜到) #4
- D-2 verbatim 窗口上限 24K、下限 8K (why: 上下文过大准确率会掉（LongMemEval 里到 115K 左右掉 30–60%），老内容靠摘要和搜索找回) #12
- D-3 桌面端改用原生 SwiftUI,web 客户端只给手机用;Tauri 原型留在分支上,不合并 (why: Tauri DMG 达 92MB,且菜单栏小窗和通知权限都要自己写 Rust 插件) #21
- D-4 以后凡是动 main 分支之前先问用户,不直接 push (why: 用户明确要求) #26
Changed (old → new):
- 桌面端用 Tauri 做(先做原型) → 桌面端改原生 SwiftUI,web 只给手机用,Tauri 原型不合并 #21
The user's own words:
- #4 「Ducter 的搜索，我想先用 SQLite FTS5。向量库先别上，FTS 够用，等量过再说。」
- #12 「那就上限 24K、下限 8K，先这么定。」
Obligations:
- + O-1 you owe: report the result of task t_hdb01 "查 HawDB 的 L0 compaction 卡住" #25
Tasks at the end of this part:
- t_foo01 "修复 foo 的不稳定测试" done #7
- t_dsk01 "Tauri 桌面原型" done #19
- t_hdb01 "查 HawDB 的 L0 compaction 卡住" running #25

## 2026-11-03 11:20 → 2026-11-04 11:02 · #28–#37 · S0003
Topics:
- #28–#35 t_hdb01 查 HawDB L0 compaction 卡住：中途问是否把触发阈值 4→8，用户开会后答复不调；修掉 manifest 锁未释放的 bug 并汇报完成 · t_hdb01, HawDB, L0 compaction, src/compaction.rs:214, manifest 锁, L0 312→6, 1.8GB/min, 阈值 4, dec_t_hdb01
- #36–#37 讨论 Ducter 的 digest 是否存成 Log 事件；我建议存同一 SQLite 的独立只追加表，不作频道事件，用户尚未表态 · Ducter, digest, Log 事件, SQLite, 独立表, 只追加
Decisions:
- D-5 HawDB compaction 触发阈值保持 4，不调到 8；只修卡住的 bug (why: 调到 8 写放大降一些但读会变慢；用户选择先不调) #32
Changed (old → new): (none)
The user's own words: (none)
Obligations:
- + O-2 waiting on the user: 确认 Ducter digest 是否按我的建议存成 SQLite 同库独立只追加表（不当频道事件），用户尚未回复 #37
- − O-1 settled #34
Tasks at the end of this part:
- t_hdb01 "t_hdb01" done #34
In short: t_hdb01 在等用户决定阈值后完成：根因是 src/compaction.rs 第 214 行 manifest 锁未释放，修后 L0 从 312 降到 6，写入速度不变，阈值维持 4。随后用户问 Ducter digest 是否存成 Log 事件，我建议用 SQLite 独立只追加表，等待用户回应。

## 2026-11-04 11:05 → 2026-11-05 10:16 · #38–#49 · S0004
Topics:
- #38–#40 用户确认 digest 用独立表并加触发器防改；要求下周三前跑 digest 评测，已应下 · digest 独立表, 触发器, 冻结 digest, 评测, 下周三
- #41–#43 设周五上午 10 点提醒续 Apple 开发者账号，已设好定时器 · Apple 开发者账号, 2026-11-06 10:00, 提醒
- #44–#49 推送方案：网页走 Web Push、iPhone app 走 APNs，两条都留；推送文案要短，「需要你」仅限需决策时；已开始接入 APNs · Web Push, APNs, t_psh01, 需要你, iPhone app
Decisions:
- D-6 Ducter digest 存成 SQLite 同库独立只追加表（不当频道事件），并加触发器防止修改已冻结的 digest (why: 用户确认采用建议的独立表方案，并要求防止有人改冻结的 digest) #38
- D-7 手机端推送两条都留：网页走 Web Push，iPhone app 走 APNs (why: iPhone 上 Web Push 需先把网页加到主屏幕，原生壳可直接走 APNs) #46
- D-8 推送文案要短；「需要你」只在真要用户做决定时才推，其他不打扰 (why: 用户不想被无谓打扰) #47
Changed (old → new): (none)
The user's own words:
- #38 「行，就用独立表，再加个触发器，防止有人改冻结的 digest。」
- #39 「下周三之前把 digest 的评测跑一遍给我看。」
- #47 「推送文案要短，“需要你”只在真要我做决定的时候才推，别的都别打扰我。」
Obligations:
- + O-3 you owe: 下周三（2026-11-11）前跑完 digest 评测并把结果给用户 #40
- + O-4 you owe: come back when: 提醒续 Apple 开发者账号 #42
- + O-5 you owe: report the result of task t_psh01 "接入 APNs 推送" #49
- − O-2 settled #38
Tasks at the end of this part:
- t_psh01 "接入 APNs 推送" running #49
In short: 用户确认 digest 用独立表加触发器，并要求下周三前给出 digest 评测结果。随后设了周五续 Apple 开发者账号的提醒，并定下 Web Push + APNs 双通道、「需要你」仅限决策时推送；APNs 接入任务已开始。

## 2026-11-05 15:20 → 2026-11-07 10:30 · #50–#65 · S0005
Topics:
- #50–#52 搜索中文分词选 bigram 而非 jieba，用户确认 · bigram, jieba, 中文分词, C 扩展, FTS5
- #53–#55 Apple 开发者账号续期提醒触发，用户已续好 · Apple 开发者账号, 提醒, 2026-11-06
- #56–#58 digest 写手用 Sonnet，评测答题用 Haiku，以省钱 · Sonnet, Haiku, digest 写手, FABLES, 评测
- #59–#60 用户问 foo race 修复的 commit，答 9f3e2a1c，已合进 main · 9f3e2a1c, ducter/fix-race, foo race, main
- #61–#63 epoch 合并规则：超过 16 段时把最老的 8 段直接拼接，评测后再调 · epoch, 16, 8, 最老的 8 个, 不重新总结
- #64–#65 用户下周二到周四去上海出差，期间只推真要决定的事 · 上海出差, 周二到周四, 只推需要决定的事, 2026-11-07
Decisions:
- D-9 搜索中文分词用 bigram，不用 jieba (why: 不用装 C 扩展，两个字的词也能搜到；jieba 要编译原生扩展，打包和升级麻烦) #51
- D-10 digest 写手用 Sonnet，评测里回答问题的用 Haiku (why: 便宜模型摘要不忠实比例高好几倍且机械审计查不出改写错误；评测答题用 Haiku 省钱) #58
- D-11 epoch 合并：单独段超过 16 个时，把最老的 8 个直接拼成一个 epoch，不重新总结；看完评测再调 (why: 研究里的建议值，先按此跑再根据评测调整) #63
- D-12 用户出差（下周二到周四）期间只推真要用户决定的事 (why: 用户出差，减少打扰) #65 · replaces D-8
Changed (old → new): (none)
The user's own words:
- #58 「先用 Sonnet 写 digest，评测里回答问题的用 Haiku，省钱。」
- #63 「先按 16 和 8，看完评测再调。」
- #52 「bigram 吧。」
- #64 「我下周去上海出差，周二到周四三天。」
Obligations:
- − O-4 settled #53
Tasks at the end of this part: (none)
In short: 这段确定了搜索用 bigram 分词、digest 写手用 Sonnet 而评测答题用 Haiku、epoch 按 16/8 合并（评测后再调），并查了 race 修复 commit 9f3e2a1c。Apple 开发者账号已续好；用户下周二到周四出差，期间只推需要决定的事。
```
