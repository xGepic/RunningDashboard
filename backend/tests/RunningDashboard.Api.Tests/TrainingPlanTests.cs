using System.Net;
using System.Net.Http.Json;
using RunningDashboard.Api.Tests.Harness;
using static RunningDashboard.Api.Tests.Harness.TestRaces;

namespace RunningDashboard.Api.Tests;

/// <summary>
/// A Goal Race's Training Plan: Phases of weeks with a Plan Day for every day, saved whole. The second marathon is on
/// Sun 23 May 2027, so its Race Week starts Mon 17 May; on its own it has a 10-week block.
/// </summary>
public sealed class TrainingPlanTests
{
    /// <summary>The second marathon with a 10-week block of its own, which the Training Plan's length replaces.</summary>
    private static readonly GoalRaceRequest SecondMarathon = TestRaces.SecondMarathon with { TrainingBlockWeeks = 10 };

    /// <summary>Three weeks from Mon 3 May 2027: two of "Base" with Long Runs of 9 and 12 km, then the Race Week as "Taper".</summary>
    private static readonly PlanRequest BaseAndTaper = new(
        [new PhaseRequest("Base", "Almost everything easy.", [Week(9000), Week(12000)]), new PhaseRequest("Taper", null, [Week(Marathon, "race")])]);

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
    public async Task A_plan_is_saved_whole_with_its_weeks_counted_back_from_the_race_week()
    {
        var race = await _browser.CreateGoalRaceAsync(SecondMarathon);

        var saved = await PutPlanAsync(race, BaseAndTaper);
        var plan = await GetPlanAsync(race);
        var listed = (await _browser.ListGoalRacesAsync()).ShouldHaveSingleItem();

        plan.Phases.Select(p => (p.Name, p.Note, p.Weeks.Count)).ShouldBe([("Base", "Almost everything easy.", 2), ("Taper", null, 1)]);
        Weeks(plan).Select(w => (w.Number, w.Start, w.End, w.PlannedDistance)).ShouldBe(
        [
            (1, new DateOnly(2027, 5, 3), new DateOnly(2027, 5, 9), 14000),
            (2, new DateOnly(2027, 5, 10), new DateOnly(2027, 5, 16), 17000),
            (3, new DateOnly(2027, 5, 17), new DateOnly(2027, 5, 23), 5000 + Marathon),
        ]);
        Weeks(plan)[0].Days.ShouldBe(Week(9000).Days);
        Weeks(saved).Select(w => w.Start).ShouldBe(Weeks(plan).Select(w => w.Start));
        // The plan's 3 weeks are the Training Block now, in place of the 10 weeks the race was entered with.
        (listed.TrainingBlockStart, listed.TrainingPlanLength, listed.TrainingBlockWeeks).ShouldBe((new DateOnly(2027, 5, 3), 3, 3));
    }

    [Test]
    public async Task A_week_shows_the_distance_run_in_it_once_it_has_begun()
    {
        var browser = await _app.ConnectWithActivitiesAsync(
            Run(1, "Before the block", new DateTime(2027, 5, 2, 9, 0, 0), 7000),
            Run(2, "Tuesday easy", new DateTime(2027, 5, 4, 18, 0, 0), 5000),
            Run(3, "Sunday long run", new DateTime(2027, 5, 9, 8, 0, 0), 9500),
            Run(4, "Tuesday easy", new DateTime(2027, 5, 11, 18, 0, 0), 5200));
        var race = await browser.CreateGoalRaceAsync(SecondMarathon);
        _browser = browser;
        await PutPlanAsync(race, BaseAndTaper);
        _app.Clock.SetUtcNow(new DateTimeOffset(2027, 5, 12, 12, 0, 0, TimeSpan.Zero));

        var weeks = Weeks(await GetPlanAsync(race));

        weeks.Select(w => (w.Status, w.ActualDistance)).ShouldBe([("past", 14500), ("current", 5200), ("future", null)]);
    }

