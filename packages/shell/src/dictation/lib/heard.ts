/** `listen.stop`'s reply, as dictation reads it (docs/voice.md). */

import { obj, str } from "@dashi/schema";

export const HeardText = obj({ text: str() }, { strict: false });
