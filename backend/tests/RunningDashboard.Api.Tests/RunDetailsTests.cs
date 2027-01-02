using System.Net;
using RunningDashboard.Api.Tests.Harness;

namespace RunningDashboard.Api.Tests;

/// <summary>
/// Garmin's API lists no splits, Best Efforts or route, so the sync fetches each Run's recording (the watch's FIT file)
/// and reckons them from it. The Evening Run and Lauf am Nachmittag have a recording.
/// </summary>
public sealed class RunDetailsTests
{
    private static readonly long EveningRun = TestActivities.EveningRun.Id;
    private static readonly long LaufAmNachmittag = TestActivities.LaufAmNachmittag.Id;

    private readonly TestApp _app = new();

    [TearDown]
    public async Task TearDownAsync() => await _app.DisposeAsync();

    [Test]
    public async Task The_sync_reckons_each_runs_best_efforts_and_splits_from_its_recording()
    {
        var browser = await _app.ConnectWithActivitiesAsync(TestActivities.Recent);
        var finished = await TestApp.WaitForSyncAsync(browser);
        var run = await browser.GetRunAsync(EveningRun);

        finished.DetailedRuns.ShouldBe(2);
        run.Detail.ShouldBe("loaded");
        run.Name.ShouldBe("Evening Run");
        run.Distance.ShouldBe(5081.2);
        run.MovingTime.ShouldBe(2096);
        run.ElapsedTime.ShouldBe(2096);
        run.ElevationGain.ShouldBe(11);
        run.TrainingLoad.ShouldBe(16);
        run.AverageHeartRate.ShouldBe(151.3);
        run.GarminUrl.ShouldBe("https://connect.garmin.com/app/activity/20479305419");

        run.BestEfforts.Select(e => e.Name).ShouldBe(["400m", "1/2 mile", "1K", "1 mile", "2 mile", "5K"]);
        // The fourth kilometre was the fastest.
        run.BestEfforts.Single(e => e.Name == "1K").ElapsedTime.ShouldBe(408);
        var fiveK = run.BestEfforts[^1];
        fiveK.Distance.ShouldBe(5000);
        // The last 5 km: all 2096 s but the first 81.2 m at 6:50 /km.
        fiveK.ElapsedTime.ShouldBe(2063);
        fiveK.TimePerKm!.Value.ShouldBe(412.6, 0.05);

        run.Splits.Select(s => s.Index).ShouldBe([1, 2, 3, 4, 5, 6]);
        run.Splits[0].ShouldBe(new SplitResponse(1, 1000, 410, 410, 1.2));
        run.Splits.Select(s => s.ElevationDifference).ShouldBe([1.2, -0.8, 2, -1.4, 0.6, -0.2]);
        var lastSplit = run.Splits[^1];
        lastSplit.Distance.ShouldBe(81.2);
        lastSplit.MovingTime.ShouldBe(33);
        lastSplit.Pace!.Value.ShouldBe(406.4, 0.05); // 33 s over 81.2 m = 6:46.4 /km
    }

    [Test]
    public async Task A_run_also_has_mile_splits_for_athletes_who_read_miles()
    {
        var browser = await _app.ConnectWithActivitiesAsync(TestActivities.Recent);
        var run = await browser.GetRunAsync(EveningRun);

        // The first mile: the first km in 410 s and 609 m of the second at 415 s per km.
        run.MileSplits.Select(s => (s.Index, s.Distance, s.MovingTime))
            .ShouldBe([(1, 1609.3, 663), (2, 1609.3, 663), (3, 1609.3, 665), (4, 253.2, 105)]);
        // Pace is still per kilometre: 663 s over 1609.3 m = 6:52 /km.
        run.MileSplits[0].Pace!.Value.ShouldBe(412, 0.05);
    }

    [Test]
    public async Task A_pause_counts_toward_a_best_effort_but_not_toward_a_splits_moving_time()
    {
        // 2 km at 5:00 /km, with the timer stopped for a minute after the first.
        var browser = await _app.ConnectWithActivitiesAsync(
            new TestActivity(1, "Paused at the lights", new DateTime(2026, 10, 6, 18, 0, 0), 2000, 600, ElapsedTime: 660,
                Splits: [new(1000, 300, Pause: 60), new(1000, 300)]));

        var run = await browser.GetRunAsync(1);

        run.Splits.Select(s => s.MovingTime).ShouldBe([300, 300]);
        run.BestEfforts.Single(e => e.Name == "1K").ElapsedTime.ShouldBe(300);
        // Any mile of it has the pause in it: 1609 m at 5:00 /km are 483 s.
        run.BestEfforts.Single(e => e.Name == "1 mile").ElapsedTime.ShouldBe(543);
    }

    [Test]
    public async Task While_recordings_load_the_status_shows_how_many_runs_are_detailed()
    {
        var releaseSecondRecording = new TaskCompletionSource();
        _app.Garmin.Activities.AddRange(TestActivities.Recent);
        _app.Garmin.RespondAfter(releaseSecondRecording.Task, HttpMethod.Get, FakeGarmin.RecordingPath(LaufAmNachmittag));
        var browser = _app.CreateBrowser();

        await TestApp.ConnectGarminAsync(browser);
        var midDetails = await TestApp.WaitForStatusAsync(browser, s => s.DetailedRuns == 1);
        var pending = await browser.GetRunAsync(LaufAmNachmittag);
        releaseSecondRecording.SetResult();
        var finished = await TestApp.WaitForSyncAsync(browser);

        midDetails.Running.ShouldBeTrue();
        midDetails.Phase.ShouldBe("importing-details");
        midDetails.ImportedRuns.ShouldBe(2);
        (pending.Detail, pending.Splits.Count, pending.MileSplits.Count).ShouldBe(("pending", 0, 0));
        finished.DetailedRuns.ShouldBe(2);
    }

