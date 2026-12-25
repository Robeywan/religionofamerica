# religionofamerica
Religion of America explores religious history in the American colonies and United States through a yearly index, interactive state maps, and historical sources.

## Yearly Index

The site build generates the Yearly Index, the [year directory](https://americanreligioushistory.com/year/), a page for each year, and a permanent page for each milestone. The HTML and XML sitemap are generated from the public records in `assets/events.json`. That file also supplies the structured data for the interactive index.

GitHub Pages serves the primary domain. The Cloudflare Worker in `scripts/legacy-domain-redirect.mjs` forwards requests from ReligionOfAmerica.org and its www address to the corresponding primary URL. Its service worker endpoint lets existing app installations pick up the move.

Run `node scripts/assign-milestone-ids.mjs` after adding new milestones. Keep each published `id` when editing a title, year, description, or citation. The ID is used in the milestone's permanent `/milestone/<id>/` URL.

Run `npm test` with Node.js 24 to build and verify the site. The generated site is in `dist/`. GitHub Pages publishes that directory after the build and checks pass.

## Research sources and state data

The build publishes the About page, the Source Index, state and regional data tables, year-by-year coverage, and records for every indexed source. Use `/source/dataset/<id>/` for published data, `/source/catalog/<id>/` for an inventory record, `/source/poll/<id>/` for a study or poll, and `/source/citation/<milestone-id>/` for a milestone citation. Dataset pages include a CSV of their public figures. The page supplies the original citation for CSV rows with an empty `original_source` field.

Keep published record IDs when correcting source information. Pooled studies keep one poll URL across their indexed years. Each data table retains the original periods, geography, reported values, and qualifiers. The interactive map and filters use the same records and enhance the generated HTML.

The build compacts repeated field names and text in the interactive map’s split JSON files. Call `decodeSnapshotPart` from `research-index.js` to read the original objects from a downloaded file, an older offline copy, or an uncompressed part. In `snapshot-tables-v2`, a JSON array starts with a tag. Zero introduces a list, a positive number gives the one-based column list in `schema`, and a negative number looks up the corresponding one-based entry in `tokens`. All other values are literal. The release tests compare the decoded output of every part against the source. For direct use in a spreadsheet, the dataset pages also offer the original figures as CSV.

For the 1850–1913 index, a publication year dates the cited edition. A sermon, convention, or earlier event described in that edition may have a different date. Historical building names follow the cited inventory, which can use a later congregation’s name. A construction year does not establish when a congregation formed.
