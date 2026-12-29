# Running Dashboard: details

The long version of the short [README](../README.md).

A local dashboard for one Athlete's Strava running history and marathon training, with plain lists of their Rides and Swims on the side. See [CONTEXT.md](../CONTEXT.md) for the domain language, [docs/specs](specs) for the spec and tickets, [docs/adr](adr) for decisions, and, opened in a browser, [docs/architecture/building-block-view.html](architecture/building-block-view.html), [docs/architecture/runtime-view.html](architecture/runtime-view.html) and [docs/architecture/deployment-view.html](architecture/deployment-view.html) for the architecture and [docs/architecture/database-schema.html](architecture/database-schema.html) for the database tables (each also says how to render it as an image).

## One-time setup

1. Create a Strava API app at <https://www.strava.com/settings/api> and set **Authorization Callback Domain** to `localhost`. Its Client ID and Client Secret are entered in the dashboard later.
2. Install frontend packages: `npm install --prefix frontend`

## Run

Backend (http://localhost:5148, creates and migrates `running-dashboard.db` on start):

```sh
dotnet run --project backend/src/RunningDashboard.Api
```

Frontend (http://localhost:4200, proxies `/api` to the backend):

```sh
npm start --prefix frontend
```

Open http://localhost:4200 and click **Connect Strava**. The first time, it leads to Settings: enter the Strava API app's Client ID and Client Secret there, then connect. They are stored in the database, never in the repository (see [ADR 0004](adr/0004-strava-api-app-entered-on-settings.md)). Credentials in the backend's configuration, such as the user secrets `Strava:ClientId` and `Strava:ClientSecret`, win over the ones entered on Settings.

While the backend runs, it syncs every hour, and the dashboard syncs when its tab comes back into view more than 15 minutes after the last sync; **Sync now** is there for anything sooner. To sync more or less often, set `Sync:Interval` in `appsettings.json` or as a user secret, e.g. `00:30:00` (`00:00:00` turns it off).

Everything runs locally, except that the maps (a Run's and the Heatmap) load their tiles from OpenStreetMap, Esri and OpenTopoMap, so it needs an internet connection. None of them needs an account or API key.

## Give it to a friend

A friend on Windows or on a Mac with Apple Silicon (M1 and later) can run the whole dashboard without installing .NET or Node. Build it with:

```powershell
./publish.ps1
```

It fills `deploy/` (not committed; the apps are over 100 MB):

- `deploy/win` and `deploy/RunningDashboard-win.zip`: `RunningDashboard.exe` for Windows
- `deploy/mac` and `deploy/RunningDashboard-mac.tar.gz`: `RunningDashboard` for the Mac

Send them the zip or the tarball (about 50 MB), by download or on a USB stick. It holds no data and no credentials of yours. They:

1. Unpack it somewhere on their computer (not on the USB stick: the database goes next to the app) and start the app in the `RunningDashboard` folder. The dashboard opens in the browser at http://localhost:5148; closing the console (Terminal) window stops it.
   - **Windows:** double-click `RunningDashboard.exe`. SmartScreen may warn about an unknown app: **More info → Run anyway**.
   - **Mac:** double-click `RunningDashboard`. If it was downloaded, macOS blocks it the first time because it is not from an identified developer: allow it under **System Settings → Privacy & Security → Open Anyway**, or run once in Terminal: `xattr -dr com.apple.quarantine ~/Downloads/RunningDashboard` (with the folder's path).
2. Click **Connect Strava**. It leads to Settings, which asks for a Strava API app of their own: they create one at <https://www.strava.com/settings/api> with **Authorization Callback Domain** `localhost`, enter its Client ID and Client Secret, and then connect. (Strava lets an app's owner connect only, so yours would not let them in.)

The database and its backups go next to the app, so to update, they replace the app (`RunningDashboard.exe` or `RunningDashboard`) and `wwwroot` with the new ones and keep the rest.

## Backups

The backend backs up `running-dashboard.db` when it starts and every 24 hours while it runs (a restart within 24 hours of the last backup makes none), and always right before it applies new migrations. It keeps the 7 most recent backups; those made before migrations are never removed. Settings shows the folder and the last backup, and has **Back up now**.

Backups go to `backups/` next to the database. To keep them off the PC, point `Backup:Folder` at a synced folder, in `appsettings.json` or as a user secret:

```sh
dotnet user-secrets set "Backup:Folder" "C:\Users\<you>\OneDrive\RunningDashboard" --project backend/src/RunningDashboard.Api
```

A backup holds everything in the database, the Strava refresh token and any Strava API app entered on Settings too, so keep the folder private. To restore one, stop the backend, copy the backup over `running-dashboard.db` (deleting any `running-dashboard.db-wal` and `running-dashboard.db-shm` next to it), and start the backend again.

## Test

```sh
dotnet test backend
npm test --prefix frontend -- --watch=false
```

With code coverage, each as an HTML report (open its `index.html`):

```sh
pwsh backend/coverage.ps1                                 # backend/coverage
npm test --prefix frontend -- --watch=false --coverage   # frontend/coverage
```
