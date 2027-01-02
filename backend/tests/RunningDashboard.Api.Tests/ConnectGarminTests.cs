using System.Net;
using System.Net.Http.Json;
using RunningDashboard.Api.Tests.Harness;

namespace RunningDashboard.Api.Tests;

/// <summary>
/// The dashboard reads the Athlete's Activities with a Garmin API key, entered on the Settings page or set in the
/// backend's configuration. Garmin trades the key for an access token that lasts a day.
/// </summary>
public sealed class ConnectGarminTests
{
    private TestApp _app = new();

    [TearDown]
    public async Task TearDownAsync() => await _app.DisposeAsync();

    [Test]
    public async Task Before_a_key_is_entered_the_app_is_not_connected()
    {
        var browser = _app.CreateBrowser();

        (await browser.GetConnectionAsync()).ShouldBe(new ConnectionResponse(false, false, null));
    }

    [Test]
    public async Task Entering_the_key_connects_garmin_and_imports_the_runs()
    {
        _app.Garmin.Activities.AddRange(TestActivities.Recent);
        var browser = _app.CreateBrowser();

        var response = await TestApp.ConnectGarminAsync(browser);
        await TestApp.WaitForSyncAsync(browser);

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        (await response.Content.ReadFromJsonAsync<ConnectionResponse>()).ShouldBe(new ConnectionResponse(true, false, _app.Clock.GetUtcNow()));
        // Garmin says who the Athlete is with the Activities.
        (await browser.GetConnectionAsync()).ShouldBe(new ConnectionResponse(true, false, _app.Clock.GetUtcNow(), TestActivity.AthleteName));
        (await browser.ListRunsAsync()).Names.ShouldBe(["Evening Run", "Lauf am Nachmittag"]);
    }

    [Test]
    public async Task A_key_garmin_does_not_accept_is_refused_and_not_kept()
    {
        var browser = _app.CreateBrowser();

        var response = await TestApp.ConnectGarminAsync(browser, "not-the-key");

        response.StatusCode.ShouldBe(HttpStatusCode.BadRequest);
        (await response.Content.ReadFromJsonAsync<ValidationProblem>())!.Errors.Keys.ShouldBe(["apiKey"]);
        (await browser.GetConnectionAsync()).Connected.ShouldBeFalse();
    }

    [Test]
    public async Task A_key_that_cannot_be_checked_because_garmin_is_down_is_not_kept()
    {
        _app.Garmin.Respond(HttpMethod.Post, FakeGarmin.TokenPath, () => new HttpResponseMessage(HttpStatusCode.ServiceUnavailable));
        var browser = _app.CreateBrowser();

        var response = await TestApp.ConnectGarminAsync(browser);

        response.StatusCode.ShouldBe(HttpStatusCode.BadGateway);
        (await browser.GetConnectionAsync()).Connected.ShouldBeFalse();
    }

    [Test]
    public async Task An_empty_key_is_refused_without_asking_garmin()
    {
        var browser = _app.CreateBrowser();

        var response = await TestApp.ConnectGarminAsync(browser, "  ");

        response.StatusCode.ShouldBe(HttpStatusCode.BadRequest);
        _app.Garmin.Requests.ShouldBeEmpty();
    }

    [Test]
    public async Task The_key_in_configuration_connects_from_the_start_and_wins_over_one_entered_on_settings()
    {
        await _app.DisposeAsync();
        _app = new TestApp { GarminInConfiguration = true };
        _app.Garmin.Activities.AddRange(TestActivities.Recent);
        var browser = _app.CreateBrowser();

        await TestApp.WaitForSyncAsync(browser);

        (await browser.GetConnectionAsync()).ShouldBe(new ConnectionResponse(true, true, null, TestActivity.AthleteName));
        (await browser.ListRunsAsync()).Names.ShouldBe(["Evening Run", "Lauf am Nachmittag"]);
    }

