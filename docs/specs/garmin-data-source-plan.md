# Plan: Garmin as the data source

The plan for reading the Athlete's Activities from Garmin instead of Strava: what changes, what had to be decided first, and, since it was built on 2 January 2027, what was decided and what the switch found. The decision itself is [ADR 0006](../adr/0006-garmin-replaces-strava.md). Terms follow [CONTEXT.md](../../CONTEXT.md).

## Why

Since 30 June 2026 Strava's API needs a paid Strava subscription, also for an Athlete who reads only their own Activities. The watch is a Garmin, and since October 2026 Garmin has a Personal API: the Athlete gets an API key for their own account on the Garmin Connect website, without an application. [ADR 0001](../adr/0001-strava-as-only-data-source.md) chose Strava because Garmin had no such access; that reason is gone.

## What a trial on 2 January 2027 showed

One key and about ten requests: a token, the Activity list in pages of 99, one Activity and its file.

| The dashboard needs | Garmin's Personal API |
|---|---|
| Runs, Rides and Swims with distance, times, elevation, heart rate, cadence | `GET /activitylist-service/activities/search/activities`, paged, newest first; 230 fields per Activity |
| The whole history | Yes: back to the first Run, and the same number of Runs as the database has |
| Splits per kilometre and mile | Not in the API. The Activity's FIT file (`GET /download-service/files/activity/{id}`, a zip of about 75 KB) has one record per second with distance, heart rate, altitude and cadence, so they can be reckoned |
| Best Efforts | The list has the fastest 1 km, mile, 5 km, 10 km, half marathon and marathon of each Run. All other distances can be reckoned from the FIT file's records |
| The route for the Run's map and the Heatmap | Latitude and longitude in the FIT file's records |
| Relative Effort (the Fitness page) | Not Strava's figure. Garmin has its own `activityTrainingLoad` per Activity, on another scale |
| Shoes | Nothing: no field on an Activity and no endpoint |
| A Run's name | Garmin's ("<place> Laufen"), not the title given on Strava |
| A Run's Temperature | Unchanged: it already comes from Open-Meteo |

Signing in is one request: `POST /personalapitoken-service/personal-api/personal-api-key/token` with `Authorization: ApiKey <key>` answers an access token as plain text, which every other request sends as `Authorization: Bearer <token>`. There is no OAuth flow, no callback and no cookie.

## What step 0 found

The whole Activity list (450 Activities) and four more files, compared with the dashboard's database. About 25 requests in all; none refused.

- **The history is the same.** 414 Runs on both sides, each matched to the second by its start. Distance differs by 4 cm in the median and 3.8 m at most; elevation gain and average heart rate agree.
- **Moving Time is Strava's own figure.** Garmin's `movingDuration` is 4 s shorter in the median and up to 276 s off. Garmin's timer time (`duration`, what the watch shows) is within a second of Strava's Moving Time for 343 of the 414 Runs, and up to 209 s off for the rest. See decision 7.
- **Cadence** differs by more than one step per minute for 76 Runs. Garmin's is the watch's own figure.
- **Garmin's extras only exist for newer Runs:** Training Load since October 2025 (196 Runs), time in heart rate zones since December 2024 (326), grade-adjusted speed since March 2025 (307). None can serve the whole history, so the dashboard reckons them itself. See decision 4.
- **Garmin's fastest splits leave pauses out; Strava's Best Efforts count them.** Where a Run has no pause they agree (all 14 half marathons and the marathon within half a second); where it has one, Garmin's are faster by up to half an hour. Reckoned here from the records by elapsed time, as [ADR 0003](../adr/0003-race-result-from-best-effort.md) wants, they follow Strava's rule, and cover Strava's thirteen distances from 400 m to the marathon.
- **Names differ:** two Runs have the same name on both. 190 Runs have a title of their own on Strava.
- **Rides and Swims:** all 21 Rides match, three of them from Zwift. Of Garmin's 13 Swims only two start at the same second as one of Strava's. Two hikes are left out, as today.
- **FIT files are complete** for the oldest Run (2024), a treadmill Run (no positions, as expected), a Zwift Ride and the marathon (18,179 records, 0.7 MB zipped).
- **The token** is a JWT that lasts 24 hours. No response header names a rate limit.
- **Garmin's FIT SDK** is on NuGet (`Garmin.FIT.Sdk`, by Garmin). Its licence allows use in one's own software, but not passing the SDK on to third parties. See decision 6.

