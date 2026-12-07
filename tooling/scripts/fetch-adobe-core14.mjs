// Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
// Fetches the pinned Adobe Core 14 AFM files that the original PDF font generators read.
import { ADOBE_CORE14_CACHE, fetchAdobeCore14 } from './lib/adobe-core14.mjs';

await fetchAdobeCore14();
console.log(`Adobe Core 14 AFM files verified in ${ADOBE_CORE14_CACHE}`);
