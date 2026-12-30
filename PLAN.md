# Ship’s Coming

## Published — Newcastle Harbour schedule

The site uses the Port Authority of NSW schedule for arrivals and departures.
The pixel map shows the harbour entrance. Scheduled movement times and observed
vessel positions are separate data sources.

## Hosted refresh fallback

GitHub Actions targets minutes 12, 27, 42 and 57 each hour. The separate
pages-watchdog Cloudflare Worker checks the published movements.json every
five minutes. After a three-minute grace period it checks for pending or
successful runs and can dispatch harbour.yml on main through a GitHub App.

Each missed slot gets at most one recovery attempt. Two attempts against
an unchanged snapshot trigger an hour of backoff. A delayed native run can
still follow a dispatch. Pages deployments are serialised. The site flags
data aged 30 minutes or more. The Worker logs stale data and fetch errors.
External alert delivery requires a configured webhook.

Keep photo review separate. If an upstream fetch fails, preserve the last
successful deployment. To pause recovery, set this project to observe in
the watchdog configuration and deploy it. Each project has independent state.

## Next — dynamic Commons photos by IMO

Use Wikimedia Commons as the live photo source. Do not create a growing local
photo database or copy Commons images into the Pages build. Keep the vessel-type
illustration as the fallback.

1. Obtain a seven-digit IMO from the schedule, the reviewed identity registry,
   or the same unambiguous nearby AIS match shown on the details card. The IMO
   does not need a separate registry approval to be used for photo lookup. Do
   not search Commons by vessel name alone.