    [Test]
    public async Task A_rest_day_is_done_once_it_is_over_without_a_run_a_ride_or_a_swim()
    {
        var browser = await _app.ConnectWithActivitiesAsync(
            Run(1, "On Wednesday's rest day", new DateTime(2027, 5, 5, 18, 0, 0), 5000),
            Run(2, "A Ride on Thursday's", new DateTime(2027, 5, 6, 18, 0, 0), 20000) with { SportType = "Ride" });
        var race = await browser.CreateGoalRaceAsync(SecondMarathon);
        _browser = browser;
        await PutPlanAsync(race, BaseAndTaper);
        // Sun 9 May, the last day of the plan's first week.
        _app.Clock.SetUtcNow(new DateTimeOffset(2027, 5, 9, 12, 0, 0, TimeSpan.Zero));

        var weeks = Weeks(await GetPlanAsync(race));

        // Monday and Saturday were rested; Tuesday's Run and Sunday's Long Run were not run, and Friday's swim is never done.
        weeks[0].Days.Select(d => d.Done).ShouldBe([true, false, false, false, false, true, false]);
        // No rest day to come is done yet.
        weeks[1].Days.ShouldAllBe(d => !d.Done);
    }

    [Test]
    public async Task A_day_with_a_run_planned_is_done_once_a_run_was_on_it_and_has_its_longest_run()
    {
        var browser = await _app.ConnectWithActivitiesAsync(
            Run(1, "Tuesday, as planned but shorter", new DateTime(2027, 5, 4, 18, 0, 0), 3000),
            Run(4, "Tuesday evening, longer", new DateTime(2027, 5, 4, 20, 0, 0), 6000),
            Run(2, "On a rest day", new DateTime(2027, 5, 5, 18, 0, 0), 5000),
            Run(3, "On the swimming day", new DateTime(2027, 5, 7, 18, 0, 0), 5000));
        var race = await browser.CreateGoalRaceAsync(SecondMarathon);
        _browser = browser;
        await PutPlanAsync(race, BaseAndTaper);

        var weeks = Weeks(await GetPlanAsync(race));

        // Tuesday's 5 km easy is done, by the longer of its two Runs; Sunday's Long Run had no Run, and a Run on a rest or swimming day is not its Run.
        weeks[0].Days.Select(d => d.RunId).ShouldBe([null, 4, null, null, null, null, null]);
        weeks[0].Days[1].Done.ShouldBeTrue();
        (weeks[0].Days[1].RunName, weeks[0].Days[1].RunDistance).ShouldBe(("Tuesday evening, longer", 6000));
        weeks[1].Days.ShouldAllBe(d => d.RunId == null);
    }

    [Test]
    public async Task Changing_a_day_saves_the_plan_again_and_moving_the_race_moves_its_weeks()
    {
        var race = await _browser.CreateGoalRaceAsync(SecondMarathon);
        await PutPlanAsync(race, BaseAndTaper);

        var changed = BaseAndTaper with
        {
            Phases = [BaseAndTaper.Phases[0] with { Weeks = [Week(9000), Week(16000)] }, BaseAndTaper.Phases[1]],
        };
        await PutPlanAsync(race, changed);
        var moved = await _browser.PutAsJsonAsync($"/api/goal-races/{race.Id}", SecondMarathon with { Date = new DateOnly(2027, 5, 30) });
        var weeks = Weeks(await GetPlanAsync(race));

        moved.StatusCode.ShouldBe(HttpStatusCode.OK);
        weeks.Select(w => (w.Start, w.PlannedDistance)).ShouldBe(
            [(new DateOnly(2027, 5, 10), 14000), (new DateOnly(2027, 5, 17), 21000), (new DateOnly(2027, 5, 24), 5000 + Marathon)]);
    }

