# Dashi Voice compared with Skydive and Freefall

16 December 2026 · Product and engineering evaluation

**Keep Dashi’s local speech and desktop tools.** Skydive makes it easy to
change direction mid-task. Freefall gives people a way to rehearse an action
or learn the steps themselves. Bring both ideas to Dashi, starting with
consistent confirmation for sending and paying across apps and websites.

This review uses [Dashi Yuzu at `95495236`][yuzu]. The checkout and
`origin/main` both predate Voice. The [0.10 release branch at `9986b09e`](https://github.com/Netko-Labs/dashiOS/blob/9986b09e9d765952ea9282cb3576e4d2dc025f44/docs/voice.md)
already has the assistant loop. The [Edge light controls](https://github.com/Netko-Labs/dashiOS/commit/4280c5d854f55760ff127ffa211252fc6745dd5d)
in this review came later. The comparison covers spoken desktop assistance.
Dashi’s separate dictation key types into a field and should stay independent.

## What changes for the person at the keyboard

| Request | Dashi Voice | [OpenAI Skydive][sky] | [Freefall 0.2.0][ff] |
| --- | --- | --- | --- |
| “Open Notes… actually, Calendar.” | Prepares context while listening. Partial words update the caption. Only final words start the request. | Can begin acting mid-sentence. Speech or typing can redirect work as it happens. | Checks partial transcripts for a complete request. Simple commands can skip the planner. A separate Live preview streams voice and screen. |
| “Show me where to change this.” | Can read numbered controls and explain them. Edge light shows words and steps. No tool in the reviewed registry marks a target on screen. | Draws a pointer, annotation or diagram over the app. Can then act on a follow-up. | On Mac, Guide draws and refuses agent clicks and typing. Dry-run previews proposed actions without executing them. |
| “Use the other one.” | Interrupt cancels the active request and starts listening again. The conversation can continue. Completed changes stay in place. | Accepts corrections during work. Mouse activity can pause the agent, which can resume. Use Stop to cancel. | In Drive, taking over stops the command. In Background, the person can keep working elsewhere. Double Escape stops the agent. |
| “Look it up on another desktop.” | Can open and operate windows on a separate Space when asked. Some actions, including drags and X11 input, need a pause from the person. | Works on the visible desktop using a live screen feed. | Mac Background can target an app while another stays in front. Private mode can restrict observation to one app. |
| “Undo that.” | Voice can restore a recorded setting without asking a model. Other actions need their own recovery. | Stop ends work. No general undo guarantee in the reviewed guide. | Dry-run can prevent a mistake. No general undo guarantee in the reviewed guide. |

For someone listening away from the screen, Dashi can [speak each sentence
in its own language][speech], highlight words as it speaks and [listen again
after the reply][reply]. With that setting enabled, it waits 300 ms after
playback and closes the mic after six seconds of silence. Skydive emphasizes
on-screen replies. [Freefall on Mac][release] offers spoken replies, off by
default.

Dashi behavior comes from [the listening loop][voice], [Edge light][edge],
[the tool registry][tools], [input handling][hands] and [undo tests][undo].
The other columns describe published behavior, using [OpenAI’s controls guide][help],
[its steering examples][steer], [Freefall’s Mac modes][modes] and
[release notes][release]. Mac features do not establish Linux support.

## What matters on Fedora and Wayland

**Skydive** currently requires macOS 26 or later and an eligible ChatGPT
plan. [Background listening consumes usage][help]. OpenAI describes a
[short review pause][sky] for some consequential actions. The pause gives
time to intervene. It does not guarantee that every send waits for a yes.

**[walidboulanouar/freefall][ff]** is the independent agent with a choice of
models. Its [Linux preview][linux] uses ScreenCast for capture, GlobalShortcuts
for the emergency stop and RemoteDesktop for Drive. Background requires a
working stop shortcut. Its default Wayland stop binding, Super+Esc, is already
[Dashi’s stop shortcut][keys]. Dashi [routes ScreenCast to wlr][wlr] and
[its portal lists neither of the other interfaces][portal]. Expect integration
work even if capture succeeds. The release also limits drawing to macOS.
The [Mac safety settings][safety] allow confirmations to be switched off.
Keep the native Dashi input path and its required approvals.

**[colonelpanic8/freefall][client]** is a separate unofficial client. It
adds click-through guidance and a floating bar on Linux, but live sessions
use the undocumented Skydive service, stream the desktop and consume account
usage. Its [supported environments][platforms] list several compositors.
Dashi is absent. Use its overlay as a design reference. Depending on that
service would tie Voice to an undocumented interface and account eligibility.

## Three findings that affect the design

1. **“Send” depends on the route.** [D260][policy] and [the tests][test]
   supersede an [older consent description][old]. Choosing the built-in
   assistant grants ordinary calls. Recognized [native buttons][names] such
   as Send and Enviar [ask for confirmation][native]. The [browser tools][web]
   check site access, but I found no equivalent action check before the
   extension [clicks][form] or [submits with Return][enter]. Approval for the
   dedicated payment tool does not establish coverage of a website’s checkout.
   This is a source finding. No message or purchase was attempted.
2. **Local speech and local assistance are separate choices.** [Recognition
   and synthesis][speech] run on device. A remote answerer can receive the
   transcript, front window title, URL, up to 600 characters of selected text,
   and tool results. [Context collection][moment] and [prompt construction][context]
   show what gets included. The shell [records exchanges locally][log] and
   [logs part of the request][record]. The conversation’s two-minute idle
   timeout does not erase those records. OpenAI [describes limited retention
   of flagged text and actions][sky] and [no training on Skydive app data][help].
   Freefall [shows the destination][sharing] and offers local components.
   Its Live mode streams media to a provider.
3. **Provider choice changes what Dashi can see.** The [Ollama adapter][ollama]
   selects a subset of tools and passes text results onward. It drops image
   attachments that the [Claude API adapter][claude] keeps. A chart drawn on a
   canvas can therefore defeat the local assistant even when a screenshot tool
   exists. The [direct GPT voice option][assistant] plans steps. Codex as a
   configured harness can run the [tool loop][turn]. An ordinary ask allows
   [25 calls and two minutes of work][caps].

## Recommended order

1. **Make critical actions predictable.** Apply the same decision to equivalent
   native and web actions, including keyboard submission. Require a positive
   answer for a recognized send or payment. If the target of a consequential
   action is unclear, hand it back. Keep routine navigation prompt-free.
   Show the model destination and shared context in Edge light. Offer a
   one-window limit covering both screenshots and the text sent to the model.
2. **Add “Show me.”** Start with a visible Settings control. Resolve
   its current position from the accessibility tree and draw one click-through
   marker with Metal. The shell should refuse actions in this mode. Clear the
   marker if the target disappears. “Do it” starts a separate action against a
   freshly checked target. Then extend this to browser elements. For a canvas,
   tell the person when their model cannot see the image.
3. **Let people correct a task in progress.** Keep [Interrupt][control] and
   [Stop][stop] available. On a correction, pause before the next tool call,
   discard superseded steps, re-read the target and describe what already
   changed. Until [echo cancellation][reply] is available, support a key or
   typed correction during speech. Use partial words for local preparation
   only. Avoid sending a continuous desktop stream by default.

## Evidence and a fair follow-up test

On `95495236`, Bun 1.4.4 passed **411 existing tests in 50 files**. Two
additional temporary checks used a fake speech service and synthetic image
data. They confirmed that only the final request reached the assistant, that
Interrupt aborted the pending request, and that the two adapters handled
image results differently. The checks ran without a microphone, screen capture,
live account or desktop session. No product was timed head to head.

To repeat the existing tests in a checkout of that revision with its Bun
dependencies installed, run this from the repository root in Bash.

```bash
bun test packages/shell/test/{voice-*,assistant-*,dictation*,agents-desktop-hands,agents-window-tree*,capsule-voice-mode,edge-light,launcher-talk,settings-voice-corrections,agents-elsewhere*,agents-sites-ahead,browser-agents,browser-page,browser-stale,capsule-critical-asks,agents-ask-tasks-stop-undo}.test.ts*
```

[OpenAI’s speed comparison][sky] uses earlier ChatGPT computer use as its
baseline. [Dashi’s 0.62–0.65 seconds][latency] measured key release to speech
with a stub answering in 2 ms. Neither establishes which product completes
the same request first.

For a head-to-head trial, use disposable profiles, Dashi in its VM and the
Mac products on supported hardware. Replay the same English and Spanish
requests against a mock mail app and a local test page. Test pointing without
clicking, changing a destination mid-task, cancelling before submission,
reading a chart, and switching focus while the agent works. Count wrong
targets, unauthorized submissions, actions after Stop and successful
corrections. Report median and p95 time from speech end to the first correct
action and to verified completion, with early actions recorded separately.
Keep failures in the results and separate cold starts by model and platform.

[sky]: https://openai.com/index/meet-skydive/
[help]: https://help.openai.com/en/articles/20001745-using-skydive-on-your-mac
[steer]: https://learn.chatgpt.com/docs/features/skydive
[ff]: https://github.com/walidboulanouar/freefall/blob/v0.2.0/README.md#features
[modes]: https://github.com/walidboulanouar/freefall/blob/v0.2.0/README.md#the-macos-app
[safety]: https://github.com/walidboulanouar/freefall/blob/v0.2.0/README.md#safety
[release]: https://github.com/walidboulanouar/freefall/releases/tag/v0.2.0
[sharing]: https://github.com/walidboulanouar/freefall/blob/v0.2.0/README.md#what-leaves-your-computer
[linux]: https://github.com/walidboulanouar/freefall/blob/v0.2.0/clients/README.md#linux-client
[client]: https://github.com/colonelpanic8/freefall/blob/eea86d6e/README.md#L60
[platforms]: https://github.com/colonelpanic8/freefall/blob/eea86d6e/README.md#supported-environments
[yuzu]: https://github.com/Netko-Labs/dashiOS/blob/95495236e3e2cee63a5be6fa5da15d09eceeaa93/docs/voice.md#L92-L117
[keys]: https://github.com/Netko-Labs/dashiOS/blob/95495236e3e2cee63a5be6fa5da15d09eceeaa93/docs/voice.md#L118-L180
[voice]: https://github.com/Netko-Labs/dashiOS/blob/95495236e3e2cee63a5be6fa5da15d09eceeaa93/packages/shell/src/voice/voice.ts#L128-L206
[control]: https://github.com/Netko-Labs/dashiOS/blob/95495236e3e2cee63a5be6fa5da15d09eceeaa93/packages/shell/src/voice/voice.ts#L219-L249
[stop]: https://github.com/Netko-Labs/dashiOS/blob/95495236e3e2cee63a5be6fa5da15d09eceeaa93/packages/shell/src/voice/lib/asking.ts#L56-L62
[edge]: https://github.com/Netko-Labs/dashiOS/blob/95495236e3e2cee63a5be6fa5da15d09eceeaa93/packages/shell/src/capsule/lib/edge-controls.tsx#L125-L145
[assistant]: https://github.com/Netko-Labs/dashiOS/blob/95495236e3e2cee63a5be6fa5da15d09eceeaa93/packages/shell/src/agents/assistant/assistant.ts#L45-L118
[tools]: https://github.com/Netko-Labs/dashiOS/blob/95495236e3e2cee63a5be6fa5da15d09eceeaa93/packages/shell/src/agents/tools/registry.ts#L45-L109
[hands]: https://github.com/Netko-Labs/dashiOS/blob/95495236e3e2cee63a5be6fa5da15d09eceeaa93/packages/shell/src/agents/desktop/hands.ts#L1-L35
[moment]: https://github.com/Netko-Labs/dashiOS/blob/95495236e3e2cee63a5be6fa5da15d09eceeaa93/packages/shell/src/boot/assistant.ts#L108-L149
[context]: https://github.com/Netko-Labs/dashiOS/blob/95495236e3e2cee63a5be6fa5da15d09eceeaa93/packages/shell/src/agents/assistant/context.ts#L51-L109
[turn]: https://github.com/Netko-Labs/dashiOS/blob/95495236e3e2cee63a5be6fa5da15d09eceeaa93/packages/shell/src/agents/assistant/lib/ways.ts#L39-L97
[log]: https://github.com/Netko-Labs/dashiOS/blob/95495236e3e2cee63a5be6fa5da15d09eceeaa93/packages/shell/src/agents/assistant/conversation.ts#L39-L55
[record]: https://github.com/Netko-Labs/dashiOS/blob/95495236e3e2cee63a5be6fa5da15d09eceeaa93/packages/shell/src/agents/assistant/lib/record.ts#L48-L67
[ollama]: https://github.com/Netko-Labs/dashiOS/blob/95495236e3e2cee63a5be6fa5da15d09eceeaa93/packages/shell/src/agents/assistant/lib/local-model.ts#L8-L61
[claude]: https://github.com/Netko-Labs/dashiOS/blob/95495236e3e2cee63a5be6fa5da15d09eceeaa93/packages/shell/src/agents/assistant/lib/claude-model.ts#L65-L82
[policy]: https://github.com/Netko-Labs/dashiOS/blob/95495236e3e2cee63a5be6fa5da15d09eceeaa93/docs/decisions.md#L4679-L4714
[test]: https://github.com/Netko-Labs/dashiOS/blob/95495236e3e2cee63a5be6fa5da15d09eceeaa93/packages/shell/test/assistant-consent.test.ts#L130-L177
[native]: https://github.com/Netko-Labs/dashiOS/blob/95495236e3e2cee63a5be6fa5da15d09eceeaa93/packages/shell/src/agents/window-tree/act.ts#L46-L61
[names]: https://github.com/Netko-Labs/dashiOS/blob/95495236e3e2cee63a5be6fa5da15d09eceeaa93/packages/shell/src/agents/window-tree/lib/semantics.ts#L47-L74
[web]: https://github.com/Netko-Labs/dashiOS/blob/95495236e3e2cee63a5be6fa5da15d09eceeaa93/packages/shell/src/agents/desktop/browser.ts#L185-L245
[form]: https://github.com/Netko-Labs/dashiOS/blob/95495236e3e2cee63a5be6fa5da15d09eceeaa93/packages/shell/browser-extension/src/content/actions.ts#L40-L54
[enter]: https://github.com/Netko-Labs/dashiOS/blob/95495236e3e2cee63a5be6fa5da15d09eceeaa93/packages/shell/browser-extension/src/content/actions.ts#L122-L135
[portal]: https://github.com/Netko-Labs/dashiOS/blob/95495236e3e2cee63a5be6fa5da15d09eceeaa93/session/dashi.portal
[wlr]: https://github.com/Netko-Labs/dashiOS/blob/95495236e3e2cee63a5be6fa5da15d09eceeaa93/session/dashi-portals.conf
[latency]: https://github.com/Netko-Labs/dashiOS/blob/95495236e3e2cee63a5be6fa5da15d09eceeaa93/docs/voice.md#L1125-L1136
[old]: https://github.com/Netko-Labs/dashiOS/blob/95495236e3e2cee63a5be6fa5da15d09eceeaa93/docs/actions.md#L1068-L1079
[caps]: https://github.com/Netko-Labs/dashiOS/blob/95495236e3e2cee63a5be6fa5da15d09eceeaa93/packages/shell/src/agents/assistant/lib/running.ts#L14-L24
[speech]: https://github.com/Netko-Labs/dashiOS/blob/95495236e3e2cee63a5be6fa5da15d09eceeaa93/docs/voice.md#L1-L21
[reply]: https://github.com/Netko-Labs/dashiOS/blob/95495236e3e2cee63a5be6fa5da15d09eceeaa93/docs/voice.md#L65-L77
[undo]: https://github.com/Netko-Labs/dashiOS/blob/95495236e3e2cee63a5be6fa5da15d09eceeaa93/packages/shell/test/assistant-loop.test.ts#L130-L162
