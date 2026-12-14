# Usage data spike (T2): what the Claude logs and the other providers hold

Date: 2026-12-11. Read-only. One-off `python3 -I` scripts in the scratchpad, none in the repo. Only field names, counts, sizes, formats and path patterns are recorded here; no log text was copied.

## Verdicts

Verdict per-session-tokens: go
Verdict dedupe-key: go
Verdict per-skill-loads: go
Verdict skill-load-size: go
Verdict session-link: go
Verdict codex-usage: go (synthetic fixtures only; no data on this machine)
Verdict opencode-usage: go (synthetic fixtures only; the local database is empty)
Verdict antigravity-usage: partial (CLI transcripts: input, output, cache read, model, per conversation; no reasoning or cache write fields; IDE conversations unread)

Dedupe key: message.id
Measured scan time: 6.9 s for a full 30-day scan (about 10.5 s the first time, cold cache, while also gathering statistics); 0.05 s for a second, incremental scan with nothing new.
Log volume: 3484 .jsonl files, 1892 MB (5373 files of all kinds under `~/.claude/projects`, subagent files included) modified in the last 30 days; 464536 lines, 0 unparsable.

The full scan is over 2 s, so decision 8 applies as written: T6 keeps per-file size, mtime and offset (incremental scan).

## Claude session logs

Path: `~/.claude/projects/<cwd, non-alphanumerics as ->/<sessionId>.jsonl`, plus subagent logs deeper in the same tree (3248 of the 5373 recent files sit more than one folder below the project folder). One JSON object per line. Line `type` values seen, with counts: attachment 159891, assistant 71452, user 50481, api-request 38365, api-request-blob 29500, atis-latch 15072, last-prompt 14632, session-owner 12981, queue-operation 11991, system 9584, ai-title 8236, mode 8201. Common top-level keys on conversation lines: `type`, `sessionId`, `timestamp`, `uuid`, `parentUuid`, `isSidechain`, `cwd`, `gitBranch`, `version`, `message`, `requestId`, `agentId`. `timestamp` is on 346678 lines (ISO text); `sessionId` is on 459811.

### Tokens and model (per-session-tokens)

- All 71452 assistant lines carry `message.usage` and `message.model`.
- `message.usage` keys, each on all 71452 lines: `input_tokens`, `output_tokens`, `cache_read_input_tokens`, `cache_creation_input_tokens`, plus `service_tier`, `cache_creation`, `inference_geo`, `speed`. Others on 71437: `output_tokens_details`, `server_tool_use`, `iterations`, `fallback_credit`.
- Each line also has `sessionId` and `timestamp`, so tokens can be summed per day, model and session. Verdict: go.

### De-duplication (dedupe-key)

- One API response is written as several lines, one per content block (block types seen: tool_use 38878, thinking 22717, text 9849, server_tool_use 5, advisor_tool_result 3).
- 71452 assistant lines map to 38101 distinct `message.id` values; 25831 ids appear on more than one line (25835 in the second pass, which counts per-id repeats).
- For every repeated id, the usage numbers (input, output, cache read, cache creation) are identical on all its lines. Counting every line gives 80,993,214 output tokens; counting each `message.id` once gives 37,184,271, so the naive sum is 2.2 times too high. First, last and max of the repeats all give the same total.
- `(message.id, requestId)` gives the same 38101 pairs, so `requestId` works too, but `message.id` is the simpler key.
- 4 ids appear in more than one file (resumed or copied sessions), so the seen-set must be global across files, not per file. Verdict: go with `message.id`.

### Skill loads (per-skill-loads, skill-load-size)

