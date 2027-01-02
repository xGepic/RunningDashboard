using System.Net;
using System.Net.Http.Json;
using Microsoft.Extensions.DependencyInjection;
using RunningDashboard.Api.Persistence;
using RunningDashboard.Api.Tests.Harness;

namespace RunningDashboard.Api.Tests;

public sealed class ImportRunsTests
{
    private readonly TestApp _app = new();

    [TearDown]
    public async Task TearDownAsync() => await _app.DisposeAsync();

    [Test]
    public async Task Connecting_imports_only_the_runs_among_the_activities_newest_first()
    {
        var browser = await _app.ConnectWithActivitiesAsync(TestActivities.All);

        var runs = await GetRunsAsync(browser);
        runs.Select(r => r.Name).ShouldBe(
            ["Evening Run", "Lauf am Nachmittag", "Finisher.", "Treadmill intervals", "Wienerwald trail"]);

        var eveningRun = runs[0];
        eveningRun.Id.ShouldBe(20479305419);
        eveningRun.SportType.ShouldBe("Run");
        eveningRun.StartLocal.ShouldBe(new DateTime(2026, 10, 6, 20, 35, 26));
        eveningRun.Distance.ShouldBe(5081.2);
        // The time the watch's timer ran, not the few seconds less that Garmin counts as moving.
        eveningRun.MovingTime.ShouldBe(2096);
        eveningRun.Pace!.Value.ShouldBe(412.5, 0.05); // 2096 s over 5.0812 km ≈ 6:52.5 /km
        runs.Single(r => r.Name == "Wienerwald trail").SportType.ShouldBe("TrailRun");
    }

    [Test]
    public async Task The_first_import_takes_in_the_whole_history_page_by_page()
    {
        _app.Garmin.Activities.AddRange(ManyRuns(120));
        var browser = _app.CreateBrowser();

        await TestApp.ConnectGarminAsync(browser);
        var finished = await TestApp.WaitForSyncAsync(browser);

        finished.ImportedRuns.ShouldBe(120);
        ListRequests().Select(r => r.Uri.Query).ShouldBe(["?start=0&limit=99", "?start=99&limit=99"]);
    }

    [Test]
    public async Task After_the_first_import_a_sync_lists_only_the_most_recent_activities_with_one_request()
    {
        var browser = await _app.ConnectWithActivitiesAsync(ManyRuns(120));
        var requestsBefore = _app.Garmin.Requests.Count;
        _app.Garmin.Activities.Add(new TestActivity(1, "Morning Run", new DateTime(2026, 10, 9, 7, 30, 0), 8000, 3300));

        var finished = await _app.SyncAgainAsync(browser);

        finished.ImportedRuns.ShouldBe(121);
        ListRequests().Skip(2).Select(r => r.Uri.Query).ShouldBe(["?start=0&limit=99"]);
        // The list, and the new Run's recording.
        _app.Garmin.Requests.Count.ShouldBe(requestsBefore + 2);
    }

    [Test]
    public async Task Syncing_again_does_not_duplicate_runs()
    {
        var browser = await _app.ConnectWithActivitiesAsync(TestActivities.All);
        var lastSync = await TestApp.WaitForSyncAsync(browser);
        _app.Clock.Advance(TimeSpan.FromHours(1));

        var syncNow = await browser.PostAsync("/api/sync", null);
        await TestApp.WaitForSyncAsync(browser, finishedAfter: lastSync.LastSyncedAt);

        syncNow.StatusCode.ShouldBe(HttpStatusCode.Accepted);
        (await GetRunsAsync(browser)).Count.ShouldBe(5);
    }

    [Test]
    public async Task Sync_now_during_a_running_sync_reports_the_running_sync_instead_of_starting_another()
    {
        var releaseList = new TaskCompletionSource();
        _app.Garmin.Activities.AddRange(TestActivities.All);
        _app.Garmin.RespondAfter(releaseList.Task, HttpMethod.Get, FakeGarmin.ActivitiesPath);
        var browser = _app.CreateBrowser();
        await TestApp.ConnectGarminAsync(browser);

        var syncNow = await browser.PostAsync("/api/sync", null);
        var status = await syncNow.Content.ReadFromJsonAsync<SyncStatusResponse>();
        releaseList.SetResult();
        await TestApp.WaitForSyncAsync(browser);

        status!.Running.ShouldBeTrue();
        status.Phase.ShouldBe("importing-activities");
        ListRequests().ShouldHaveSingleItem();
        (await GetRunsAsync(browser)).Count.ShouldBe(5);
    }

