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
