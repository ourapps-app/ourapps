# Share-link store routing

`/l/<id>` and its public data response share one request-time store check. Direct navigation
uses a temporary redirect; browser navigation uses `storeRedirect`. Both retain the same link.
Previews and update responses do not redirect.

- The owner chooses `deliveryMode: "stores"` to end testing instructions on share pages. New apps default to `"testing"`; publication does not change this choice.
- Link activity, app identity, delivery mode and target selection are checked again after provider reads.
- Apple requires an existing published version and its matching identity/version in the visitor-country public lookup.
- Google requires an existing production `PUBLISHED` release with an active artifact and a matching public listing. This does not establish completion of a staged rollout.
- Explicit device-family declarations and minimum system support are required; Mac also requires architecture and system-version browser hints.
- Android requires `install.android.devices` (`phone` and/or `tablet`), `minOsVersion` and browser platform/system-version hints. Missing declarations keep the page.
- Testing mode, web, direct desktop and television declarations retain the page. Store mode suppresses testing offers, without changing enrolled testers or installed-app updates.
- Checks expire with the request and share a five-second timeout. Failure, uncertainty and incomplete provider pages retain the install page.
- Routing opens the listing, not a particular build. Each store decides availability for the person's account, country and device, including rollout eligibility. Opening a listing does not guarantee installation.
- Provider calls read existing records and public listings; no Google edits or publishing operations run. Public visits do not rewrite stored credentials.

Provider references:

- [Apple public lookup](https://developer.apple.com/library/archive/documentation/AudioVideo/Conceptual/iTuneSearchAPI/LookupExamples.html)
- [Google release summaries](https://developers.google.com/android-publisher/api-ref/rest/v3/applications.tracks.releases)
- [Google edit isolation](https://developers.google.com/android-publisher/edits)
- [Browser identification reduction](https://www.chromium.org/updates/ua-reduction/)

Copyright Level N Ltd 2026.