    [TestCase("no Phases", "phases")]
    [TestCase("a Phase without weeks", "phases[0].weeks")]
    [TestCase("a Phase without a name", "phases[0].name")]
    [TestCase("a week of six days", "phases[0].weeks[0].days")]
    [TestCase("an unknown kind of day", "phases[0].weeks[0].days[1].kind")]
    [TestCase("a distance on a rest day", "phases[0].weeks[0].days[0].distance")]
    [TestCase("a negative distance", "phases[0].weeks[0].days[1].distance")]
    public async Task A_plan_that_is_not_whole_is_rejected(string what, string field)
    {
        var race = await _browser.CreateGoalRaceAsync(SecondMarathon);
        var days = Week(9000).Days;
        PlanRequest With(params PlanDay[] week) => new([new PhaseRequest("Base", null, [new WeekRequest([.. week])])]);
        var plan = what switch
        {
            "no Phases" => new PlanRequest([]),
            "a Phase without weeks" => new PlanRequest([new PhaseRequest("Base", null, [])]),
            "a Phase without a name" => new PlanRequest([new PhaseRequest(" ", null, [Week(9000)])]),
            "a week of six days" => With([.. days.Take(6)]),
            "an unknown kind of day" => With([days[0], days[1] with { Kind = "tempo" }, .. days.Skip(2)]),
            "a distance on a rest day" => With([days[0] with { Distance = 3000 }, .. days.Skip(1)]),
            _ => With([days[0], days[1] with { Distance = -5000 }, .. days.Skip(2)]),
        };

        var response = await _browser.PutAsJsonAsync(PlanPath(race), plan);
        var problem = await response.Content.ReadFromJsonAsync<ValidationProblem>();

        response.StatusCode.ShouldBe(HttpStatusCode.BadRequest);
        problem!.Errors.Keys.ShouldBe([field]);
        (await _browser.GetAsync(PlanPath(race))).StatusCode.ShouldBe(HttpStatusCode.NotFound);
    }

    [Test]
    public async Task A_plan_whose_block_would_overlap_another_goal_races_is_rejected()
    {
        await _browser.CreateGoalRaceAsync(FirstMarathon);
        // Sun 3 Jan 2027: 4 weeks from Mon 7 Dec 2026 are fine, 20 weeks from Mon 17 Aug 2026 overlap the first marathon.
        var race = await _browser.CreateGoalRaceAsync(new GoalRaceRequest("New Year half", new DateOnly(2027, 1, 3), 21097.5, null, 4));

        var response = await _browser.PutAsJsonAsync(PlanPath(race), new PlanRequest([new PhaseRequest("Base", null, [.. Enumerable.Repeat(Week(9000), 20)])]));
        var problem = await response.Content.ReadFromJsonAsync<ValidationProblem>();

        response.StatusCode.ShouldBe(HttpStatusCode.BadRequest);
        problem!.Errors["phases"].ShouldHaveSingleItem().ShouldBe(
            "The Training Block (17 Aug 2026 – 3 Jan 2027) overlaps the one of Vienna Marathon (22 Jun – 27 Sep 2026).");
    }

    [Test]
    public async Task Another_goal_race_inside_a_planned_block_is_rejected_and_the_block_stays_as_long_as_the_plan()
    {
        var second = await _browser.CreateGoalRaceAsync(SecondMarathon);
        await PutPlanAsync(second, new PlanRequest([new PhaseRequest("Base", null, [.. Enumerable.Repeat(Week(9000), 16)])]));

        // Sun 14 Feb 2027, 2 weeks: clear of the 10 weeks the race was entered with (from Mon 15 Mar), inside the plan's 16 (from Mon 1 Feb).
        var tuneUp = await _browser.PostAsJsonAsync("/api/goal-races", new GoalRaceRequest("Tune-up 10K", new DateOnly(2027, 2, 14), 10000, null, 2));
        // Lengthening the planned race's block changes nothing while it has a plan.
        var edited = await _browser.PutAsJsonAsync($"/api/goal-races/{second.Id}", SecondMarathon with { TrainingBlockWeeks = 30 });

        tuneUp.StatusCode.ShouldBe(HttpStatusCode.BadRequest);
        edited.StatusCode.ShouldBe(HttpStatusCode.OK);
        (await _browser.ListGoalRacesAsync()).ShouldHaveSingleItem().TrainingBlockWeeks.ShouldBe(16);
    }

    [Test]
    public async Task Deleting_the_plan_leaves_the_race_the_block_length_the_plan_gave_it()
    {
        var race = await _browser.CreateGoalRaceAsync(SecondMarathon);
        await PutPlanAsync(race, BaseAndTaper);

        var deleted = await _browser.DeleteAsync(PlanPath(race));
        var again = await _browser.DeleteAsync(PlanPath(race));
        var listed = (await _browser.ListGoalRacesAsync()).ShouldHaveSingleItem();

        deleted.StatusCode.ShouldBe(HttpStatusCode.NoContent);
        again.StatusCode.ShouldBe(HttpStatusCode.NotFound);
        (await _browser.GetAsync(PlanPath(race))).StatusCode.ShouldBe(HttpStatusCode.NotFound);
        // Still the plan's 3 weeks from Mon 3 May 2027, not the 10 the race was entered with.
        (listed.TrainingBlockStart, listed.TrainingPlanLength, listed.TrainingBlockWeeks).ShouldBe((new DateOnly(2027, 5, 3), null, 3));
    }

