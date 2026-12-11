using System.Net;
using System.Net.Http.Json;
using RunningDashboard.Api.Tests.Harness;

namespace RunningDashboard.Api.Tests;

/// <summary>
/// The Athlete's settings: the Language (en or de), the Distance Unit (km or mi), the Shoes' Maximum Distance, the Theme and which goals the
/// Overview shows. Each is changed on its own, leaving the others as they are.
/// </summary>
public sealed class SettingsTests
{
    private readonly TestApp _app = new();
    private HttpClient _browser = null!;

    [SetUp]
    public void SetUp()
    {
        _browser = _app.CreateBrowser();
    }

    [TearDown]
    public async Task TearDownAsync() => await _app.DisposeAsync();

    [Test]
    public async Task Distances_are_in_kilometres_shoes_last_700_km_and_the_theme_is_blue_until_the_athlete_chooses_otherwise()
    {
        (await GetSettingsAsync()).ShouldBe(new SettingsResponse("km", 700_000, "blue"));
    }

    [Test]
    public async Task Miles_once_chosen_stay_chosen_after_a_restart()
    {
        var response = await ChangeAsync(new { distanceUnit = "mi" });

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        (await response.Content.ReadFromJsonAsync<SettingsResponse>()).ShouldBe(new SettingsResponse("mi", 700_000, "blue"));
        await using var restarted = new TestApp(_app.DatabasePath);
        (await restarted.CreateBrowser().GetFromJsonAsync<SettingsResponse>("/api/settings")).ShouldBe(new SettingsResponse("mi", 700_000, "blue"));
    }

    [Test]
    public async Task Choosing_again_replaces_the_unit()
    {
        await ChangeAsync(new { distanceUnit = "mi" });
        await ChangeAsync(new { distanceUnit = "km" });

        (await GetSettingsAsync()).DistanceUnit.ShouldBe("km");
    }

    [Test]
    public async Task The_maximum_distance_and_the_unit_are_each_changed_without_touching_the_other()
    {
        await ChangeAsync(new { distanceUnit = "mi" });
        var response = await ChangeAsync(new { shoeMaximumDistance = 804_672.0 });

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        (await GetSettingsAsync()).ShouldBe(new SettingsResponse("mi", 804_672, "blue"));
        await ChangeAsync(new { distanceUnit = "km" });
        (await GetSettingsAsync()).ShouldBe(new SettingsResponse("km", 804_672, "blue"));
    }

    [TestCase("")]
    [TestCase("miles")]
    [TestCase("KM")]
    public async Task A_unit_other_than_km_or_mi_is_rejected(string unit)
    {
        await ChangeAsync(new { distanceUnit = "mi" });

        var response = await ChangeAsync(new { distanceUnit = unit });

        response.StatusCode.ShouldBe(HttpStatusCode.BadRequest);
        var problem = await response.Content.ReadFromJsonAsync<ValidationProblem>();
        problem!.Errors["distanceUnit"].ShouldBe(["The Distance Unit is km or mi."]);
        (await GetSettingsAsync()).DistanceUnit.ShouldBe("mi");
    }

    [TestCase(0.0)]
    [TestCase(-5000.0)]
    [TestCase(5_000_001.0)]
    public async Task A_maximum_distance_that_is_not_a_sensible_distance_is_rejected(double distance)
    {
        var response = await ChangeAsync(new { shoeMaximumDistance = distance });

        response.StatusCode.ShouldBe(HttpStatusCode.BadRequest);
        var problem = await response.Content.ReadFromJsonAsync<ValidationProblem>();
        problem!.Errors["shoeMaximumDistance"].ShouldBe(["The Maximum Distance is a positive number of metres, at most 5000 km."]);
        (await GetSettingsAsync()).ShoeMaximumDistance.ShouldBe(700_000);
    }

    [Test]
    public async Task A_theme_once_picked_stays_picked_after_a_restart_without_touching_the_other_settings()
    {
        await ChangeAsync(new { distanceUnit = "mi" });
        var response = await ChangeAsync(new { theme = "orange" });

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        (await GetSettingsAsync()).ShouldBe(new SettingsResponse("mi", 700_000, "orange"));
        await using var restarted = new TestApp(_app.DatabasePath);
        (await restarted.CreateBrowser().GetFromJsonAsync<SettingsResponse>("/api/settings")).ShouldBe(new SettingsResponse("mi", 700_000, "orange"));
    }

