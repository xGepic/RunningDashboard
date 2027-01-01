# Running Dashboard

A local dashboard for one athlete's Strava running history and marathon training. It runs on your own computer and keeps the runs it syncs from Strava in a local SQLite file.

## What it does

- **Every run** with its splits, pace, cadence, shoe and temperature, synced from Strava every hour.
- **Records**: best efforts and personal bests over the usual distances.
- **Training**: weeks, streaks, training load, and fitness and freshness over time.
- **Goal races and plans**: a target time, a training plan day by day with the distance planned and run each week, and a yearly goal.
- **Heatmap and calendar** of all runs, with plain lists of rides and swims on the side.

## Built with

C# and ASP.NET Core on .NET 10, EF Core with SQLite, the Strava API, and Angular 22 with ECharts and Leaflet.

## Run it

Needs the .NET 10 SDK, Node.js and a Strava API app of your own (<https://www.strava.com/settings/api>, with the Authorization Callback Domain `localhost`).

```sh
dotnet run --project backend/src/RunningDashboard.Api   # backend, http://localhost:5148
npm install --prefix frontend                           # once
npm start --prefix frontend                             # frontend, in a second terminal
```

Then open <http://localhost:4200>, click **Connect Strava** and enter the app's Client ID and Client Secret.

## Tests

```sh
dotnet test backend
npm test --prefix frontend -- --watch=false
```

Runs the backend's tests and the frontend's unit specs.

## Project layout

| Folder | Contents |
|---|---|
| [backend/src/RunningDashboard.Api/](backend/src/RunningDashboard.Api/) | The backend: HTTP API, the Strava sync, the database and backups |
| [backend/tests/](backend/tests/) | The backend's tests |
| [frontend/](frontend/) | The Angular UI |
| [website/](website/) | The product page: static, with a 3D chart. `npm start` in the folder shows it |
| [docs/](docs/) | Specs, decisions and the architecture views |

## More

- [Details](docs/details.md): sync settings, backups, and how to give the app to a friend without .NET or Node
- [Specs](docs/specs/), [decisions](docs/adr/) and [glossary](CONTEXT.md)
- The maps load their tiles from OpenStreetMap, Esri and OpenTopoMap; everything else stays on your computer
