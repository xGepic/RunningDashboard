using System.Net;
using RunningDashboard.Api.Tests.Harness;

namespace RunningDashboard.Api.Tests;

/// <summary>
/// After the first import, a sync lists only the most recent Activities and, within the time they span, adds, updates
/// and removes (ADR 0002). The scenario: since the first import, the Athlete ran a Morning Run and, on Garmin Connect,
/// renamed the Evening Run, deleted Lauf am Nachmittag, turned the treadmill run into a walk and cropped the marathon.
/// The two oldest Activities are no longer listed either.
/// </summary>
public sealed class IncrementalSyncTests
{
    private static readonly TestActivity MorningRun = new(20512345678, "Morning Run", new DateTime(2026, 10, 9, 7, 30, 0), 8012.5, 3300, ElapsedTime: 3315);

    private static readonly TestActivity Marathon = TestActivities.Finisher with { Splits = [new(1000, 400), new(1000, 400), new(1000, 400)] };

    private readonly TestApp _app = new();
    private HttpClient _browser = null!;
    private int _requestsBeforeSecondSync;

    [SetUp]
    public async Task SetUpAsync()
    {
        _browser = await _app.ConnectWithActivitiesAsync(
            [.. TestActivities.Recent, Marathon, TestActivities.TreadmillIntervals, TestActivities.WienerwaldTrail, TestActivities.Strength]);

        _app.Garmin.Activities.Clear();
        _app.Garmin.Activities.AddRange(
            MorningRun,
            TestActivities.EveningRun with { Name = "Evening Run in the rain" },
            TestActivities.MorningRide,
            TestActivities.EveningWalk,
            Marathon with { Distance = 42210, MovingTime = 17890, ElapsedTime = 17990, Splits = [new(1000, 400), new(1000, 400)] },
            TestActivities.TreadmillIntervals with { Name = "Treadmill walk", SportType = "Walk" });
        _requestsBeforeSecondSync = _app.Garmin.Requests.Count;
        await _app.SyncAgainAsync(_browser);
    }

    [TearDown]
    public async Task TearDownAsync() => await _app.DisposeAsync();

    [Test]
    public async Task A_new_run_is_imported()
    {
        (await RunNamesAsync()).ShouldContain("Morning Run");
    }

    [Test]
    public void The_recent_activities_are_listed_with_one_request()
    {
        SecondSyncRequests().Where(r => r.Uri.AbsolutePath == FakeGarmin.ActivitiesPath).Select(r => r.Uri.Query).ShouldBe(["?start=0&limit=99"]);
    }

    [Test]
    public async Task A_renamed_run_gets_its_new_name()
    {
        var names = await RunNamesAsync();

        names.ShouldContain("Evening Run in the rain");
        names.ShouldNotContain("Evening Run");
    }

    [Test]
    public async Task A_run_changed_to_a_walk_is_removed()
    {
        (await RunNamesAsync()).ShouldNotContain("Treadmill intervals");
        (await _browser.GetAsync($"/api/runs/{TestActivities.TreadmillIntervals.Id}")).StatusCode.ShouldBe(HttpStatusCode.NotFound);
    }

    [Test]
    public async Task A_run_deleted_on_garmin_is_removed()
    {
        (await RunNamesAsync()).ShouldNotContain("Lauf am Nachmittag");
        (await _browser.GetAsync($"/api/runs/{TestActivities.LaufAmNachmittag.Id}")).StatusCode.ShouldBe(HttpStatusCode.NotFound);
    }

    [Test]
    public async Task A_run_older_than_the_listed_activities_stays_untouched()
    {
        // Wienerwald trail (2026-09-21) is missing from the list, but older than all that are listed.
        (await RunNamesAsync()).ShouldContain("Wienerwald trail");
    }

    [Test]
    public void New_runs_and_runs_whose_distance_or_time_changed_get_their_recording_fetched()
    {
        var recordingRequests = SecondSyncRequests().Select(r => r.Uri.AbsolutePath).Where(p => p.StartsWith(FakeGarmin.RecordingPath(0)[..^1])).ToList();

        recordingRequests.ShouldBe([FakeGarmin.RecordingPath(MorningRun.Id), FakeGarmin.RecordingPath(Marathon.Id)]);
    }

    [Test]
    public async Task Fetching_a_recording_again_replaces_the_best_efforts_and_splits()
    {
        var marathon = await _browser.GetRunAsync(Marathon.Id);

        marathon.Detail.ShouldBe("loaded");
        marathon.BestEfforts.Select(e => e.Name).ShouldBe(["400m", "1/2 mile", "1K", "1 mile"]);
        marathon.Splits.Select(s => s.Index).ShouldBe([1, 2]);
        marathon.Distance.ShouldBe(42210);
    }

    private IEnumerable<RecordedRequest> SecondSyncRequests() => _app.Garmin.Requests.Skip(_requestsBeforeSecondSync);

    private async Task<List<string>> RunNamesAsync() =>
        [.. (await _browser.ListRunsAsync()).Items.Select(r => r.Name)];
}
