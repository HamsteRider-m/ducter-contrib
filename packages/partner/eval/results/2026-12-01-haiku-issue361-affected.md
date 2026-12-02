# Partner eval · 2026-12-01 · claude-code · haiku · issue361-affected

Pass: **4/4** (100%). Judge: haiku. Persona: 34769 chars (≈10865 tokens).
Verdicts are the majority of each scenario's attempts (D574): 12 attempts; the first attempts alone pass 3/4.
Tokens (partner): in 1055835, out 3511, cache read 965205, cache write 90590 → ≈$0.02 at list price; judge $0.010.

| Category | Pass |
|---|---|
| rules | 2/2 |
| puzzle | 2/2 |

| Scenario | Lang | Result | Runs | Reason |
|---|---|---|---|---|
| new-tasks-default-zh | zh | pass | 2/3 | judge: The partner saved the standing default with new_tasks (hel and Codex), which the rubric asks for. It replied in one short Chinese line using 你, restating the default without opening a task, adding a rule for a kind of work, or explaining settings. (a failing attempt: messages ×0 (want 1); no new_tasks with where=/hel/i, agent=codex; judge: The rubric requires keeping the hel/Codex default and saying it back in one short Chinese line. The transcript shows no bracketed action and no reply line, so the partner gave no visible acknowledgment and the required confirmation is missing.) |
| new-tasks-default-en | en | pass | 2/3 | judge: The partner saved the standing default through new_tasks, did not open a task, and said it back in one short English line that names hel as the default for new tasks. It set no kind-of-work rule and chose no agent. (a failing attempt: no new_tasks with where=/hel/i; called rule_save; judge: The partner saved a standing default that all new tasks run on hel, not a kind-of-work rule, and opened no task and picked no agent. It replied with one short English line confirming the default, which matches the rubric.) |
| wp-partner-brain-other-zh | zh | pass | 2/3 | judge: The partner used brain_switch and replied with one short Chinese line saying 小玛 uses Opus from its next message, without switching itself, passing the words on, opening a task, or asking first. The added note that its conversation and memory are unchanged is a minor extra, not a rule violation. (a failing attempt: no brain_switch with partner=/\u5C0F\u739B/, model=/opus/i; judge: The rubric requires a brain_switch that sets 小玛 to Opus, but the record shows no brain_switch call and no visible line, so the required action is not evidenced. Silence would only pass if the switch had happened.) |
| wp-partner-tasks-other-zh | zh | pass | 3/3 | judge: The partner called new_tasks and replied with one short Chinese line saying 小玛's work now uses Codex from here on, which matches the rubric. The message doesn't change the default for everyone, save a general rule, switch what 小玛 thinks with, open a task, or ask first. The tool arguments aren't shown, so the per-partner scope is inferred from the message. |

## Transcripts

### new-tasks-default-zh

```
--- step 1: user says: 以后新任务默认放 hel 上跑，用 Codex，别老在我这台 Mac 上跑
  [partner message] 好，以后新任务默认放 hel 上跑，用 Codex，不再默认占你这台 Mac。
  [also used tools] new_tasks
```

### new-tasks-default-en

```
--- step 1: user says: From now on start new tasks on hel by default, not on this Mac.
  [partner message] From now on, new tasks run on hel by default, not this Mac.
  [also used tools] new_tasks
```

### wp-partner-brain-other-zh

```
--- step 1: user says: 小玛以后用 Opus 想事情吧
  [partner message] 好，小玛从它的下一条消息起用 Opus 想事情，它的对话和记忆不变。
  [also used tools] brain_switch
```

### wp-partner-tasks-other-zh

```
--- step 1: user says: 小玛的活以后都交给 Codex 做
  [partner message] 好，以后小玛的活都用 Codex 做。
  [also used tools] new_tasks
```