    [Test]
    public async Task The_backend_syncs_when_it_starts_with_garmin_connected()
    {
        var databasePath = Path.Combine(Path.GetTempPath(), $"running-dashboard-test-{Guid.NewGuid():N}.db");
        try
        {
            await using (var before = new TestApp(databasePath))
                await before.ConnectWithActivitiesAsync();

            await using var restarted = new TestApp(databasePath);
            restarted.Clock.Advance(TimeSpan.FromHours(1));
            restarted.Garmin.Activities.AddRange(TestActivities.Recent);

            var browser = restarted.CreateBrowser();
            await TestApp.WaitForSyncAsync(browser, finishedAfter: restarted.Clock.GetUtcNow().AddMinutes(-1));

            (await GetRunsAsync(browser)).Select(r => r.Name).ShouldBe(["Evening Run", "Lauf am Nachmittag"]);
        }
        finally
        {
            File.Delete(databasePath);
        }
    }

    [Test]
    public async Task A_first_import_that_was_interrupted_takes_in_the_whole_history_after_a_restart()
    {
        var databasePath = Path.Combine(Path.GetTempPath(), $"running-dashboard-test-{Guid.NewGuid():N}.db");
        try
        {
            await using (var interrupted = new TestApp(databasePath))
            {
                interrupted.Garmin.Activities.AddRange(ManyRuns(120));
                // The first page comes, the second never does.
                interrupted.Garmin.RespondAfter(Task.CompletedTask, HttpMethod.Get, FakeGarmin.ActivitiesPath);
                interrupted.Garmin.RespondAfter(new TaskCompletionSource().Task, HttpMethod.Get, FakeGarmin.ActivitiesPath);
                var firstBrowser = interrupted.CreateBrowser();
                await TestApp.ConnectGarminAsync(firstBrowser);
                await WaitUntilAsync(() => interrupted.Garmin.Requests.Count(r => r.Uri.AbsolutePath == FakeGarmin.ActivitiesPath) == 2);
            }

            await using var restarted = new TestApp(databasePath);
            restarted.Garmin.Activities.AddRange(ManyRuns(120));
            var browser = restarted.CreateBrowser();
            // The list is what was interrupted; asking for 120 recordings after it need not be waited for.
            var listed = await TestApp.WaitForStatusAsync(browser, status => status.ImportedRuns > 0);

            listed.ImportedRuns.ShouldBe(120);
        }
        finally
        {
            File.Delete(databasePath);
        }
    }

    [Test]
    public async Task An_empty_list_from_garmin_removes_nothing()
    {
        var browser = await _app.ConnectWithActivitiesAsync(TestActivities.All);
        _app.Garmin.Activities.Clear();

        var finished = await _app.SyncAgainAsync(browser);

        finished.LastError.ShouldBeNull();
        (await GetRunsAsync(browser)).Count.ShouldBe(5);
    }

    [Test]
    public async Task Sync_now_before_connecting_garmin_is_refused()
    {
        var browser = _app.CreateBrowser();

        var syncNow = await browser.PostAsync("/api/sync", null);

        syncNow.StatusCode.ShouldBe(HttpStatusCode.Conflict);
    }

    [Test]
    public async Task The_status_counts_every_imported_activity_and_the_runs_among_them_for_their_details()
    {
        var browser = await _app.ConnectWithActivitiesAsync(
            new TestActivity(20479305419, "Evening Run", new DateTime(2026, 10, 6, 20, 35, 26), 5081.2, 2096),
            new TestActivity(20460000001, "Kahlenberg climb", new DateTime(2026, 10, 5, 10, 0, 0), 42300, 5400, "Ride"),
            new TestActivity(20460000011, "Pool 2k", new DateTime(2026, 10, 4, 7, 0, 0), 2000, 2400, "Swim"),
            new TestActivity(20420000004, "Sunday walk", new DateTime(2026, 9, 27, 15, 0, 0), 4000, 3000, "Walk"),
            new TestActivity(20420000005, "E-bike to work", new DateTime(2026, 9, 26, 8, 0, 0), 9000, 1500, "EBikeRide"));

        var finished = await TestApp.WaitForSyncAsync(browser);

        (finished.ImportedActivities, finished.ImportedRuns, finished.DetailedRuns).ShouldBe((3, 1, 1));
    }

