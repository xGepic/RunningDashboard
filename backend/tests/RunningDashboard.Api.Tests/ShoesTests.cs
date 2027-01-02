using System.Net;
using System.Net.Http.Json;
using RunningDashboard.Api.Tests.Harness;

namespace RunningDashboard.Api.Tests;

/// <summary>
/// Garmin's API knows no gear, so the Athlete keeps the Shoes here. The Nike Pegasus 41 was worn on the Evening Run,
/// Lauf am Nachmittag and the Treadmill intervals, the Adidas Adizero SL2 on Finisher. and the Wienerwald trail; the
/// Asics Novablast 4 is retired and none of the Runs was run in it.
/// </summary>
public sealed class ShoesTests
{
    private static readonly TestActivity MorningRun = new(20512345678, "Morning Run", new DateTime(2026, 10, 9, 7, 30, 0), 8012.5, 3300);

    private readonly TestApp _app = new();
    private HttpClient _browser = null!;
    private string _pegasus = null!;
    private string _adizero = null!;
    private string _novablast = null!;

    [SetUp]
    public async Task SetUpAsync()
    {
        _browser = await _app.ConnectWithActivitiesAsync(TestActivities.All);
        _pegasus = await AddShoeAsync("Nike Pegasus 41");
        _adizero = await AddShoeAsync("Adidas Adizero SL2");
        _novablast = await AddShoeAsync("Asics Novablast 4");
        foreach (var run in new[] { TestActivities.EveningRun, TestActivities.LaufAmNachmittag, TestActivities.TreadmillIntervals })
            await LogAsync(run.Id, _pegasus);
        foreach (var run in new[] { TestActivities.Finisher, TestActivities.WienerwaldTrail })
            await LogAsync(run.Id, _adizero);
        (await _browser.PatchAsJsonAsync($"/api/shoes/{_novablast}", new { retired = true })).EnsureSuccessStatusCode();
    }

    [TearDown]
    public async Task TearDownAsync() => await _app.DisposeAsync();

    [Test]
    public async Task A_shoe_has_the_distance_of_its_runs_their_number_and_the_last_of_them_and_retired_ones_come_last()
    {
        var shoes = await GetShoesAsync();

        shoes.ShouldBe(
            [
                new ShoeResponse(_pegasus, "Nike Pegasus 41", 5081.2 + 4513.7 + 6000, false, false, 3, new DateTime(2026, 10, 6, 20, 35, 26)),
                new ShoeResponse(_adizero, "Adidas Adizero SL2", 42582.8 + 12105.4, false, false, 2, new DateTime(2026, 9, 27, 9, 47, 0)),
                new ShoeResponse(_novablast, "Asics Novablast 4", 0, true, false, 0, null),
            ]);
    }

    [Test]
    public async Task A_shoes_recent_distance_counts_its_runs_of_the_last_five_weeks_today_included()
    {
        // Sunday 25 Oct: the five weeks start on Monday 21 Sep, the day of the Wienerwald trail.
        _app.Clock.SetUtcNow(new DateTimeOffset(2026, 10, 25, 18, 0, 0, TimeSpan.Zero));
        var lastDayIn = (await _browser.GetFromJsonAsync<List<ShoeRecentDistance>>("/api/shoes"))!;
        _app.Clock.SetUtcNow(new DateTimeOffset(2026, 10, 26, 18, 0, 0, TimeSpan.Zero));
        var dayAfter = (await _browser.GetFromJsonAsync<List<ShoeRecentDistance>>("/api/shoes"))!;

        lastDayIn.Single(s => s.Name == "Adidas Adizero SL2").RecentDistance.ShouldBe(42582.8 + 12105.4, 0.01);
        dayAfter.Single(s => s.Name == "Adidas Adizero SL2").RecentDistance.ShouldBe(42582.8, 0.01);
        dayAfter.Single(s => s.Name == "Nike Pegasus 41").RecentDistance.ShouldBe(5081.2 + 4513.7 + 6000, 0.01);
        dayAfter.Single(s => s.Name == "Asics Novablast 4").RecentDistance.ShouldBe(0);
    }