- A skill load is an assistant `tool_use` block with `name` = `Skill` and `input.skill` (the skill name); `input.args` is also present on 82 of the 174 calls (174 calls in 30 days; 173 on the first pass because one file changed meanwhile). The `tool_use` block has an `id`.
- The matching `tool_result` is tiny (21 to 49 characters, median 28): it only says the skill is launching. It is not the load size.
- The skill body arrives in a separate `user` line with `isMeta: true`, `sourceToolUseID` = the `tool_use` id, and `message.content` a list of blocks. 192 such lines matched (a few repeat across files); their size is 65 to 135409 characters, median 5782. So the load size is the character count of that follow-up line, joined by `sourceToolUseID`, not the tool_result. T6 and T10 must use this join. Verdict skill-load-size: go.
- Slash-command skills appear as a `user` line whose string content holds a `<command-name>` tag (100 lines in 30 days); these have no `Skill` tool_use. They count as loads by name only; their size is not measured here. Verdict per-skill-loads: go (tool_use and slash-command forms).
- `~/.claude/skills/.usage.json` exists (34 skills). It is a JSON object keyed by skill name; each value has `first_seen`, `last_used` and `uses`. The timestamps are 20-character ISO strings. It keeps only first and last time and a count, not a timestamp per use, so day-by-day skill history must come from the logs.

### Session link (session-link)

- `~/.claude/sessions/<pid>.json` exists: 9 files at first look, 11 at the last (all pids checked at the first look were alive). Keys: `pid`, `sessionId`, `cwd`, `status`, `statusUpdatedAt`, `updatedAt`, `startedAt`, `procStart`, `name`, `nameSource`, `nameSince`, `kind`, `entrypoint`, `version`, `bridgeSessionId` (8 of 9), `messagingSocketPath`, `peerProtocol`, `peerFeatures`, `pidDomain`, `asksForConvertedSkills`.
- Join: `sessionId` names the log file; the path `~/.claude/projects/<cwd, non-alphanumerics as ->/<sessionId>.jsonl` existed for 8 of 11 files. The three missing are sessions without a log yet or whose `cwd` differs from the log folder, so the scanner should fall back to a search of `*/<sessionId>.jsonl`.
- Not checked: `hc get <id> --json` (the foreground pid of a terminal), because this task may not touch a terminal. The pid-to-`sessionId` half is confirmed; the terminal-to-pid half is left to T6, which can fall back to "Usage names sessions by id" (decision 9). Verdict: go.

### Scan cost (Measured scan time)

A single pass over the 3484 recent .jsonl files, parsing only lines that contain `"usage"`, `"Skill"`, `sourceToolUseID` or `<command-name>` (77147 lines parsed), took 6.9 s. A second pass using stored offsets and stat only took 0.05 s. A pass that parses every line took about 10.5 s. Both are over the 2 s limit of decision 8, so offsets stay.

## Other providers (this machine)

Codex source: none found. `~/.codex` holds 2 files only (`AGENTS.md`, `skills/` content); no `sessions/` folder, no SQLite, no `~/.config/codex`, `~/.local/share/codex` or `~/.cache/codex`. The usual rollout files (`~/.codex/sessions/YYYY/MM/DD/rollout-*.jsonl`) are absent, so there is nothing to read or to validate against. Verdict above: no-go.

OpenCode source: `~/.local/share/opencode/opencode.db` (SQLite, with `-shm` and `-wal`; 108 KB), opened read-only. Tables: `project` (2 rows), `session`, `message`, `part`, `todo`, `permission`, `session_share`, `control_account`, `__drizzle_migrations`. `session`, `message` and `part` have 0 rows here. Columns: `message(id, session_id, time_created, time_updated, data)` and `part(id, message_id, session_id, ..., data)`; tokens and model would sit inside the `data` JSON of `message`, which cannot be confirmed with an empty database. No data on this machine, so no-go; a reader could be added later once real sessions exist.

