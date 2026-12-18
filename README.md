# religionofamerica
Religion of America explores religious history in the American colonies and United States through a yearly index, interactive state maps, and historical sources.

## Yearly Index

The site build generates the Yearly Index, the [year directory](https://religionofamerica.org/year/), a page for each year, and a permanent page for each milestone. The HTML and XML sitemap are generated from the public records in `assets/events.json`. That file also supplies the structured data for the interactive index.

Run `node scripts/assign-milestone-ids.mjs` after adding new milestones. Keep each published `id` when editing a title, year, description, or citation. The ID is used in the milestone's permanent `/milestone/<id>/` URL.

Run `npm test` with Node.js 24 to build and verify the site. The generated site is in `dist/`. GitHub Pages publishes that directory after the build and checks pass.