    [Test]
    public async Task An_interrupted_sync_fetches_only_the_recordings_still_missing_after_a_restart()
    {
        var databasePath = Path.Combine(Path.GetTempPath(), $"running-dashboard-test-{Guid.NewGuid():N}.db");
        try
        {
            await using (var interrupted = new TestApp(databasePath))
            {
                interrupted.Garmin.Activities.AddRange(TestActivities.Recent);
                interrupted.Garmin.RespondAfter(new TaskCompletionSource().Task, HttpMethod.Get, FakeGarmin.RecordingPath(LaufAmNachmittag));
                var firstBrowser = interrupted.CreateBrowser();
                await TestApp.ConnectGarminAsync(firstBrowser);
                await TestApp.WaitForStatusAsync(firstBrowser, s => s.DetailedRuns == 1);
            }

            await using var restarted = new TestApp(databasePath);
            restarted.Garmin.Activities.AddRange(TestActivities.Recent);
            var browser = restarted.CreateBrowser();
            var finished = await TestApp.WaitForSyncAsync(browser);

            finished.DetailedRuns.ShouldBe(2);
            restarted.Garmin.Requests.ShouldNotContain(r => r.Uri.AbsolutePath == FakeGarmin.RecordingPath(EveningRun));
            var lauf = await browser.GetRunAsync(LaufAmNachmittag);
            lauf.Splits.Count.ShouldBe(5);
        }
        finally
        {
            File.Delete(databasePath);
        }
    }

    [Test]
    public async Task A_run_garmin_has_no_recording_of_does_not_hold_up_the_sync()
    {
        var browser = await _app.ConnectWithActivitiesAsync(TestActivities.EveningRun, TestActivities.LaufAmNachmittag with { Recorded = false });
        var finished = await TestApp.WaitForSyncAsync(browser);
        var lauf = await browser.GetRunAsync(LaufAmNachmittag);

        finished.LastError.ShouldBeNull();
        finished.DetailedRuns.ShouldBe(2);
        lauf.Detail.ShouldBe("unavailable");
        lauf.BestEfforts.ShouldBeEmpty();
        lauf.MovingTime.ShouldBe(1885);
    }

    [Test]
    public async Task A_recording_that_cannot_be_read_counts_as_none()
    {
        _app.Garmin.Activities.AddRange(TestActivities.Recent);
        _app.Garmin.Respond(HttpMethod.Get, FakeGarmin.RecordingPath(EveningRun), () => new HttpResponseMessage(HttpStatusCode.OK)
        {
            Content = new ByteArrayContent("neither a zip nor a FIT file"u8.ToArray()),
        });
        var browser = _app.CreateBrowser();

        await TestApp.ConnectGarminAsync(browser);
        var finished = await TestApp.WaitForSyncAsync(browser);

        finished.LastError.ShouldBeNull();
        (await browser.GetRunAsync(EveningRun)).Detail.ShouldBe("unavailable");
        (await browser.GetRunAsync(LaufAmNachmittag)).Detail.ShouldBe("loaded");
    }

    [Test]
    public async Task A_run_whose_recording_fails_to_load_does_not_hold_up_the_older_runs_and_is_tried_again()
    {
        _app.Garmin.Activities.AddRange(TestActivities.Recent);
        _app.Garmin.Respond(HttpMethod.Get, FakeGarmin.RecordingPath(EveningRun), () => new HttpResponseMessage(HttpStatusCode.GatewayTimeout));
        var browser = _app.CreateBrowser();

        await TestApp.ConnectGarminAsync(browser);
        var failed = await TestApp.WaitForStatusAsync(browser, s => !s.Running && s.LastError is not null);
        var eveningRun = await browser.GetRunAsync(EveningRun);
        var lauf = await browser.GetRunAsync(LaufAmNachmittag);
        _app.Clock.Advance(TimeSpan.FromHours(1));
        await browser.PostAsync("/api/sync", null);
        var finished = await TestApp.WaitForSyncAsync(browser);

        failed.DetailedRuns.ShouldBe(1);
        failed.LastError.ShouldNotBeNull().ShouldContain("recording of 1 Activity");
        eveningRun.Detail.ShouldBe("pending");
        lauf.Detail.ShouldBe("loaded");
        (finished.DetailedRuns, finished.LastError).ShouldBe((2, null));
    }

    [Test]
    public async Task A_run_has_the_route_of_its_recording_and_one_without_gps_has_none()
    {
        var browser = await _app.ConnectWithActivitiesAsync(TestActivities.Recent);

        var withRoute = await browser.GetRunAsync(EveningRun);
        var withoutRoute = await browser.GetRunAsync(LaufAmNachmittag);

        withRoute.Route.ShouldBe(TestActivities.ExampleRoute);
        withoutRoute.Route.ShouldBeNull();
    }

    [Test]
    public async Task An_unknown_run_is_not_found()
    {
        var browser = _app.CreateBrowser();

        var response = await browser.GetAsync("/api/runs/12345");

        response.StatusCode.ShouldBe(HttpStatusCode.NotFound);
    }
}