Antigravity source: `~/.gemini/antigravity/conversations/<uuid>.db` (6 files, 6 MB, SQLite) with tables `trajectory_meta`, `steps` (58 rows in the first file; columns `idx`, `step_type`, `status`, `metadata`, `step_payload`, ... all binary blobs), `gen_metadata` (26 rows, `data` blob), `executor_metadata`, `parent_references`, `trajectory_metadata_blob`, `battle_mode_infos`. Other folders: `~/.gemini/antigravity/brain` (33 files), `~/.gemini/antigravity-cli/` (`history.jsonl`, `conversation_summaries.db`, logs), `~/.config/Antigravity` (an app profile, no session data). The payloads are binary (protobuf-like) with no field names; a `model_id` string occurs in `steps` and `gen_metadata`, but no named token-count field was found. Reading tokens would mean reverse-engineering an undocumented schema. Verdict above: no-go.

Verdict antigravity-limits: go
Antigravity limits source: `agy usage --json` (read-only, about 5 s; JSON with command.data.groups[].buckets[] {window, remaining_fraction, reset_time, disabled}; group names Gemini Models and Claude and GPT models; windows Five Hour and Weekly), measured 2026-12-11 by the session, not by T2

## Update 2026-12-13: Codex, OpenCode and Antigravity readers

Read-only, measured on this machine on 2026-12-13 (only key names, counts and sizes recorded; no log text). The readers in `dg-usage/mods/dg-usage/usage-scan.py` are ported from herdr-powertools `packages/agent-usage` (Apache License 2.0, Copyright 2026 Stefano Ginella); see `NOTICE`.

- Codex: still no `~/.codex/sessions` here. The reader follows the upstream rollout format (`session_meta`, `turn_context`, `event_msg` `token_count` with `info.last_token_usage` and `rate_limits`) and is tested on a synthetic fixture only. Verdict codex-usage: go on fixtures only.
- OpenCode: `opencode.db` is still empty (no `session`, `message` or `part` rows). The reader supports the legacy `session` + `message` schema and the v2 `session_v2` + `session_message` schema, tested on synthetic databases only. Verdict opencode-usage: go on fixtures only.
- Antigravity, CLI: the 2026-12-11 note that tokens could not be read was about the IDE's binary `conversations/*.db`. The CLI keeps plain-text transcripts at `~/.gemini/antigravity-cli/brain/<conversation id>/.system_generated/logs/transcript.jsonl`: 395 files (154 MB), 150 modified in the last 30 days (26.7 MB), 4158 `PLANNER_RESPONSE` lines. Those lines carry `step_index`, `created_at`, `input_tokens`, `output_tokens`, `cache_read_tokens`, and optionally `cache_creation_tokens`, `thinking_tokens` and `model`; `model` is missing on 308 of the 4158 replies. No `thinking_tokens` key appears on any line, so reasoning cannot be reported; `reasoning` is partial for Antigravity. No repeated `step_index` per conversation was seen in 30 days. Conversation title and workspace are in `~/.gemini/antigravity-cli/conversation_summaries.db` (`conversation_id`, `title`, `workspace_uris`), with `history.jsonl` as a fallback. On the final scan: 150 transcripts, 148 with tokens, and one `unknown` model row (3.0M input tokens) that has no price.
- Antigravity, IDE: `~/.gemini/antigravity/brain/*/.system_generated/logs/transcript.jsonl` has 5 files and 95 `PLANNER_RESPONSE` lines with only `step_index` and `created_at` (no token fields; the newest is 174 days old). Together with the binary `conversations/*.db` above, the IDE has no readable token source, so it is noted and never counted. Verdict antigravity-usage: partial.
- `agy usage --json`: its `usage{input_tokens, output_tokens, thinking_tokens, cache_read_tokens, total_tokens}` block is the envelope of that one `usage` command, not session usage: every value was 0 and `num_turns` was 0. Only `command.data.groups[].buckets[]` (the limits) is used.
- Claude `thinking_tokens`: assistant lines carry `message.usage.output_tokens_details.thinking_tokens`. It is a part of `output_tokens` (already in `output_tokens`), so the ledger's `reasoning` field is that part and is never added to `out` again.
- Scan cost with all readers (2026-12-13): cold 11.8 s, warm 0.4 s, cache 5.3 MB, ledger 1.2 MB, 4157 Claude files.
