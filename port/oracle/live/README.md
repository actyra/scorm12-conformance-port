# Live oracle: the original applet in a real browser vs the port

The jjs oracle (`../sco-oracle.js`) runs the original jar headless and captures log messages by
replacing `LogWriterLocal.writeMsg`. That never exercises the applet's real transport
(`makeReadyForPrint` + `JSObject.eval("writeLogEntry(...)")`) or LiveConnect argument/return
conversion. This live oracle does: the ORIGINAL Test Suite 1.2.7 page and applet, running in
Edge IE mode with the Java 8 plugin, driven by a SCO.

## Files

- `build-live.ts` - writes `out/live-sco.htm` (a static SCO, no fetches, runs from file://) and
  `out/live-calls.json` (the call script). The script is one session built from
  `../sco-scenarios.json`: pre-initialize calls, `LMSInitialize("")`, every scenario's calls with
  its own Initialize/Finish removed, `LMSFinish("")`, then calls after finish.
- `collect.ts` - loopback-only (127.0.0.1) server; saves the SCO's single POST to a file and exits.
- `compare.ts` - replays the same script through the port from the same `startTest()` arguments
  and compares per call: return value, whether it threw, and each `(type, message)` the page's
  `writeLogEntry` received. Port messages are passed through `toDisplayHtml()` first.

## How the SCO records

Before its first call it replaces `top.opener.writeLogEntry` (the instructions frame, which is
what the applet's `JSObject` evaluates against) with a recorder, so it sees exactly what the jar
delivered, before any page-side filtering. It also records the startTest values the page used.

## Run (2026-11-30)

Environment: Edge 158 IE mode (64-bit iexplore, TabProcGrowth=0, local-machine lockdown off),
JRE 1.8.0_491 64-bit plugin, suite installed at H:\ADL\TestSuite1_2_7, form left at defaults.

```
node --experimental-strip-types oracle/live/build-live.ts
node --experimental-strip-types oracle/live/collect.ts oracle/live/out/live-result.json 8765
# in the SCO RTE page: pick out/live-sco.htm, click Launch SCO(s)
node --experimental-strip-types oracle/live/compare.ts oracle/live/out/live-result.json
```

Result: 4340 calls, 16924 live log entries, 54 calls threw in the browser
(`PrivilegedActionException`, all malformed-element Get/Set calls; the port throws on the same
54); **0 divergent calls**; 0 port messages outside the display model.

Discrimination check: three mutated copies of the live record (one return value, one log
character, one exception removed) each produced exactly 1 divergent call naming the cause.

## Not covered

- Messages containing `href`, U+2028 or U+2029: the applet skips quote/backslash escaping for
  `href` (the eval then interprets the raw text) and JS line terminators break the eval. None
  occurred in this script; `compare.ts` counts them instead of comparing them.
- The internal error code (`peekErrorCode`) is not observable live; it is covered by
  `LMSGetLastError` calls in the script and by the jjs golden.
- The initialize timeout path and page-side behavior (e.g. the End Test button's `finishTest()`,
  which writes a fixed NON-CONFORMANT verdict without checking anything).