Still not known then: the rate limits (found during the switch, see below), what happens to an Activity edited or deleted on Garmin Connect, and what Garmin charges, if anything. When the key was made, Garmin showed no price, limits or terms.

## Decided

All on 2 January 2027, by the Athlete.

1. **Garmin replaces Strava.** Every Athlete who uses the dashboard has a Garmin watch, so there is one source, as ADR 0001 wanted, and the Strava code and its tests go.
2. **Shoes: the dashboard owns them.** Garmin does not send them. They are added, renamed and retired on the Shoes page; one of them is the current Shoe, which every newly imported Run gets, and a Run's page can change its Shoe. Past Runs keep the Shoe they had. A Shoe's distance is the sum of its Runs.
3. **Names: past Runs keep their Strava title.** New Runs get Garmin's name and are renamed on Garmin Connect. A past Run takes a new name only once it is renamed there.
4. **The Fitness page's load is Garmin's Training Load.** It exists since October 2025 only and is on another scale than Relative Effort, so Fitness & Freshness starts there; the dashboard reckons no load of its own. (The plan had recommended one fitted to Relative Effort.)
5. **The FIT files are kept zipped in the database**, in a table of their own (`ActivityRecordingFiles`), about 50 MB for today's history. The daily backup covers them, and grows by as much.
6. **FIT files are read with Garmin's SDK** (`Garmin.FIT.Sdk` from NuGet). Its licence does not allow passing the SDK on; the dashboard is used by its Athlete alone and is not handed to anyone, now or later, so the decoder of its own that the plan recommended is not needed.
7. **A Run's Moving Time is the watch's timer time** (Garmin's `duration`). 68 past Runs changed their Moving Time by more than a second, at most by 209 s. A Ride's and a Swim's Moving Time is Garmin's `movingDuration`, the nearest to what Strava showed for them.

## What changes

The pages, the Training Plan, the Goal Races, the Yearly Goal, the Breaks and the Settings do not depend on where an Activity comes from: they read the tables `Runs`, `Split`, `BestEffort`, `ListedActivities` and `Shoes`. So the change sits in the sync and in a few places that read Strava's JSON.

**Backend**

- `Garmin/`: a client for the three requests above, the API key (entered on Settings or set in the backend's configuration, see [ADR 0006](../adr/0006-garmin-replaces-strava.md)), and the connection's state. A rejected key is today's "Reconnect required".
- `Sync/`: the imports map Garmin's Activities onto the same tables. The polling with a recent window of [ADR 0002](../adr/0002-polling-sync-with-recent-window.md) stays: each sync reads the newest page of 99, which brings new Activities and catches edits and deletions. A Run's FIT file is fetched once, like its Strava detail today, one Run at a time and resumable.
- From a Run's FIT file, three things are reckoned with one rule each, for old and new Runs alike:
  - the Splits per kilometre and per mile, with Moving Time, heart rate and elevation difference;
  - the Best Efforts: the fastest stretch over each of the distances the Records page has;
  - the route, simplified to 5 m and stored in a column of its own instead of being read out of Strava's JSON.
- Grade-adjusted speed per Split, which the Fitness Runs need, is reckoned from the records' altitude and distance: Garmin has it only for Runs since March 2025.
- Sport types: Garmin's `typeKey` (`running`, `treadmill_running`, `lap_swimming`, …) is mapped to the dashboard's Runs, treadmill Runs, Rides, virtual Rides and Swims.
- `Run.RelativeEffort` becomes `Run.TrainingLoad`, Garmin's own (decision 4). A Ride's and a Swim's figures are read from Garmin's stored summary.
- [ADR 0003](../adr/0003-race-result-from-best-effort.md) stands: the Race Result is still the Best Effort on race day, now the dashboard's own.

**Frontend**

- Settings: the Garmin API key in place of "Connect Strava" and the Strava API app; the Strava usage panel goes.
- "View on Strava" on a Run, Ride and Swim becomes a link to Garmin Connect.
- A Run's "Relative Effort" becomes its "Training Load".
- Shoes: added, renamed and retired on the Shoes page, which also says which is the current Shoe; a Run's page has a Shoe to choose (decision 2).
- The texts that name Strava, English and German.

**Around the code**

- [ADR 0006](../adr/0006-garmin-replaces-strava.md), which replaces 0001 and 0004; CONTEXT.md (Activity, Best Effort, Relative Effort, Shoe); the four architecture diagrams; README and docs/details.md.
- The tests keep their seam: the HTTP API in a test host, with Garmin faked at the HTTP handler. The FIT fixture must be made up or stripped of positions: the repository is public, and a real file holds where the Athlete lives.
- The Portfolio's demo: its recorder strips Strava's fields and links, and its stand-in answers the connection; both follow.

## The switch

As built. The Activities are not imported into empty tables, as first planned, but adopted where they are:

1. The backup before migrations keeps the Strava database.
2. The migration `GarminDataSource` keeps every Run, Ride and Swim, moves Strava's routes into the new column, drops what only Strava needed (its connection, API app, detail JSON, the Shoes' own distance), makes the latest Run's Shoe the current Shoe and asks for a first import.
3. The first import lists the whole history. An Activity from Garmin that starts within a second of a stored one takes its place: it gets Garmin's id and figures and keeps its name, Shoe and Temperature.
4. Then each Activity's FIT file is fetched, one at a time and resumable, and its Splits, Best Efforts and route are reckoned anew.
5. An Activity Garmin never had stays as Strava left it. There is one: a Ride recorded with Strava's own app on 24 June 2025. Its "View on Garmin Connect" leads nowhere; imported into Garmin Connect, the next sync would adopt it.

What the Athlete entered (Goal Races with their Training Plans, Yearly Goals, Breaks, Settings) is untouched: none of it refers to a Run by id.

## What the switch found

Run twice on a copy of the database, against Garmin, before the real one.

- **Garmin limits requests.** After about a hundred in two minutes it answers 429 with a `Retry-After` of 1 to 13 seconds; once a 504. The client waits as long as Garmin says and tries again, so the first import of 449 Activities takes five to ten minutes. A recording that fails is fetched by the next sync.
- **All 414 Runs, 21 Rides and 13 Swims were adopted**, every name, Shoe and Temperature kept; the 22nd Ride is the one Garmin never had.
- **Distance per year** differs by less than 0.01 %.
- **Best Efforts:** all 2,561 of Strava's are there, within 2 s except one 5K (4 s). Every Personal Best is held by the same Run and is within a second.
- **Splits per km:** Moving Time within a second for 95 %, elevation within 0.2 m, grade-adjusted speed within 0.1 m/s.
- **Shoes:** the sum of a Shoe's Runs is within 0.1 km of the distance Strava counted.
- **Size:** 448 recordings are 48.5 MB; the database grew from 10 MB to 60 MB.

The Strava subscription ends only after the dashboard has run on Garmin alone for a few weeks.

## Risks

- **The Personal API is three months old.** Garmin publishes no limits, no price and no promise to keep it. If it goes or starts to cost, the FIT files are still on the watch and in Garmin Connect's export, and the dashboard would by then read FIT files; keeping them (decision 5) keeps that way open.
- **Figures moved.** Best Efforts and Splits reckoned here differ from Strava's by a second here and there, 68 Runs changed their Moving Time (decision 7), and Fitness & Freshness starts in October 2025 on Garmin's scale (decision 4).
- **Garmin may strip values from the FIT files it serves.** The ones the dashboard needs (position, distance, heart rate, cadence, altitude) were there in the trial.
- **Size.** This is the largest change since v1: a new import, a file format, and three reckonings that Strava did until now.
- **Garmin's licence for its SDK** rules out handing the dashboard to anyone else as it is (decision 6).