    [Test]
    public async Task The_key_is_traded_once_for_an_access_token_that_every_request_carries()
    {
        _app.Garmin.Activities.AddRange(TestActivities.Recent);
        var browser = _app.CreateBrowser();
        await TestApp.ConnectGarminAsync(browser);
        await TestApp.WaitForSyncAsync(browser);
        var checkingTheKey = _app.Garmin.Requests[0];

        await _app.SyncAgainAsync(browser);

        checkingTheKey.Uri.AbsolutePath.ShouldBe(FakeGarmin.TokenPath);
        checkingTheKey.Authorization.ShouldBe($"ApiKey {FakeGarmin.ApiKey}");
        var others = _app.Garmin.Requests.Skip(1).ToList();
        others.ShouldNotBeEmpty();
        others.ShouldAllBe(r => r.Method == HttpMethod.Get && r.Authorization == "Bearer access-token-1");
    }

    [Test]
    public async Task An_access_token_that_ran_out_is_replaced_and_the_sync_carries_on()
    {
        var browser = await _app.ConnectWithActivitiesAsync(TestActivities.Recent);
        _app.Garmin.ExpireTokens();
        _app.Garmin.Activities.Add(new TestActivity(1, "Morning Run", new DateTime(2026, 10, 9, 7, 30, 0), 8000, 3300));

        var synced = await _app.SyncAgainAsync(browser);

        synced.LastError.ShouldBeNull();
        synced.ReconnectRequired.ShouldBeFalse();
        (await browser.ListRunsAsync()).Names.ShouldContain("Morning Run");
    }

    [Test]
    public async Task A_key_deleted_on_garmin_makes_the_sync_status_ask_for_a_new_one()
    {
        var browser = await _app.ConnectWithActivitiesAsync(TestActivities.Recent);
        _app.Garmin.Key = null;

        _app.Clock.Advance(TimeSpan.FromHours(1));
        await browser.PostAsync("/api/sync", null);
        var status = await TestApp.WaitForStatusAsync(browser, s => !s.Running && s.LastError is not null);

        status.ReconnectRequired.ShouldBeTrue();
        status.LastError.ShouldNotBeNull().ShouldContain("API key");
        (await browser.ListRunsAsync()).Names.ShouldBe(["Evening Run", "Lauf am Nachmittag"]);
    }

    [Test]
    public async Task Entering_a_new_key_syncs_again_and_keeps_the_runs()
    {
        var browser = await _app.ConnectWithActivitiesAsync(TestActivities.Recent);
        _app.Garmin.Key = "the-new-key";
        _app.Clock.Advance(TimeSpan.FromHours(1));
        await browser.PostAsync("/api/sync", null);
        var broken = await TestApp.WaitForStatusAsync(browser, s => !s.Running && s.ReconnectRequired);
        _app.Garmin.Activities.Add(new TestActivity(1, "Morning Run", new DateTime(2026, 10, 9, 7, 30, 0), 8000, 3300));

        _app.Clock.Advance(TimeSpan.FromHours(1));
        await TestApp.ConnectGarminAsync(browser, "the-new-key");
        var synced = await TestApp.WaitForSyncAsync(browser, finishedAfter: broken.LastSyncedAt);

        synced.ReconnectRequired.ShouldBeFalse();
        synced.LastError.ShouldBeNull();
        (await browser.ListRunsAsync()).Names.ShouldBe(["Morning Run", "Evening Run", "Lauf am Nachmittag"]);
    }

    [Test]
    public async Task When_garmin_has_too_many_requests_the_sync_waits_as_long_as_garmin_says_and_carries_on()
    {
        _app.Garmin.Activities.AddRange(TestActivities.Recent);
        _app.Garmin.Respond(HttpMethod.Get, FakeGarmin.ActivitiesPath, () =>
        {
            var tooMany = new HttpResponseMessage(HttpStatusCode.TooManyRequests);
            tooMany.Headers.RetryAfter = new(TimeSpan.FromSeconds(30));
            return tooMany;
        });
        var browser = _app.CreateBrowser();
        await TestApp.ConnectGarminAsync(browser);

        var paused = await TestApp.WaitForStatusAsync(browser, s => s.PausedUntil is not null);
        _app.Clock.Advance(TimeSpan.FromSeconds(30));
        var synced = await TestApp.WaitForSyncAsync(browser);

        paused.Running.ShouldBeTrue();
        paused.PausedUntil.ShouldBe(_app.Clock.GetUtcNow());
        synced.LastError.ShouldBeNull();
        synced.PausedUntil.ShouldBeNull();
        (await browser.ListRunsAsync()).Names.ShouldBe(["Evening Run", "Lauf am Nachmittag"]);
    }
}
