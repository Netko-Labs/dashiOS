/** `listen.stop`'s reply, as dictation reads it (docs/voice.md). */

import { obj, str } from "@dashios/schema";

export const HeardText = obj({ text: str() }, { strict: false });
