# Source selection for Planejamento

Research snapshot, 24 December 2026. The job is to find current Brazilian Portuguese references by theme or creator, understand the joke and identify posts performing unusually well for that creator. A list of video URLs alone cannot answer those questions.

## Findings

**Try Zeeschuimer first as the independent comparison.** Bellingcat describes its collection and export workflow. Sciences Po's médialab recommends it for observing platform content. It captures what a researcher actually sees in Firefox, so it can give us a comparison set even if a separate dashboard collector fails. Firefox and a person's browsing time are real costs. A closed Instagram hashtag issue is a reason to include hashtags in the trial. [Bellingcat review](https://bellingcat.gitbook.io/toolkit/more/all-tools/zeeschuimer) · [Sciences Po](https://medialab.sciencespo.fr/en/tools/zeeschuimer/) · [User report](https://github.com/digitalmethodsinitiative/zeeschuimer/issues/89)

**Try gallery-dl-rs for automatic collection.** Its maintainer reports a logged-out Instagram test on 23 October 2026. It claims both public profile listings and individual Reels, a closer fit for Bruno's button than collecting links by hand. With two stars and little independent corroboration, this is a candidate for reproduction. Verify that its metadata actually includes play counts, post dates and usable descriptions before choosing it. [Repository and limitations](https://github.com/aagedal/gallery-dl-rs)

A peer-reviewed audit compared TikTok's research API with the public website and found discrepancies in views, likes, shares and comments, plus visible videos missing from API results. A separate preprint compares user-visible feeds against Meta and TikTok research APIs. This supports checking the same public posts through two independent paths. TikTok requires research eligibility and approval, so access to its academic API cannot be assumed for a client agency. [Peer-reviewed audit](https://www.tandfonline.com/doi/full/10.1080/1369118X.2024.2420032) · [Cross-platform preprint](https://arxiv.org/abs/2601.12390) · [TikTok eligibility](https://developers.tiktok.com/products/research-api/)

## Ten GitHub projects considered

Stars are a dated adoption signal. The independent reviews, reported failures and fit for a particular input carry more weight. GitHub repository metadata checked 24 December 2026.

| Project | Stars | Evidence and fit for Planning |
|---|---:|---|
| [Zeeschuimer](https://github.com/digitalmethodsinitiative/zeeschuimer) | 447 | Best independent support. Browser-assisted capture of Instagram posts/Reels and TikTok. Test what a signed-out user can see and export. |
| [gallery-dl-rs](https://github.com/aagedal/gallery-dl-rs) | 2 | Most relevant anonymous-profile claim. Check metadata-only output and pagination on Windows. |
| [gallery-dl](https://github.com/mikf/gallery-dl) | 20,980 | Established alternative for profile and post metadata. Recent users report missing accounts and [Reel failures](https://github.com/mikf/gallery-dl/issues/9912). |
| [yt-dlp](https://github.com/yt-dlp/yt-dlp) | 217,866 | Existing baseline for known links and TikTok profiles. Prior project trials produced variable profile coverage. |
| [Tidal Tales](https://github.com/michaelachmann/tidal-tales-plugin) | 3 | Local Firefox capture of Instagram and TikTok with CSV export. Derived from Zeeschuimer, so agreement between these two is weak independent confirmation. |
| [Pyktok](https://github.com/dfreelon/pyktok) | 473 | TikTok metadata from known videos. Last repository push in October 2025; check the live schema before integration. |
| [TikTok-Api](https://github.com/davidteather/TikTok-Api) | 6,806 | Profile collection fits the brief, but an [open bug](https://github.com/davidteather/TikTok-Api/issues/1311) reports successful HTTP responses with empty data. Count these as failed reads. |
| [Douyin TikTok Download API](https://github.com/Evil0ctal/Douyin_TikTok_Download_API) | 22,127 | Self-hosted TikTok candidate. Measure deployment cost and whether keyword search works under the project's access rules. |
| [F2](https://github.com/Johnserf-Seed/f2) | 2,775 | Another TikTok/Douyin implementation to compare on the same profiles. Input support and fields need a signed-out Windows test. |
| [instagrapi](https://github.com/subzeroid/instagrapi) | 7,300 | Documents Instagram media and clip queries. Several methods rely on authenticated access. A poor first choice for the anonymous requirement. [Media documentation](https://github.com/subzeroid/instagrapi/blob/master/docs/usage-guide/media.md) |

## Recent videos screened

Window: 24 June through 24 December 2026. Publication metadata, descriptions and chapters were reviewed. These are demonstrations and vendor claims. None establishes that an unattended, free Instagram collector works today on this PC.

| Published | Video | How to use the evidence |
|---|---|---|
| 6 Aug | [Omkar — How to Scrape TikTok Videos With Python](https://www.youtube.com/watch?v=6WbEYr9y27o) | Shows the author's hosted API and the fields it claims to return. Useful field checklist. A lasting free allowance and independent replication were not established. |
| 17 Aug | [Mike Futia — How to Scrape Instagram & TikTok With Claude Code](https://www.youtube.com/watch?v=RlrgfqTD52Y) | Best workflow match. Compare discovery by niche, then inspect recent posts per creator. Uses Scrape Creators through MCP. The free skill does not establish the cost of repeated searches. |
| 6 Oct | [Apify — I Built an AI Teammate That Never Stops Watching Trends](https://www.youtube.com/watch?v=79Ldk59yQwM) | Useful distinction between TikTok saves and the Instagram signals available to the demo. Vendor-authored and dependent on hosted actors. Use the field definitions; benchmark cost separately. |
| 28 Nov | [Sanky — The Facebook & Instagram data API nobody told you about](https://www.youtube.com/watch?v=pqwmRA30p3w) | Description advertises 200 free calls per month. Count calls for discovery, pagination and individual post enrichment before treating that allowance as sufficient. Independent pricing verification is pending. |

## Reproducible comparison before integration

1. Use the same approved profiles and PT-BR themes for each collector. Record platform, locale, clock time, login state, collector version and input type. Keep real profile lists and raw exports private.
2. Keep two scorecards. For **discovery**, compare the first ten unique results for the same theme and mark relevance blind. For **known posts**, record a public comparison set of ten URLs per platform before testing. Include typical and weak posts so the creator's baseline is meaningful.
3. For every attempt record the post ID, permalink, date, creator, format, caption, available speech, views, likes, comments, shares and saves where visible. Record missing and rounded counts separately. Compare against the visible post in the same time window. A missing post, duplicate, login prompt, demo response or empty success is a distinct outcome.
4. Run the existing three rounds at different hours. Report good reads divided by all attempted reads, usable PT-BR references, elapsed time, quota consumed and cash cost per usable reference. Report link-based and profile-based success separately. A tool that reads ten pasted links has not proved it can find ten references.
5. Judge the idea before showing the collector or engagement numbers. Identify what is said, the setup, the turn and whether the brand could film an original adaptation. With at least eight comparable posts use the creator's median for that format and platform. Keep unknown speech and missing engagement fields explicit. Use Bruno's existing 8/10 source threshold and four usable ideas for the planning pilot.

## Direct evidence on this PC

Instaloader's anonymous Reel listing failed twice with HTTP 401; Bruno dropped it. OpenOutlier paired its real extension with its Windows bridge and collected 43 public YouTube Shorts from one channel. Locale prevented complete channel-grid metrics. Its signed-out Instagram trial returned zero ranked posts; its public TikTok trial did not return a successful collection within the trial. These results do not justify enabling its Instagram or TikTok buttons. No new collector from the ten-project comparison has passed the three-round benchmark.