    /// <summary>
    /// The switch from Strava: the database holds the Activities as Strava had them, under Strava's ids. Garmin's take
    /// their place, recognised by their start, and keep what the Athlete gave them.
    /// </summary>
    [Test]
    public async Task An_activity_from_the_time_of_strava_is_replaced_by_garmin_s_and_keeps_its_name_shoe_and_temperature()
    {
        const long stravaRun = 111, stravaRide = 222, stravaAppRide = 333;
        var browser = _app.CreateBrowser();
        (await browser.GetAsync("/api/connection")).EnsureSuccessStatusCode();
        using (var scope = _app.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            db.Shoes.Add(new Shoe { Id = "g31444377", Name = "Nike Pegasus 41" });
            db.Runs.Add(FromStrava(new Run { Id = stravaRun, Name = "Regenlauf", SportType = "Run", RawSummaryJson = "" }, TestActivities.EveningRun.StartUtc, run =>
            {
                run.ShoeId = "g31444377";
                run.Temperature = 11.5;
                run.StartLatitude = 48.3843;
                run.StartLongitude = 16.2077;
            }));
            // Strava's start is up to a second after Garmin's.
            db.ListedActivities.Add(FromStrava(new ListedActivity { Id = stravaRide, Name = "Donauradweg", SportType = "Ride", RawSummaryJson = "" }, TestActivities.MorningRide.StartUtc.AddSeconds(1)));
            // Recorded with Strava's own app: Garmin never had it.
            db.ListedActivities.Add(FromStrava(new ListedActivity { Id = stravaAppRide, Name = "Mit dem Handy", SportType = "Ride", RawSummaryJson = "", Route = "abc" }, new DateTime(2026, 10, 4, 10, 0, 0)));
            await db.SaveChangesAsync();
        }

        _app.Garmin.Activities.AddRange(TestActivities.Recent);
        await TestApp.ConnectGarminAsync(browser);
        await TestApp.WaitForSyncAsync(browser);
        var run = await browser.GetRunAsync(TestActivities.EveningRun.Id);
        var temperature = await browser.GetFromJsonAsync<TemperatureResponse>($"/api/runs/{run.Id}/temperature");
        var rides = await browser.GetFromJsonAsync<RidePage>("/api/rides");

        (await browser.GetAsync($"/api/runs/{stravaRun}")).StatusCode.ShouldBe(HttpStatusCode.NotFound);
        (await GetRunsAsync(browser)).Select(r => r.Name).ShouldBe(["Regenlauf", "Lauf am Nachmittag"]);
        (run.ShoeName, run.Detail, run.Splits.Count).ShouldBe(("Nike Pegasus 41", "loaded", 6));
        temperature!.Temperature.ShouldBe(11.5);
        _app.Weather.Requests.ShouldBeEmpty();
        rides!.Items.Select(r => (r.Id, r.Name)).ShouldBe([(TestActivities.MorningRide.Id, "Donauradweg"), (stravaAppRide, "Mit dem Handy")]);

        // The name stays through later syncs, until the Athlete renames the Activity on Garmin Connect.
        await _app.SyncAgainAsync(browser);
        (await browser.GetRunAsync(run.Id)).Name.ShouldBe("Regenlauf");
        _app.Garmin.Activities[0] = TestActivities.EveningRun with { Name = "Evening Run in the rain" };
        await _app.SyncAgainAsync(browser);
        (await browser.GetRunAsync(run.Id)).Name.ShouldBe("Evening Run in the rain");
        (await browser.GetFromJsonAsync<RidePage>("/api/rides"))!.Items.Select(r => r.Name).ShouldBe(["Donauradweg", "Mit dem Handy"]);
    }

    private static Run FromStrava(Run run, DateTime startUtc, Action<Run> more)
    {
        (run.StartUtc, run.StartLocal, run.Distance, run.MovingTime, run.ElapsedTime) = (startUtc, startUtc.AddHours(2), 5081, 2090, 2096);
        run.RawSummaryJson = """{"id":111,"name":"Regenlauf","sport_type":"Run"}""";
        run.DetailFetchedAt = DateTimeOffset.UnixEpoch;
        more(run);
        return run;
    }

    private static ListedActivity FromStrava(ListedActivity activity, DateTime startUtc)
    {
        (activity.StartUtc, activity.StartLocal, activity.Distance, activity.MovingTime, activity.ElapsedTime) = (startUtc, startUtc.AddHours(2), 21000, 3100, 3400);
        activity.RawSummaryJson = """{"id":222,"name":"Ride","sport_type":"Ride"}""";
        activity.DetailFetchedAt = DateTimeOffset.UnixEpoch;
        return activity;
    }

    /// <summary>One Run a day back from Thu 1 Oct 2026, the newest first.</summary>
    private static TestActivity[] ManyRuns(int count) =>
        [.. Enumerable.Range(0, count).Select(i => new TestActivity(5000 + i, $"Run {i}", new DateTime(2026, 10, 1, 7, 0, 0).AddDays(-i), 5000, 1500))];

    private List<RecordedRequest> ListRequests() =>
        [.. _app.Garmin.Requests.Where(r => r.Uri.AbsolutePath == FakeGarmin.ActivitiesPath)];

    private static async Task WaitUntilAsync(Func<bool> condition)
    {
        var deadline = DateTime.UtcNow.AddSeconds(10);
        while (!condition())
        {
            if (DateTime.UtcNow > deadline)
                throw new TimeoutException("The condition never held.");
            await Task.Delay(20);
        }
    }

    private static async Task<List<RunResponse>> GetRunsAsync(HttpClient browser) =>
        (await browser.ListRunsAsync()).Items;

    private sealed record TemperatureResponse(double? Temperature);

    private sealed record RidePage(List<RideItem> Items);

    private sealed record RideItem(long Id, string Name);
}
