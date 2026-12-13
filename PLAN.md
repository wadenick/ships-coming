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

## Next — ship photographs and fallback art

Look up each new vessel once by verified IMO and reuse the result on repeat
visits. Search current and former names. Within each source prefer the current
name, and caption historical photos “Photographed as …” with the date when known.

Use the first available option in this order, advancing on load failure:

1. Search [Wikimedia Commons](https://commons.wikimedia.org/wiki/Commons:Reusing_content_outside_Wikimedia).
   Verify the hull and the individual file's reuse terms before committing a
   web-sized copy and its credit record together. Include the photo in the Pages
   build. Record changes and honour any share-alike conditions. Skip uncertain files.
2. Use a provider-approved remote embed when both the photographer's rights
   and hosting terms allow public display. Store only metadata for this tier
   and load the image when the card opens. Keep credentials out of the browser.
3. Original pixel art labelled as an illustration of the vessel type.

Keep a visible photographer credit, source link and applicable licence link
beside each photo. Reset the image and credit when switching vessels.
Treat uncertain identities as missing matches. Keep the schedule and details
usable if a provider is unavailable.

A first pass over 11 scheduled ships found two credible Commons matches.
Grand Princess has a [credited CC BY-SA photo](https://commons.wikimedia.org/wiki/File:Grand_Princess_%28ship%2C_1998%29_IMO_9104005%2C_in_Split%2C_2011-10-13.jpg)
and Golden Sue appears under its former name [Q Sue](https://commons.wikimedia.org/?curid=53989241) (IMO 9678472).
The Pacific Opal tanker is a false match for the scheduled bulk carrier.

- Index by IMO and record aliases, local path or embed URL, source page, photographer,
  licence, photo date and any required attribution or modification notes.
- Check for photographer-approved embeds and
  [Open Vessel Photos](https://openvesselphotos.org/docs) when MMSI is known.
  Trial [MarineTraffic](https://servicedocs.marinetraffic.com/tag/Vessel-Information/)
  only after checking public display and embedding rights, pricing and coverage.

## Future — local AIS reception and AIS-catcher

[Issue #1](https://github.com/wadenick/ships-coming/issues/1)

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

The “Add your photo” tooltip is a preview only. It collects no files or personal data.
Show it only when there is no unique, verified photo match. A failed image
download does not mean a verified photo is missing.

1. Let visitors take a photo or choose one they took of the ship passing Newcastle Harbour.
   Preview the image and confirm the vessel, date and photographer credit. Suggest
   the ship name and verified IMO when available. Avoid publishing precise camera
   coordinates by default.
2. Start with a guided handoff to the [Commons Upload Wizard](https://commons.wikimedia.org/wiki/Special:UploadWizard).
   Explain public reuse, confirm authorship and help the photographer choose a
   Commons-compatible free licence. Leave sign-in, licence selection and final
   publication with the photographer on Commons.
3. Let visitors submit the resulting Commons file link for review. Verify the
   vessel, source, rights and attribution before adding it to the existing photo
   library. Keep the current image or illustration during review and on cancellation.

## Future — recent photos for renamed ships

[Issue #3](https://github.com/wadenick/ships-coming/issues/3)

Once visitor uploads are available, offer “Add a recent photo” when the only
verified photo shows the vessel under a former name, such as Golden Sue
photographed as Q Sue. Confirm the same hull by IMO and ignore differences
in capitalisation or spacing. Keep the historical photo and its credit visible
during review. Once a current-name photo is approved, prefer it and hide the
prompt. Keep the historical record and attribution in the library.
