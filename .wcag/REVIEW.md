# Accessibility release review

Use the [W3C WCAG 2.2 Recommendation](https://www.w3.org/TR/WCAG22/) as the acceptance standard. Evaluate all applicable Level A and AA criteria across complete pages and processes. [W3C's testing guidance](https://www.w3.org/WAI/test-evaluate/) can help plan an evaluation.

## Run the checks on each change

1. From the project root, run `npm ci --prefix .wcag` and `node .wcag/node_modules/playwright/cli.js install chromium` with Node 22 or newer. On Windows the runner can also use installed Edge. An explicit WCAG_BROWSER path selects another compatible Chromium binary.
2. Generate the website using its normal build first. Run `node .wcag/check.cjs` against the configured output. To add routes, use `node .wcag/check.cjs path/to/output page.html folder/index.html`. Keep route names relative to the output. Add permanent coverage to `config.json`. Add keyboard probes for interactive states with file, selector, key or text, expected visible selector in expect, name and optional dismiss key. Include each new template and changed flow. Test private flows with authorized fixtures outside the published build.
3. Set WCAG_REPORT to a private file path outside the web root to retain details. Review every error, violation, warning and incomplete rule. Never publish logs or private fixtures. Fix at the source and rerun the full release checks. Stop on missing output, failures, test errors or unresolved barriers. Keep proof of review with release notes.

The check parses HTML files for language, title, image alternatives and zoom restrictions. It scans a sample of generated layouts and specified paths with Playwright and axe-core at 1366, 768 and 320 CSS pixels and tests initial keyboard focus and overflow. Network access is confined to the loopback server. A worker, signed-in state, external embed, live API, full offline cache, or closed dialog may behave differently. Test those separately in their real environments. File counts for documents and media do not establish accessibility. Review pages that share a layout for content-specific issues.

## Human checks before release

- **Keyboard and focus.** Use Tab, Shift+Tab, arrows, Space, Enter and Escape from the start. Follow skip links. Open, operate and close menus, dialogs, maps and date selectors. Check focus visibility against every background and sticky element, order, restoration and escape from all controls. Check optional shortcuts.
- **Screen readers.** Use NVDA with Firefox or Edge and VoiceOver with Safari or TalkBack with Chrome. Navigate landmarks, headings, links, lists, tables and forms. Check names match visible wording. Confirm expanded, selected and pressed states and that errors and updated results are announced once. Read page titles, language changes and citations.
- **Reading and display.** Try both device orientations, a real tablet and phone, 200% text, 400% browser zoom, 320 CSS pixels and WCAG text spacing. Ensure no lost content, clipped controls or page-wide horizontal scrolling. Review contrast on images, gradients, focus, hover and selected states. Verify 4.5 to 1 for normal text, 3 to 1 for large text and required non-text cues where applicable. Use forced colors and grayscale. Always pair color with a non-color cue.
- **Touch and motion.** Check targets at 24 by 24 CSS pixels or verify an applicable spacing or other exception. Provide equivalent single-pointer and keyboard actions for dragging, path gestures and pinching. Check cancellation, reduced motion, timeouts, animation pause and flashing content.
- **Maps, timelines and data.** Compare every filter, search, empty state, selection and detail panel with the equivalent list, table or text path. Test zoom, keyboard panning, sorting, pagination, direct links and saved views. Verify historical dates, uncertainty, citations, place names and approved geographic precision. Check that private records remain private.
- **Content and media.** Compare image alternatives and long descriptions against the source. Check decoration, transcripts, captions, audio description and playback controls. For documents verify tags, language, meaningful reading order, text alternatives, headings, table headers, keyboard links and an accessible equivalent when needed.
- **Complete processes.** Try each step of contact, search, sign-in, recovery, input, validation and submission with test data, including failures. Confirm predictable navigation, consistent help, correction, no unnecessary repeat entry and password manager or paste support. Check any existing no-script and offline reading paths. Never send real forms in tests.

## Review record

Record date, build or commit, reviewer, page and state, affected criteria, browser and assistive technology, device, steps, expected and actual behavior, evidence, disposition and retest. Mark each pass, fail, untested or not applicable with rationale. Record outstanding human work and any third-party limitations. A successful automated check is only partial evidence.

### 2026-12-20 UTC — A Changing Landscape expansion

- The release covered the year directory, 62 updated year pages, 133 new milestone and citation pairs, year-specific source lists, and the shared citation link and year navigation controls.
- The final build passed all 11 regression tests. The release check inspected 43,929 HTML files and scanned 57 rendered browser cases at 1366, 768 and 320 CSS pixels with axe 4.14.1 and Microsoft Edge 159.0.4402.55. It reported zero violations and zero test errors.
- The first scan found an undersized citation permalink at 320 CSS pixels. The shared control now measures at least 24 by 24 CSS pixels. Follow-up inspection also led to explicit link semantics for unavailable year and decade navigation. A browser check confirmed that the next-year control becomes an active native link again when returning from 2026 to 2025. [W3C target size guidance](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html)
- Edge checks at 1366 and 320 CSS pixels verified skip-link focus, keyboard order, emulated touch, and the year-to-milestone-to-citation path with JavaScript disabled. Standalone milestone cards reflowed at 200% text size with custom spacing. At 320 CSS pixels the search, empty result, and navigation checks also passed in forced colors. At 768 CSS pixels the service worker served the previously visited year, milestone, and citation pages with the browser offline.
- Visual review covered the narrow milestone cards and focus outline. The sampled white navigation text had at least 6.35 to 1 contrast over the tab gradient. Review of symbolic arrows and citation marks confirmed that their accessible names identify their actions. [W3C label in name guidance](https://www.w3.org/WAI/WCAG22/Understanding/label-in-name.html)
- Full screen-reader, physical touch, browser zoom and orientation checks remain open. Axe’s review items over layered backgrounds require broader visual assessment, and the browser scan covers representative routes from the generated inventory.

### 2026-12-20 UTC — Second source pass for A Changing Landscape

- This release adds 219 milestones across all 62 years from 1965 to 2026. The 213 citation links include page locators and point to 203 reachable HTTP resources. The build regenerates each year’s initial HTML, citation records, structured data and sitemap entries.
- All 11 regression tests passed. The release check inspected 44,367 HTML files and scanned 75 rendered cases at 1366, 768 and 320 CSS pixels with axe 4.14.1 and Microsoft Edge 159.0.4402.55. It reported zero violations and zero test errors.
- Edge checks at 1366 and 320 CSS pixels followed the Kay Spiritual Life Center and Eastern State records from the Yearly Index to their milestone and citation pages with scripting disabled. The review covered keyboard focus, emulated touch, citation target size, 200% text resizing and custom text spacing. Visual inspection at 320 CSS pixels confirmed that milestone text and citation controls reflowed.
- At 320 CSS pixels, keyboard navigation, search, and its empty-result state worked in forced colors. At 768 CSS pixels, the service worker served the previously opened year, milestone and citation pages with the browser offline.
- Full screen-reader, physical touch, browser zoom and orientation checks remain open. The rendered checks cover representative routes, and broader manual contrast review over layered backgrounds remains open.

### 2026-12-20 UTC — Third source pass for A Changing Landscape

- This release adds 280 milestones across all 62 years from 1965 to 2026. The build generates year pages, permanent milestone and citation pages, year-specific source lists, structured data and sitemap entries.
- Edge verified native year-to-milestone-to-citation navigation, accessible names and focus with JavaScript disabled at 1366, 768 and 320 CSS pixels. The narrow review covered forced colors, emulated touch, keyboard search and empty results. The 768-pixel review confirmed that the service worker serves the three previously visited page types offline.
- The 320-pixel review showed a long milestone heading extending beyond the card at 200% text size and custom text spacing. The shared card now lets long words wrap. A before-and-after browser check reproduced the overflow with the original stylesheet and confirmed that the updated stylesheet keeps the enlarged headings within the year, milestone and citation layouts. The release check now verifies those three rendered headings for overflow at its desktop, tablet and narrow widths. [W3C guidance on resizing text](https://www.w3.org/WAI/WCAG22/Understanding/resize-text.html)
- The pre-push check and the Pages build enforce the rendered release checks. The Pages build records the test results before deployment. A browser check supplemented direct HTTP requests for publisher pages that presented a challenge to automated requests.
- Full screen-reader, physical touch, browser zoom and orientation checks remain open. The rendered checks sample shared layouts, and layered backgrounds require broader manual contrast review.

### 2026-12-20 UTC — Fourth source pass for A Changing Landscape

- The release adds 304 milestones to all 62 years from 1965 to 2026. Build coverage includes initial HTML for the updated years, year citation lists, permanent milestone and citation pages, structured data and sitemap links.
- The rendered release configuration adds the 1981 year and source list and milestone and citation pages for the Malcolm X autobiography, Cannon Chapel and the Southern Baptist disability ministry resolution. It also adds the Rubin Museum result to the keyboard search checks and includes the Southern Baptist resolution title in text resizing checks. The browser cases run at 1366, 768 and 320 CSS pixels. Pre-push and GitHub Pages record the rendered and structural results before publication.
- Source links were checked with HTTP requests and an Edge browser for publishers that challenge automated clients. Four proposed National Register records were left out when their linked documents could not be opened from this environment. The released entries for 2016 include independently documented religious and museum milestones.
- Full screen-reader, physical touch, browser zoom, device orientation and broader manual contrast checks remain open. The automated release check samples rendered layouts, and the accessibility review includes separate navigation, text resizing and offline checks for the new records.

### 2026-12-20 UTC — Fifth source pass for A Changing Landscape

- The release adds 289 sourced milestones across all 62 years from 1965 through 2026. It adds four to seven records per year. The build regenerates initial year HTML, yearly citation lists, milestone and citation permalinks, structured data and the sitemap.
- The record review checks for overlap with existing entries, verifies listing dates against federal preservation records and uses public sources. Preservation entries identify places at city or township level. The review substitutes reachable sources where an archive or publisher address returns an access challenge.
- The rendered checks add the 1966 and 2015 year and source lists, plus four new milestone and citation pairs spanning the era. They exercise keyboard search for The Study Quran and enlarged text for the Great Lakes bishop election. The pre-push check and GitHub Pages workflow record automated results before publication.
- Separate Edge review covers native links and accessible names with JavaScript disabled, keyboard focus, forced colors, emulated touch in portrait and landscape, 200% text resizing with custom spacing, and offline access to previously visited year, milestone and citation pages.
- Full screen-reader, physical touch, browser zoom and broader manual contrast checks remain open. The rendered checks sample shared layouts and the visual review covers representative new records.

### 2026-12-20 UTC — Sixth source pass for A Changing Landscape

- This release adds 351 milestones to all 62 years from 1965 through 2026, with four to eleven additions per year. The build regenerates initial year HTML, yearly source lists, permanent milestone and citation pages, structured data and sitemap links.
- The content review compares titles, dates, locations and citations with the existing index. Federal records establish designation dates and official temple histories establish dedication dates. Preservation summaries use publicly documented locations at city or regional precision. The review replaces inaccessible source links with reachable institutional copies.
- Rendered checks add the 2006 and 2013 year and source lists, and four permanent milestone and citation pairs across the era. They exercise keyboard search for the Hindu Temple of Minnesota garden and 200% text resizing for the federal contractor religious-discrimination record. The pre-push and GitHub Pages release checks record the results before publication.
- Separate Edge review covers native year-to-milestone-to-citation navigation with JavaScript disabled, keyboard focus, forced colors, emulated portrait and landscape touch, text spacing, increased text size, and offline access to previously opened pages.
- Full screen-reader, physical touch, browser zoom, and broader manual contrast checks remain open. The rendered checks sample shared layouts and the visual review covers representative new records.