    [Test]
    public async Task A_new_shoe_needs_a_name()
    {
        var response = await _browser.PostAsJsonAsync("/api/shoes", new { name = "  " });

        response.StatusCode.ShouldBe(HttpStatusCode.BadRequest);
        (await response.Content.ReadFromJsonAsync<ValidationProblem>())!.Errors.Keys.ShouldBe(["name"]);
        (await GetShoesAsync()).Count.ShouldBe(3);
    }

    [Test]
    public async Task A_shoe_can_be_renamed_and_a_retired_one_worn_again()
    {
        var renamed = await _browser.PatchAsJsonAsync($"/api/shoes/{_novablast}", new { name = "Asics Novablast 5", retired = false });
        var unknown = await _browser.PatchAsJsonAsync("/api/shoes/no-such-shoe", new { retired = true });

        renamed.StatusCode.ShouldBe(HttpStatusCode.NoContent);
        unknown.StatusCode.ShouldBe(HttpStatusCode.NotFound);
        var shoe = (await GetShoesAsync()).Single(s => s.Id == _novablast);
        (shoe.Name, shoe.Retired).ShouldBe(("Asics Novablast 5", false));
    }

    [Test]
    public async Task A_retired_shoe_keeps_its_runs()
    {
        await _browser.PatchAsJsonAsync($"/api/shoes/{_pegasus}", new { retired = true });

        var shoes = await GetShoesAsync();
        var list = await _browser.ListRunsAsync();

        shoes.Select(s => s.Name).ShouldBe(["Adidas Adizero SL2", "Nike Pegasus 41", "Asics Novablast 4"]);
        (shoes[1].Retired, shoes[1].Runs).ShouldBe((true, 3));
        list.Items.Single(r => r.Name == "Evening Run").ShoeName.ShouldBe("Nike Pegasus 41");
    }

    [Test]
    public async Task Every_run_that_comes_in_is_logged_with_the_current_shoe()
    {
        (await SetCurrentShoeAsync(_adizero)).EnsureSuccessStatusCode();
        _app.Garmin.Activities.Add(MorningRun);

        await _app.SyncAgainAsync(_browser);

        var list = await _browser.ListRunsAsync();
        list.Items.Single(r => r.Name == "Morning Run").ShoeName.ShouldBe("Adidas Adizero SL2");
        // The Runs that were there keep theirs.
        list.Items.Single(r => r.Name == "Evening Run").ShoeName.ShouldBe("Nike Pegasus 41");
        (await GetShoesAsync()).Where(s => s.Current).Select(s => s.Name).ShouldBe(["Adidas Adizero SL2"]);
    }

    [Test]
    public async Task Without_a_current_shoe_a_run_comes_in_without_one()
    {
        (await SetCurrentShoeAsync(_adizero)).EnsureSuccessStatusCode();
        (await SetCurrentShoeAsync("")).EnsureSuccessStatusCode();
        _app.Garmin.Activities.Add(MorningRun);

        await _app.SyncAgainAsync(_browser);

        (await _browser.GetRunAsync(MorningRun.Id)).ShoeName.ShouldBeNull();
    }

    [Test]
    public async Task A_retired_or_unknown_shoe_cannot_be_the_current_one_and_retiring_the_current_one_leaves_none()
    {
        var retired = await SetCurrentShoeAsync(_novablast);
        var unknown = await SetCurrentShoeAsync("no-such-shoe");
        (await SetCurrentShoeAsync(_pegasus)).EnsureSuccessStatusCode();

        await _browser.PatchAsJsonAsync($"/api/shoes/{_pegasus}", new { retired = true });

        retired.StatusCode.ShouldBe(HttpStatusCode.BadRequest);
        unknown.StatusCode.ShouldBe(HttpStatusCode.BadRequest);
        (await retired.Content.ReadFromJsonAsync<ValidationProblem>())!.Errors.Keys.ShouldBe(["currentShoeId"]);
        (await GetShoesAsync()).ShouldNotContain(s => s.Current);
        (await _browser.GetFromJsonAsync<CurrentShoe>("/api/settings"))!.CurrentShoeId.ShouldBeNull();
    }

