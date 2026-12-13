# Share-link store routing

`/l/<id>` and its public data response share one request-time store check. Direct navigation
uses a temporary redirect; browser navigation uses `storeRedirect`. Both retain the same link.
Previews and update responses do not redirect.

- Link activity, app identity, target selection and competing local work are checked again after provider reads.
- Apple requires the manifest version in the published state and in the visitor-country public lookup.
- Explicit device-family declarations and minimum system support are required; Mac also requires architecture and system-version browser hints.
- Same-version testing declarations can accompany the published build. Other versions, web, direct desktop and television declarations retain the page.
- Checks expire with the request and share a five-second timeout. Failure, uncertainty and incomplete provider pages retain the install page.
- Google deliveries retain the page: the read-only published summary includes partial and halted rollouts, while creating an edit invalidates the same user's existing edit. A separate, non-interfering full-rollout verification source is required.

Provider references:

- [Apple public lookup](https://developer.apple.com/library/archive/documentation/AudioVideo/Conceptual/iTuneSearchAPI/LookupExamples.html)
- [Apple beta-group builds](https://developer.apple.com/documentation/appstoreconnectapi/get-v1-betagroups-_id_-builds)
- [Google release summaries](https://developers.google.com/android-publisher/api-ref/rest/v3/applications.tracks.releases)
- [Google edit isolation](https://developers.google.com/android-publisher/edits)
- [Browser identification reduction](https://www.chromium.org/updates/ua-reduction/)

Copyright Level N Ltd 2026.