2. When the details card opens, query the Commons MediaWiki Action API for files
   in `Category:IMO_<IMO>` and search file namespace for the exact IMO. Require
   explicit identity evidence before accepting a search hit: either the marker
   `IMO <seven-digit number>` in the file title or description, or membership
   in the exact Commons IMO category. Do not accept a bare occurrence of the
   digits elsewhere in file metadata. If no usable IMO is available, keep the
   illustration and explain that Commons could not be checked. Use anonymous
   CORS (`origin=*`),
   `generator=categorymembers` and `generator=search`, and `imageinfo` for
   thumbnail URLs and machine-readable file metadata. Follow continuation for
   both queries, deduplicate by Commons file title, and cache the in-flight
   lookup and result in memory by IMO. See
   the
   [category members API](https://www.mediawiki.org/wiki/API:Categorymembers),
   [image info API](https://www.mediawiki.org/wiki/Prop%3Dimageinfo), and
   [Commons machine-readable data](https://commons.wikimedia.org/wiki/Commons:Machine-readable_data).
3. Show the returned photos as a small, keyboard-accessible gallery with a count
   and previous/next controls. Load Commons thumbnails when the card opens and
   link each image to its Commons file page. Prefer the current vessel name in
   gallery descriptions, while retaining the photographed-as name and date when
   known.
4. For each photo, show the author or credit, a link to its Commons file page,
   and its license name and license link. Use the API's `Artist`, `Credit`,
   `LicenseShortName`, `LicenseUrl`, date, and thumbnail fields where present.
   Treat API metadata as untrusted text and render it safely. If a credit or
   license field is absent, keep the Commons file-page link visible so visitors
   can inspect the source metadata there.
5. Show **Add your photo** only after a successful Commons lookup finds no
   eligible photos for the vessel IMO. If Commons is unavailable or a thumbnail
   fails, keep the illustration and offer retry without claiming that no photos
   exist. Label gallery photos as matched by IMO.
6. Check that the current Grand Princess and Golden Sue images are returned by
   their IMO categories. Keep any that are not yet discoverable as a temporary
   fallback, then remove the local JPEGs and photo-index records once Commons
   lookup covers them. The long-term display path must not depend on that index.

Acceptance checks include Darya Ma (IMO 9591674) and Scrub Island (IMO 9748083),
both of which have multiple relevant Commons images across category and search
results, including a schedule without an IMO but with an unambiguous AIS IMO
match. Also check Grand Princess, Golden Sue, a vessel with no usable IMO, a
vessel with no Commons photos, a Commons API failure, a broken thumbnail, and
switching quickly between vessel cards. Verify that the gallery does not keep
showing the previous vessel and that every displayed image retains its own
credit and license.
Commons says media files have individual licenses and recommends linking to the
Commons file page or license deed when reusing them.
[Commons reuse guidance](https://commons.wikimedia.org/wiki/Commons:Reuse)

Darya Ma and Scrub Island are regression examples for the general condition
“a usable IMO identifies multiple relevant photos.” An AIS-sourced IMO counts
when the details card's own identity matcher resolves one. The implementation
must use generic IMO-based lookup and contain no vessel-name or IMO special
cases.

## AIS trial — Open Waters first, Raspberry Pi later

[Issue #1](https://github.com/wadenick/ships-coming/issues/1)

### Phase 1 — Open Waters maps and last scheduled ship movement

For private testing run `python3 prototype/preview.py` and open http://127.0.0.1:8799/.
Restart after editing. The loopback server stages a temporary copy of the app.
GitHub Pages excludes the preview server. The browser reads the published schedule
and requests an anonymous [Open Waters snapshot](https://openwaters.io/api/ais/)
once per minute while visible. No raw AIS files or tokens are stored.

- On all maps, plot reports within 50 nautical miles (92.6 km) of Nobbys. Use a unique reviewed
  name/type record to obtain the IMO when the schedule omits it. Do not fall
  back from a conflicting IMO. Public maps require a matching IMO from the
  schedule or vessels/identities.json. Each schedule refresh embeds reviewed
  IMO numbers and lists unresolved name/type pairs in identity-review.json
  and the workflow summary. Review that queue against ship registers and add
  the IMO, scheduled name, type and source to the identity registry. Only the local
  trial allows provisional name and class matches.
  AIS matching also accepts a final Roman numeral written as an Arabic numeral,
  such as III and 3. Keep the original schedule name for display and reject
  conflicting IMOs or unresolved matches across multiple vessels.
  Public maps display credited AISHub, AISstream and volunteer reports directly from
  Open Waters. Suppress ambiguous matches.
- Each authorised deployment carries one previous scheduled call from the
  published snapshot for up to 24 hours. The initial record came from
  [the 15:45 deployment](https://github.com/wadenick/ships-coming/actions/runs/49068170908).
  The collapsed panel shows a planned time, never a confirmed passage.
- Show speed over ground in knots, true heading, source and observation time.
  Use a point for missing heading. Mark reports stale at five minutes and
  clear them at 60 minutes. The schedule works independently of AIS.
- The pixel map uses water polygons in local metres east and south of
  Nobbys (-32.918641, 151.797238). The water layer in `water.json`
  comes from [OpenFreeMap](https://openfreemap.org/) zooms 12 (harbour) and 9 (offshore), build
  20261122_124456_pt, [OpenMapTiles](https://openmaptiles.org/) and
  [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)
  under ODbL. This is an approximate viewing aid.

### Phase 2 — monitor coverage and reassess before expanding sources

Compare scheduled movements and fresh matches for several days, especially
at the breakwalls. Measure report age, missing headings, source mix and gaps.
Repeat after the [announced AISstream shutdown](https://openwaters.io/ais/faq/)
on 31 December 2026 UTC. Review [source-specific permissions](https://openwaters.io/ais/faq/license/)
and attribution before public display. Exclude uncleared feeds, avoid relaying
raw positions and require verified IMO or MMSI for published markers.

### Phase 3 — optional local AIS reception and AIS-catcher

Defer hardware purchases, station setup and community sharing until this phase
is approved. The goal is to show observed positions and true headings for
ships approaching or leaving Newcastle Harbour.

1. Trial a receive-only VHF AIS antenna, USB SDR and Raspberry Pi running
   [AIS-catcher](https://docs.aiscatcher.org/). Keep the receiver location
   and credentials private.
2. Record 48–72 hours of reception. Compare scheduled movements with received
   reports, map gaps near the entrance and out to 5 km offshore, and measure
   report age and true-heading availability. Decide on permanent mounting
   after testing.
3. Evaluate contributing to the [AIS-catcher community](https://www.aiscatcher.org/community-api)
   for additional coverage. Check current eligibility, attribution, sharing
   terms and rate limits before activating the feed.
4. Match reports by verified IMO or MMSI. Publish only the required fields
   through a cached service with server-side credentials. Keep the existing
   schedule available when the receiver is offline.
5. Show position, time last received, speed and valid true heading on both
   maps. Use a plain point for missing heading, including AIS value 511.
   Flag stale reports and handle ships outside the map bounds. Never infer
   a ship’s location or heading from the schedule.

## Future — visitor photos on Wikimedia Commons

[Issue #2](https://github.com/wadenick/ships-coming/issues/2)

The “Add your photo” flow is offered after a successful Commons search by an
available IMO returns no eligible photos. An API or image-loading failure does
not mean a photo is missing.

1. Let visitors take a photo or choose one they took of the ship passing Newcastle Harbour.
   Preview the image and confirm the vessel, date and photographer credit. Suggest
   the ship name and verified IMO when available. Avoid publishing precise camera
   coordinates by default.
2. Start with a guided handoff to the [Commons Upload Wizard](https://commons.wikimedia.org/wiki/Special:UploadWizard).
   Explain public reuse, confirm authorship and help the photographer choose a
   Commons-compatible free licence. Leave sign-in, licence selection and final
   publication with the photographer on Commons.
3. Let visitors submit the resulting Commons file link for review. Verify the
   vessel, source, rights and attribution. Once the image is in the vessel's IMO
   category, it should appear through the live Commons lookup without adding a
   local photo record. Keep the illustration available during review and on
   cancellation.

## Future — recent photos for renamed ships

[Issue #3](https://github.com/wadenick/ships-coming/issues/3)

Once visitor uploads are available, offer “Add a recent photo” when Commons
results only show the vessel under a former name, such as Golden Sue
photographed as Q Sue. Confirm the same hull by IMO and ignore differences in
capitalisation or spacing. Keep historical photos and their credits in the
gallery. New photos appear through the Commons lookup after they are added to
the IMO category.

## Photo upload design — prefilled vessel description

Extend the visitor-photo flow in issue #2. From an eligible ship card, **Add your photo** opens a draft for the selected vessel. Show the proposed description alongside editable fields, followed by **Continue to Wikimedia Commons**. Keep the draft tied to that card while AIS and the schedule refresh.

Use the following English description format:

`<name> (ship, <build year>) IMO <number>, in <location>, <photo year>`

| Field | Prefill and editing behaviour |
|---|---|
| Name | Start with the scheduled vessel name, preserving spelling and case. Let the photographer correct the name shown at the time of the photograph. |
| IMO | Use the verified schedule or registry IMO. If only a uniquely matched AIS report supplies an IMO, show it as a suggestion for confirmation. Omit the IMO clause for a missing or conflicting identifier. |
| Build year | Add an optional build year and source to the reviewed vessel record keyed by IMO. The app’s AIS reports do not supply this field. Omit the whole parenthesis when unknown. |
| Location | Suggest “Newcastle Harbour” for a harbour sighting and ask where the vessel was photographed. Keep this editable for offshore and historical photos. A vessel’s latest fix can be hours or days removed from the photograph. |
| Photo year | Use the photographer-confirmed capture date or year. If a photo is previewed locally, suggest its camera capture date when available. An older photo keeps its original year. |

Generate the description from confirmed values, joining only populated clauses. For example, a photo of Sarah taken in Newcastle Harbour in 2026 with no reviewed build year reads `Sarah IMO 9841172, in Newcastle Harbour, 2026`. Allow free-text edits before handoff.

Build a Commons Upload Wizard URL using `URLSearchParams` with the edited text in both `caption` and `description`, both in English, and `categories=IMO <number>` when an IMO is present. Show a short suggested file title based on the ship name with a copy action. UploadWizard does not document a URL parameter for pre-filling the uploaded file's title, so the photographer pastes the suggestion after selecting the original file on Commons. The photographer confirms authorship and licence, then publishes. A local file preview cannot transfer the file through this link. Use the existing Commons file-link review flow after publication. [Commons field-prefilling documentation](https://commons.wikimedia.org/wiki/Commons:Upload_Wizard/Fields_prefilling)

The local prototype now includes the editable draft and
Commons handoff. It prefills the scheduled name, a uniquely verified IMO when
available, a confirmed AIS IMO as a marked suggestion, the default harbour
location and current year. Build year remains blank until a reviewed record has
one. No photo file is uploaded by the app.

Before release, open the wizard with a complete draft, a ship missing both IMO and build year, and a historical photo. Verify that apostrophes, ampersands and accented names survive the handoff, that switching cards starts the correct vessel’s draft, and that the wizard receives the photographer’s final edits.