    [Test]
    public async Task A_run_can_be_moved_to_another_shoe_or_to_none_and_keeps_that_through_later_syncs()
    {
        await LogAsync(TestActivities.EveningRun.Id, _adizero);
        await LogAsync(TestActivities.LaufAmNachmittag.Id, null);
        var unknownShoe = await _browser.PutAsJsonAsync($"/api/runs/{TestActivities.EveningRun.Id}/shoe", new { shoeId = "no-such-shoe" });
        var unknownRun = await _browser.PutAsJsonAsync("/api/runs/12345/shoe", new { shoeId = _adizero });

        await _app.SyncAgainAsync(_browser);

        unknownShoe.StatusCode.ShouldBe(HttpStatusCode.BadRequest);
        unknownRun.StatusCode.ShouldBe(HttpStatusCode.NotFound);
        var eveningRun = await _browser.GetRunAsync(TestActivities.EveningRun.Id);
        (eveningRun.ShoeId, eveningRun.ShoeName).ShouldBe((_adizero, "Adidas Adizero SL2"));
        (await _browser.GetRunAsync(TestActivities.LaufAmNachmittag.Id)).ShoeName.ShouldBeNull();
        (await GetShoesAsync()).Single(s => s.Id == _pegasus).Runs.ShouldBe(1);
    }

    [Test]
    public async Task Runs_show_the_name_of_their_shoe()
    {
        var list = await _browser.ListRunsAsync();
        var marathon = await _browser.GetRunAsync(TestActivities.Finisher.Id);

        list.Items.Single(r => r.Name == "Evening Run").ShoeName.ShouldBe("Nike Pegasus 41");
        list.Items.Single(r => r.Name == "Wienerwald trail").ShoeName.ShouldBe("Adidas Adizero SL2");
        marathon.ShoeName.ShouldBe("Adidas Adizero SL2");
    }

    [Test]
    public async Task The_runs_of_a_shoe_are_the_ones_logged_with_it_newest_first()
    {
        var pegasus = await _browser.ListRunsAsync($"shoe={_pegasus}");
        var adizero = await _browser.ListRunsAsync($"shoe={_adizero}&sort=distance&direction=asc");
        var novablast = await _browser.ListRunsAsync($"shoe={_novablast}");

        pegasus.Items.Select(r => r.Name).ShouldBe(["Evening Run", "Lauf am Nachmittag", "Treadmill intervals"]);
        adizero.Items.Select(r => r.Name).ShouldBe(["Wienerwald trail", "Finisher."]);
        novablast.Items.ShouldBeEmpty();
    }

    [Test]
    public async Task A_shoes_export_holds_only_its_runs()
    {
        var runs = (await _browser.GetFromJsonAsync<List<ExportedRun>>($"/api/runs/export?shoe={_adizero}"))!;

        runs.ShouldBe([new ExportedRun("Finisher.", "Adidas Adizero SL2"), new ExportedRun("Wienerwald trail", "Adidas Adizero SL2")]);
    }

    /// <summary>Adds a Shoe and returns its id.</summary>
    private async Task<string> AddShoeAsync(string name)
    {
        var response = await _browser.PostAsJsonAsync("/api/shoes", new { name });
        response.StatusCode.ShouldBe(HttpStatusCode.Created);
        var shoe = (await response.Content.ReadFromJsonAsync<ShoeResponse>())!;
        shoe.ShouldBe(new ShoeResponse(shoe.Id, name, 0, false, false, 0, null));
        return shoe.Id;
    }

    /// <summary>Says which Shoe a Run was run in; none for no Shoe.</summary>
    private async Task LogAsync(long runId, string? shoeId) =>
        (await _browser.PutAsJsonAsync($"/api/runs/{runId}/shoe", new { shoeId })).StatusCode.ShouldBe(HttpStatusCode.NoContent);

    private Task<HttpResponseMessage> SetCurrentShoeAsync(string shoeId) =>
        _browser.PatchAsJsonAsync("/api/settings", new { currentShoeId = shoeId });

    private async Task<List<ShoeResponse>> GetShoesAsync() =>
        (await _browser.GetFromJsonAsync<List<ShoeResponse>>("/api/shoes"))!;

    private sealed record ShoeResponse(string Id, string Name, double Distance, bool Retired, bool Current, int Runs, DateTime? LastRun);

    private sealed record ShoeRecentDistance(string Name, double RecentDistance);

    private sealed record CurrentShoe(string? CurrentShoeId);

    /// <summary>A Run as /api/runs/export lists it.</summary>
    private sealed record ExportedRun(string Name, string? ShoeName);
}
