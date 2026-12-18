# Religion of America development instructions

## Accessibility, machine readability, and automated navigation

Apply these standards throughout the website in all current and future development unless the project owner explicitly instructs otherwise. Preserve the site's visual design, historical accuracy, security protections, and functionality.

1. Use **semantic HTML and logical headings**. Use native elements for landmarks, links, buttons, lists, and tables. Give each page a descriptive main heading and order subheadings by their place in the content.

2. Give **all public educational content permanent URLs** reachable through standard HTML links with descriptive text. Keep existing public URLs working when content moves, using redirects or compatibility links where appropriate.

3. Make **essential information readable without JavaScript or user interaction**. Include the core text, citations, and navigation links in the initial HTML. Use scripts to enhance content that visitors and automated readers can already access.

4. Add **accurate Schema.org JSON-LD** where appropriate. Select types and properties supported by the visible content. Use stable identifiers for entities and keep the structured data synchronized with the published facts, dates, and sources.

5. **Generate XML sitemaps and comprehensive navigable content indexes automatically** from the public content inventory. Refresh them when content is added, moved, or retired. Include canonical public pages and provide ordinary HTML paths to browse years, eras, records, sources, and related entities.

6. Give **interactive maps, charts, and timelines equivalent text, accessible tables, and structured public data**. Provide clear labels, table headers, units, and source notes. Publish the equivalent information in HTML on the same page or a clearly linked page and provide the underlying public data in a documented format such as JSON or CSV.

7. Make **relationships among people, places, organizations, events, and sources** discoverable through meaningful links and stable identifiers. Describe and cite the evidence for relationships and represent them consistently in the HTML and structured data.

8. Make **navigation usable by AI browser agents and keyboard users**. Use standard links and controls with clear accessible names, roles, and states. Provide a logical focus order, visible focus, and keyboard access for navigation, search, filters, and dialogs.

9. Make **every historical record independently findable, understandable, verifiable, and citable**. Give each record a stable identifier and a direct URL or a stable anchor in public HTML. Include a descriptive title, date or period, enough context to understand the record, and a traceable source with a specific locator when available. State uncertainty where the evidence warrants it.

10. Include **automated accessibility and machine-readability tests** in development. Add or update tests when changing content, navigation, data, or publishing. Cover accessible names, heading structure, keyboard navigation, essential HTML with JavaScript disabled, direct links, sitemap coverage, JSON-LD accuracy, and record citation fields. Run the applicable checks before publishing.

## Public information and privacy

Keep private information, restricted research, and sensitive geographical data out of public pages, URLs, structured data, search indexes, sitemaps, exports, offline caches, and public build or repository artifacts. Review public outputs for direct and indirect disclosure. Use approved geographic generalization or omit sensitive details where needed.


<!-- wcag22-aa:start -->
## Mandatory website standard — WCAG 2.2 Level AA

Apply [W3C WCAG 2.2](https://www.w3.org/TR/WCAG22/) to every existing and future website. Meet every applicable Level A and AA success criterion across full pages, all responsive variations, and complete user journeys. This covers every task affecting new or existing pages, articles, features, data and database views, content imports, templates, components, styles, assets, publications, fixes, redesigns and expansions. Preserve historical accuracy, provenance, privacy, security, functionality, branding and visual identity. Resolve barriers at their source, including shared templates and generators. Never invent descriptions or facts.

- Use semantic HTML, page language, descriptive titles, meaningful headings, landmarks, links, table headers, labels and instructions. Verify screen-reader names, roles, states, errors and status announcements. Support accessible authentication and error recovery.
- Ensure keyboard-only operation, skip navigation, logical focus order, visible and unobscured focus, no traps, predictable menus and dialogs, and focus restoration. Support mobile and tablet use, both orientations, sufficiently sized or spaced targets and alternatives to dragging and complex gestures.
- Test text and non-text contrast, color-independent meaning, readability, text spacing, 200% text resizing and reflow at 320 CSS pixels. Respect zoom, forced colors and motion preferences. Make timed and moving content controllable.
- Give images accurate contextual alternatives and mark decoration appropriately. Provide equivalent accessible documents, captions, transcripts and audio description as applicable. Make interactive maps, charts, historical timelines, search, filtering, forms and controls independently usable by keyboard and assistive technology. Provide equivalent text, lists or tables with the same approved information and actions.
- For each website task, maintain and run automated accessibility tests against the final rendered output before completion and publication. Cover new content, shared layouts, changed paths and interactive states at desktop and narrow widths. Integrate checks into builds and release workflows. Fail on violations and test errors. Fix regressions, regenerate affected output and retest. Never silently skip or weaken checks.
- Perform appropriate human checks including keyboard, screen readers, touch, zoom, focus order, alternative accuracy and full workflows. Record scope, tools, results, unresolved issues and human checks still needed. Keep unverified work explicitly incomplete. Never claim conformance on automated results alone.

For each new or newly encountered website and shared website starter, preserve existing instructions, add this section to its AGENTS.md and any effective override, and install or adapt the accessibility checks before delivery. Reuse the shared WCAG-2.2-AA starter under Codex Projects/Tools when available. Keep tests, internal records and private data outside public assets.
<!-- wcag22-aa:end -->

## Repository accessibility checks

Run "node .wcag/release.cjs" from the project root before release. Use .wcag/REVIEW.md for dependency setup and the human review record. Update .wcag/config.json with each changed route and interactive state. A direct hosting upload can bypass local checks. Always test the actual candidate and block release on failure.