    [TestCase("")]
    [TestCase("yellow")]
    [TestCase("Orange")]
    public async Task A_theme_that_is_not_one_of_the_seven_is_rejected(string theme)
    {
        var response = await ChangeAsync(new { theme });

        response.StatusCode.ShouldBe(HttpStatusCode.BadRequest);
        var problem = await response.Content.ReadFromJsonAsync<ValidationProblem>();
        problem!.Errors["theme"].ShouldBe(["The Theme is blue, teal, green, orange, red, pink or purple."]);
        (await GetSettingsAsync()).Theme.ShouldBe("blue");
    }

    [TestCase("teal")]
    [TestCase("green")]
    [TestCase("red")]
    [TestCase("pink")]
    public async Task Each_of_the_newer_themes_can_be_picked(string theme)
    {
        (await ChangeAsync(new { theme })).StatusCode.ShouldBe(HttpStatusCode.OK);

        (await GetSettingsAsync()).Theme.ShouldBe(theme);
    }

    [Test]
    public async Task Nothing_is_changed_when_one_of_two_changes_is_rejected()
    {
        var response = await ChangeAsync(new { distanceUnit = "mi", shoeMaximumDistance = 0.0 });

        response.StatusCode.ShouldBe(HttpStatusCode.BadRequest);
        (await GetSettingsAsync()).ShouldBe(new SettingsResponse("km", 700_000, "blue"));
    }

    [Test]
    public async Task Both_goals_are_shown_until_the_athlete_hides_one()
    {
        (await GetGoalSettingsAsync()).ShouldBe(new GoalSettingsResponse(true, true));
    }

    [Test]
    public async Task Each_goal_is_hidden_on_its_own_and_stays_hidden_after_a_restart()
    {
        var response = await ChangeAsync(new { showWeeklyTimeGoal = false });

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        (await response.Content.ReadFromJsonAsync<GoalSettingsResponse>()).ShouldBe(new GoalSettingsResponse(true, false));
        await ChangeAsync(new { showYearlyGoal = false });
        await ChangeAsync(new { showWeeklyTimeGoal = true });
        await using var restarted = new TestApp(_app.DatabasePath);
        (await restarted.CreateBrowser().GetFromJsonAsync<GoalSettingsResponse>("/api/settings")).ShouldBe(new GoalSettingsResponse(false, true));
    }

    [Test]
    public async Task A_hidden_goal_is_kept()
    {
        await _browser.PutAsJsonAsync("/api/weekly-time-goal", new { time = 7 * 3600 });

        await ChangeAsync(new { showWeeklyTimeGoal = false });

        (await _browser.GetOverviewAsync()).WeeklyTimeGoal.ShouldNotBeNull();
    }

    [Test]
    public async Task The_dashboard_is_in_english_until_the_athlete_picks_german_which_stays_picked_after_a_restart()
    {
        (await GetLanguageAsync(_browser)).ShouldBe("en");

        var response = await ChangeAsync(new { language = "de" });

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        await using var restarted = new TestApp(_app.DatabasePath);
        (await GetLanguageAsync(restarted.CreateBrowser())).ShouldBe("de");
        (await GetSettingsAsync()).ShouldBe(new SettingsResponse("km", 700_000, "blue"));
    }

    [TestCase("")]
    [TestCase("fr")]
    [TestCase("DE")]
    public async Task A_language_other_than_en_or_de_is_rejected(string language)
    {
        var response = await ChangeAsync(new { language });

        response.StatusCode.ShouldBe(HttpStatusCode.BadRequest);
        var problem = await response.Content.ReadFromJsonAsync<ValidationProblem>();
        problem!.Errors["language"].ShouldBe(["The Language is en or de."]);
        (await GetLanguageAsync(_browser)).ShouldBe("en");
    }

    private static async Task<string> GetLanguageAsync(HttpClient browser) =>
        (await browser.GetFromJsonAsync<LanguageResponse>("/api/settings"))!.Language;

    private sealed record LanguageResponse(string Language);

    private Task<HttpResponseMessage> ChangeAsync(object changes) => _browser.PatchAsJsonAsync("/api/settings", changes);

    private async Task<SettingsResponse> GetSettingsAsync() =>
        (await _browser.GetFromJsonAsync<SettingsResponse>("/api/settings"))!;

    /// <param name="ShoeMaximumDistance">Metres.</param>
    private sealed record SettingsResponse(string DistanceUnit, double ShoeMaximumDistance, string Theme);

    private async Task<GoalSettingsResponse> GetGoalSettingsAsync() =>
        (await _browser.GetFromJsonAsync<GoalSettingsResponse>("/api/settings"))!;

    private sealed record GoalSettingsResponse(bool ShowYearlyGoal, bool ShowWeeklyTimeGoal);
}
