/**
 * Dashi's voice on a TV, started after the home is up (main.tsx loads this file then, so the TV's start carries none of
 * it; docs/tv/design.md, "Voice"; decisions.md D1732): the remote's Siri is the shell's while it is held (`held-keys`,
 * KEY_VOICECOMMAND), dashi-voice hears the remote's microphone through the shell's own client, and what was heard is
 * done by rule (act.ts) or, in time, by an agent (`agent`, part 2).
 */

import { homedir } from "node:os";
import { maybe } from "@dashi/shape";
import type { Compositor } from "../../../compositor/index.ts";
import type { OpenOverlay } from "../../../overlay.tsx";
import type { Entry } from "../../../shared/app-entries/index.ts";
import { readFolder, systemMimeIndex, userDirs } from "../../../shared/files/index.ts";
import { findFilms } from "../../../shared/films/index.ts";
import { clockPrefs } from "../../../shared/time/index.ts";
import { run } from "../../../system/index.ts";
import { connectVoice, ModelsShape, VoiceService } from "../../../voice/index.ts";
import type { TvScreen } from "../covering.ts";
import type { MediaSource } from "../screen.tsx";
import { LIBRARY, tvActor } from "./act.ts";
import { readCalendars } from "./answers.ts";
import { VoiceBand } from "./band.tsx";
import { Duck } from "./duck.ts";
import { VoiceFlow } from "./flow.ts";
import type { Outcome } from "./types.ts";

/** Siri's key as dashi-remote presses it: KEY_VOICECOMMAND (crates/dashi-remote/src/buttons.rs). */
export const SIRI_CODE = 582;
const SIRI = "siri";

export interface TvVoiceNeeds {
  compositor: Pick<Compositor, "heldKeys" | "on">;
  television: {
    ask: OpenOverlay;
    listening: (up: boolean) => void;
    inFront: () => string | undefined;
    openWith: (entry: Entry, args?: readonly string[], fresh?: boolean) => void;
    show: () => void;
  };
  screen: () => TvScreen;
  apps: () => readonly Entry[];
  installed: (id: string) => Entry | undefined;
  /** The remote's own keys (system/keys.ts). */
  key: (name: string) => Promise<boolean>;
  media: Pick<MediaSource, "getSnapshot">;
  /** Whether the TV is locked: Siri does nothing then, so the lock keeps the calendar and the apps behind it. */
  locked: () => boolean;
  /** What an agent makes of a wish Dashi can't do by rule (part 2). */
  agent?: (text: string) => Promise<Outcome>;
}

/** Whether a film plays in front: no dim over it (D1732). */
const filmInFront = (needs: TvVoiceNeeds): boolean =>
  needs.television.inFront() === LIBRARY && (needs.media.getSnapshot()?.player.startsWith(`org.mpris.MediaPlayer2.${LIBRARY}`) ?? false);

function filmsReader(): () => ReturnType<typeof findFilms> {
  let mime: ReturnType<typeof systemMimeIndex> | null = null;
  return () => {
    const videos = userDirs().find((dir) => dir.name === "VIDEOS")?.path ?? `${process.env.HOME || homedir()}/Videos`;
    mime ??= systemMimeIndex();
    const index = mime;
    return findFilms(videos, async (folder) => (await readFolder(folder, index)).items);
  };
}

/** Whether Dashi's voice is here, and the bytes still to fetch for it. */
async function speech(service: VoiceService): Promise<{ here: boolean; bytes: number }> {
  const set = maybe(ModelsShape, await service.call("models"))?.sets.find((each) => each.id === "speak");
  return set ? { here: set.installed, bytes: Math.max(0, set.bytes - set.have) } : { here: false, bytes: 0 };
}

/** Returns the stop. */
export function startTvVoice(needs: TvVoiceNeeds): () => void {
  const service = new VoiceService(() => connectVoice());
  const duck = new Duck(run);
  const act = tvActor({
    apps: needs.apps,
    films: filmsReader(),
    installed: needs.installed,
    open: (entry, args) => needs.television.openWith(entry, args, entry.id === LIBRARY),
    home: () => needs.television.show(),
    key: needs.key,
    calendars: () => readCalendars(),
    now: () => new Date(),
    prefs: () => clockPrefs.getSnapshot(),
    ...(needs.agent ? { agent: needs.agent } : {}),
  });
  const flow = new VoiceFlow({
    voice: service,
    act,
    duck: { down: () => duck.lower(), up: () => duck.restore() },
    // A VM has no remote's microphone: its tests speak into the default one (docs/tv/design.md, "Voice").
    microphone: process.env.DASHI_TV_MICROPHONE === "default" ? "default" : "remote",
    speech: () => speech(service),
  });
  const band = new VoiceBand({
    flow,
    screen: needs.screen,
    installed: needs.installed,
    dim: () => !filmInFront(needs),
    shown: (up) => needs.television.listening(up),
    ask: needs.television.ask,
  });
  needs.compositor.heldKeys({ keys: [{ name: SIRI, code: SIRI_CODE }] }).catch((error) => console.error("dashi-shell: dashi-comp refused Siri's key:", error));
  const stopKeys = needs.compositor.on((event) => {
    if (event.event !== "held-key" || event.name !== SIRI) return;
    if (event.down) {
      if (!needs.locked()) flow.press();
    } else flow.release();
  });
  return () => {
    stopKeys();
    band.close();
    flow.close();
    service.close();
    void needs.compositor.heldKeys({ keys: [] }).catch(() => {});
  };
}
