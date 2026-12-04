# GroupNote SEO experiments

## Class thank-you card for a teacher

**Experiment date** 4 December 2026 (Australia/Sydney).

**Hypothesis** A dedicated page for parents and class coordinators will earn non-branded impressions and clicks for teacher thank-you cards from a class. Practical instructions and examples in the same page will help visitors go from planning to creating a card.

### Precedents

- Thankbox pairs a dedicated teacher landing page with examples, card previews and an immediate creation action. [Teacher thank-you cards](https://www.thankbox.com/cards/thank-you/teacher)
- Its end-of-term guide addresses the job of coordinating families and gives people ideas for what to write. GroupNote puts the guide and creator entry point on one page. [End-of-term group card guide](https://www.thankbox.com/blog/why-group-cards-are-end-of-school-term-essential)
- GroupGreeting publishes message-writing guides aimed at specific recipients and occasions. [GroupGreeting blog](https://www.groupgreeting.com/blog/)

These public pages show editorial and product patterns. They provide no verified evidence about rankings, traffic, conversion rates or the performance of those patterns. The GroupNote examples, copy and artwork are its own.

### Baseline and release

The supplied Search Console baseline for 16 November–3 December 2026 is 76 impressions and 5 clicks with five principal pages indexed. The existing `/thank-you-card` had 16 impressions, average position 38.5 and zero clicks. The most recent data is provisional. GA4 is unconnected in OpenSEO, and the 13 November site audit covers the previous `workers.dev` hostname.

| URL | Change |
| --- | --- |
| `/teacher-thank-you-card` | Server-rendered landing page with class coordination instructions, example messages, two existing designs and the Thank you creator preset |
| `/` and `/thank-you-card` | One contextual link to the experiment on each page |
| `/sitemap.xml` | One additional canonical URL |

**Experiment commit** `878b1818cfee0556ed1b346a0d783dd2d26754a0` on GitHub `main`.

**Release status** Live from 5 December 2026 (Australia/Sydney). Cloudflare deployed Worker version `e388e5e6-78f7-4f95-9c8d-ee34b8ce8b14` from `6104a063560bf65b3abcc9f27ebc111397ee22b0`, which includes the experiment commit and a documentation-only follow-up. All 91 automated tests passed. Local Chrome verified the initial content at 320, 390 and 1365 px and the Thank you creation and guest-signing flow with school-email attribution.

Read-only production checks verified all eight public marketing routes. The teacher URL returned HTTP 200 with indexable initial HTML, one main heading, distinct metadata, its own canonical URL and the current offer. Both contextual links, the eight-URL sitemap, robots.txt, the legacy-host redirect, API health and noindex on private and query URLs passed.

Search Console’s saved inspection on launch day reported “URL is unknown to Google”. The public sitemap contains the new URL. A one-time indexing request in URL Inspection is optional. [Google’s recrawl guidance](https://developers.google.com/search/docs/crawling-indexing/ask-google-to-recrawl)

### Readout

At each checkpoint, inspect the clean teacher URL in Search Console and record its saved indexing status and Google-selected canonical. In Performance, filter to that exact page, exclude queries containing GroupNote and common brand spelling variants, and record available non-branded impressions and clicks. Compare with `/thank-you-card` over the same dates. Low-volume queries can be omitted from query reports, and recent data can be provisional. End-of-term seasonality and the holiday break limit comparisons.

Use `npm run stats` for existing aggregate attributed card creations. A tagged `?src=school_email` link measures that outreach source when it is used. Count it separately only if that label was reserved for the experiment during the measurement window. The existing counters cannot isolate organic card creations from this URL or join Search Console clicks to creations. Record those page-specific creations as unavailable.

| Checkpoint | Date (Sydney) | Review |
| --- | --- | --- |
| 7 days | 12 December 2026 | Record discovery and indexing status, initial non-branded impressions and clicks, and available attributed creations. |
| 14 days | 19 December 2026 | Repeat the metrics. Look at reported queries to see whether they match the class-organiser audience. |
| 30 days | 4 January 2027 | Compare the four weeks of metrics with the general thank-you page and decide whether further work is warranted. |
