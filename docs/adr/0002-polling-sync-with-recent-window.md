# Sync by polling, and recheck only the most recent Activities for edits

The app runs locally, so webhooks can't reach it. Instead it syncs when the backend starts, every hour while it runs (`Sync:Interval` in appsettings), when the dashboard's tab comes back into view more than 15 minutes after the last sync, and when the Athlete presses "Sync now". The first import is a background job that can resume after stopping; when Garmin answers that there were too many requests (after about a hundred in two minutes), it waits as long as Garmin says and carries on. To catch Runs (and Rides) that were edited or deleted on Garmin Connect, each sync compares only the most recent Activities, one page of 99 and so one request, against the stored data. The Athlete only ever edits recent Activities. An edit or deletion older than that window is accepted as a known blind spot.

## Consequences

If the app is ever deployed, webhooks become possible and should replace the recent-window check.

Written for Strava, whose window was 20 Activities and whose limits were about 100 requests per 15 minutes and 1,000 per day; since [ADR 0006](0006-garmin-replaces-strava.md) it is Garmin.
