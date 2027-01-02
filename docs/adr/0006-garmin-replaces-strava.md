# Garmin replaces Strava as the only data source

Replaces [ADR 0001](0001-strava-as-only-data-source.md) and [ADR 0004](0004-strava-api-app-entered-on-settings.md).

Since 30 June 2026 Strava's API needs a paid subscription, also for an Athlete who reads only their own Activities. The Athlete's watch is a Garmin, and since October 2026 Garmin has a Personal API: an API key for one's own account, made on the Garmin Connect website without an application. ADR 0001 chose Strava because Garmin had no such access. So since 2 January 2027 the dashboard reads only from Garmin, and the Strava client, its OAuth login and its tables are gone. There is still one source; a second one next to Strava would have meant merging two records of every Run.

Garmin's API lists Activities with their totals, but has no Splits, no Best Efforts beyond six distances and no route. It does serve the watch's recording of each Activity as a FIT file. So the dashboard fetches each recording once, keeps it zipped in the database, and reckons the Splits, the Best Efforts (by elapsed time, as [ADR 0003](0003-race-result-from-best-effort.md) wants) and the route from it, with one rule for old and new Runs alike. Keeping the recordings means a rule can change later without asking Garmin again, and that the history survives if the Personal API goes.

What Garmin does not have, the dashboard owns or does without:

- **Shoes** are kept in the dashboard: added, renamed and retired there, with a current Shoe that every new Run gets.
- **The load** behind Fitness & Freshness is Garmin's Training Load, which exists since October 2025 and is on another scale than Strava's Relative Effort. The curves start there.
- **A Run's Moving Time** is the watch's timer time, which is what Strava showed for most Runs.
- **A past Run's name** stays the title it had on Strava; new Runs get Garmin's.

The API key is entered on the Settings page and stored in the database in plain text, as the Strava API app was: the app only listens on localhost, and a key to encrypt it with would have to be stored next to it. A key in the backend's configuration (user secrets) wins over it.

FIT files are read with Garmin's own SDK. Its licence does not allow passing the SDK on. The dashboard is used by its Athlete alone and is not handed to anyone, so that is accepted.

## Consequences

- The Personal API is new. Garmin publishes no limits, no price and no promise to keep it; it answers "too many requests" after about a hundred in two minutes, and the sync waits as Garmin says.
- Every backup holds the API key and all recordings, so it grows by about 50 MB and a backup folder synced to the cloud carries both.
- Giving the dashboard to someone else would need a FIT decoder of its own in place of Garmin's SDK.
- An Activity that never reached Garmin, like one recorded with Strava's app, stays as Strava left it and is not updated any more.
- Garmin-only figures (HRV, sleep, Body Battery), which ADR 0001 left out, are now within reach of the same key. None is used.