    [Test]
    public async Task Deleting_a_goal_race_deletes_its_plan()
    {
        var race = await _browser.CreateGoalRaceAsync(SecondMarathon);
        await PutPlanAsync(race, BaseAndTaper);

        var deleted = await _browser.DeleteAsync($"/api/goal-races/{race.Id}");
        var again = await _browser.CreateGoalRaceAsync(SecondMarathon);

        deleted.StatusCode.ShouldBe(HttpStatusCode.NoContent);
        (await _browser.GetAsync(PlanPath(again))).StatusCode.ShouldBe(HttpStatusCode.NotFound);
    }

    [Test]
    public async Task A_goal_race_without_a_plan_or_an_unknown_one_has_none_to_show()
    {
        var race = await _browser.CreateGoalRaceAsync(SecondMarathon);

        (await _browser.GetAsync(PlanPath(race))).StatusCode.ShouldBe(HttpStatusCode.NotFound);
        (await _browser.PutAsJsonAsync("/api/goal-races/999/training-plan", BaseAndTaper)).StatusCode.ShouldBe(HttpStatusCode.NotFound);
    }

    private static string PlanPath(GoalRaceResponse race) => $"/api/goal-races/{race.Id}/training-plan";

    private async Task<PlanResponse> PutPlanAsync(GoalRaceResponse race, PlanRequest plan)
    {
        var response = await _browser.PutAsJsonAsync(PlanPath(race), plan);
        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        return (await response.Content.ReadFromJsonAsync<PlanResponse>())!;
    }

    private async Task<PlanResponse> GetPlanAsync(GoalRaceResponse race) =>
        (await _browser.GetFromJsonAsync<PlanResponse>(PlanPath(race)))!;

    /// <summary>The plan's weeks across its Phases, first to last.</summary>
    private static List<WeekResponse> Weeks(PlanResponse plan) => [.. plan.Phases.SelectMany(p => p.Weeks)];

    /// <summary>A week with 5 km easy on Tuesday, a swim on Friday and <paramref name="sunday"/> metres on Sunday.</summary>
    private static WeekRequest Week(double sunday, string sundayKind = "long") => new(
    [
        new PlanDay("rest", "Rest", null, null),
        new PlanDay("easy", "5 km easy", "+ 4 strides", 5000),
        new PlanDay("rest", null, null, null),
        new PlanDay("rest", null, null, null),
        new PlanDay("swim", "Swim", "30–45 min", null),
        new PlanDay("rest", null, null, null),
        new PlanDay(sundayKind, "Long Run", null, sunday),
    ]);

    /// <summary>A Run in Vienna in summer time, at an easy 6:00 /km.</summary>
    private static TestActivity Run(long id, string name, DateTime startLocal, double distance) =>
        new(id, name, startLocal, distance, (int)(distance * 0.36), UtcOffsetHours: 2);

    // The JSON of /api/goal-races/{id}/training-plan, as the tests write and read it.

    private sealed record PlanRequest(List<PhaseRequest> Phases);

    private sealed record PhaseRequest(string Name, string? Note, List<WeekRequest> Weeks);

    private sealed record WeekRequest(List<PlanDay> Days);

    /// <param name="Distance">Metres.</param>
    /// <param name="RunId">Only in what is read.</param>
    /// <param name="Done">Only in what is read.</param>
    private sealed record PlanDay(string Kind, string? Title, string? Note, double? Distance, long? RunId = null, string? RunName = null, double? RunDistance = null, bool Done = false);

    private sealed record PlanResponse(int GoalRaceId, List<PhaseResponse> Phases);

    private sealed record PhaseResponse(string Name, string? Note, List<WeekResponse> Weeks);

    /// <param name="Status">"past", "current" or "future".</param>
    /// <param name="ActualDistance">None for a future week.</param>
    private sealed record WeekResponse(int Number, DateOnly Start, DateOnly End, string Status, double PlannedDistance, double? ActualDistance, List<PlanDay> Days);
}
