using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace RunningDashboard.Api.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class GarminDataSource : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            // What is added comes first and what is dropped last: the statements in between read columns that go.
            migrationBuilder.AddColumn<double>(
                name: "TrainingLoad",
                table: "Runs",
                type: "REAL",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Route",
                table: "Runs",
                type: "TEXT",
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "HasRecording",
                table: "Runs",
                type: "INTEGER",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "DetailFetchedAt",
                table: "ListedActivities",
                type: "TEXT",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Route",
                table: "ListedActivities",
                type: "TEXT",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "CurrentShoeId",
                table: "AthleteSettings",
                type: "TEXT",
                maxLength: 50,
                nullable: true);

            migrationBuilder.CreateTable(
                name: "ActivityRecordingFiles",
                columns: table => new
                {
                    ActivityId = table.Column<long>(type: "INTEGER", nullable: false),
                    Zip = table.Column<byte[]>(type: "BLOB", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ActivityRecordingFiles", x => x.ActivityId);
                });

            migrationBuilder.CreateTable(
                name: "GarminConnections",
                columns: table => new
                {
                    Id = table.Column<int>(type: "INTEGER", nullable: false),
                    ApiKey = table.Column<string>(type: "TEXT", maxLength: 500, nullable: false),
                    ConnectedAt = table.Column<DateTimeOffset>(type: "TEXT", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_GarminConnections", x => x.Id);
                });

            // Until the first sync with Garmin replaces them, the Runs, Rides and Swims stay as Strava had them: with
            // their route, and the Runs' Best Efforts and splits counted as loaded.
            migrationBuilder.Sql(
                """
                UPDATE Runs SET
                    HasRecording = RawDetailJson IS NOT NULL,
                    Route = COALESCE(
                        NULLIF(json_extract(RawDetailJson, '$.map.polyline'), ''),
                        NULLIF(json_extract(RawSummaryJson, '$.map.summary_polyline'), ''));
                """);

            // Counted as fetched, so that one Garmin never had (recorded another way) keeps its route for good.
            migrationBuilder.Sql(
                """
                UPDATE ListedActivities SET
                    Route = NULLIF(json_extract(RawSummaryJson, '$.map.summary_polyline'), ''),
                    DetailFetchedAt = strftime('%Y-%m-%d %H:%M:%S', 'now') || '+00:00';
                """);

            // The Shoe of the latest Run is the current one, as the default Shoe was on Strava.
            migrationBuilder.Sql(
                """
                UPDATE AthleteSettings SET CurrentShoeId = (
                    SELECT ShoeId FROM Runs
                    WHERE ShoeId IN (SELECT Id FROM Shoes WHERE Retired = 0)
                    ORDER BY StartUtc DESC LIMIT 1);
                """);

            // The first sync with Garmin takes in the whole history, and puts each Activity in the place of the one
            // Strava had.
            migrationBuilder.Sql("UPDATE SyncStates SET InitialImportCompleted = 0, LastError = NULL, ReconnectRequired = 0;");

            migrationBuilder.DropTable(
                name: "StravaApps");

            migrationBuilder.DropTable(
                name: "StravaConnections");

            migrationBuilder.DropColumn(
                name: "ImportCursor",
                table: "SyncStates");

            migrationBuilder.DropColumn(
                name: "LatestActivityStart",
                table: "SyncStates");

            // A Shoe's distance is that of its Runs from now on.
            migrationBuilder.DropColumn(
                name: "Distance",
                table: "Shoes");

            migrationBuilder.DropColumn(
                name: "RawJson",
                table: "Shoes");

            // Strava's Relative Effort is on another scale than Garmin's Training Load, so none of it is kept.
            migrationBuilder.DropColumn(
                name: "RelativeEffort",
                table: "Runs");

            migrationBuilder.DropColumn(
                name: "RawDetailJson",
                table: "Runs");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "ActivityRecordingFiles");

            migrationBuilder.DropTable(
                name: "GarminConnections");

            migrationBuilder.DropColumn(
                name: "HasRecording",
                table: "Runs");

            migrationBuilder.DropColumn(
                name: "DetailFetchedAt",
                table: "ListedActivities");

            migrationBuilder.DropColumn(
                name: "Route",
                table: "ListedActivities");

            migrationBuilder.DropColumn(
                name: "CurrentShoeId",
                table: "AthleteSettings");

            migrationBuilder.DropColumn(
                name: "TrainingLoad",
                table: "Runs");

            migrationBuilder.DropColumn(
                name: "Route",
                table: "Runs");

            migrationBuilder.AddColumn<double>(
                name: "RelativeEffort",
                table: "Runs",
                type: "REAL",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "RawDetailJson",
                table: "Runs",
                type: "TEXT",
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "ImportCursor",
                table: "SyncStates",
                type: "TEXT",
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "LatestActivityStart",
                table: "SyncStates",
                type: "TEXT",
                nullable: true);

            migrationBuilder.AddColumn<double>(
                name: "Distance",
                table: "Shoes",
                type: "REAL",
                nullable: false,
                defaultValue: 0.0);

            migrationBuilder.AddColumn<string>(
                name: "RawJson",
                table: "Shoes",
                type: "TEXT",
                nullable: false,
                defaultValue: "");

            migrationBuilder.CreateTable(
                name: "StravaApps",
                columns: table => new
                {
                    Id = table.Column<int>(type: "INTEGER", nullable: false),
                    ClientId = table.Column<string>(type: "TEXT", maxLength: 20, nullable: false),
                    ClientSecret = table.Column<string>(type: "TEXT", maxLength: 100, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_StravaApps", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "StravaConnections",
                columns: table => new
                {
                    Id = table.Column<int>(type: "INTEGER", nullable: false),
                    AccessToken = table.Column<string>(type: "TEXT", nullable: false),
                    AccessTokenExpiresAt = table.Column<DateTimeOffset>(type: "TEXT", nullable: false),
                    AthleteId = table.Column<long>(type: "INTEGER", nullable: false),
                    ConnectedAt = table.Column<DateTimeOffset>(type: "TEXT", nullable: false),
                    FirstName = table.Column<string>(type: "TEXT", maxLength: 200, nullable: false),
                    LastName = table.Column<string>(type: "TEXT", maxLength: 200, nullable: false),
                    RefreshToken = table.Column<string>(type: "TEXT", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_StravaConnections", x => x.Id);
                });
        }
    }
}
