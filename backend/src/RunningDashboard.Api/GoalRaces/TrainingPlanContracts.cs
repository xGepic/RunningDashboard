using RunningDashboard.Api.Persistence;
using RunningDashboard.Api.Training;

namespace RunningDashboard.Api.GoalRaces;

/// <summary>A whole Training Plan, as the page saves it after every change and as a plan file has it.</summary>
/// <param name="Phases">First to last, at least one.</param>
internal sealed record TrainingPlanRequest(List<PaceZoneRequest?>? PaceZones, List<PhaseRequest?>? Phases)
{
    /// <summary>Two years, as a Training Block.</summary>
    private const int MaxWeeks = 104;

    /// <summary>Pace Zones, and Phases.</summary>
    private const int MaxRows = 20;

    private const int MaxNameLength = 100;

    private const int MaxNoteLength = 300;

    /// <summary>1,000 km: beyond any Run.</summary>
    private const double MaxDistance = 1_000_000;

    /// <summary>Errors keyed by field, e.g. "phases[0].weeks[1].days[6].distance"; empty if the plan can be saved.</summary>
    public Dictionary<string, string[]> Validate()
    {
        var errors = new Dictionary<string, string[]>();
        var zones = PaceZones ?? [];
        var phases = Phases ?? [];

        if (zones.Count > MaxRows)
            errors["paceZones"] = [$"A Training Plan has at most {MaxRows} Pace Zones."];
        foreach (var (i, zone) in zones.Index())
        {
            if (string.IsNullOrWhiteSpace(zone?.Name))
                errors[$"paceZones[{i}].name"] = ["Give the Pace Zone a name."];
            TooLong(errors, $"paceZones[{i}].name", zone?.Name, MaxNameLength);
            TooLong(errors, $"paceZones[{i}].pace", zone?.Pace, MaxNameLength);
            TooLong(errors, $"paceZones[{i}].feel", zone?.Feel, MaxNoteLength);
        }

        if (phases.Count is 0 or > MaxRows)
            errors["phases"] = [$"A Training Plan has 1 to {MaxRows} Phases."];
        else if (phases.Sum(p => p?.Weeks?.Count ?? 0) > MaxWeeks)
            errors["phases"] = [$"A Training Plan is at most {MaxWeeks} weeks long."];
        foreach (var (p, phase) in phases.Index())
        {
            if (string.IsNullOrWhiteSpace(phase?.Name))
                errors[$"phases[{p}].name"] = ["Give the Phase a name."];
            TooLong(errors, $"phases[{p}].name", phase?.Name, MaxNameLength);
            TooLong(errors, $"phases[{p}].note", phase?.Note, MaxNoteLength);
            if (phase?.Weeks is not { Count: > 0 } weeks)
            {
                errors[$"phases[{p}].weeks"] = ["A Phase has at least one week."];
                continue;
            }

            foreach (var (w, week) in weeks.Index())
            {
                if (week?.Days is not { Count: 7 } days)
                {
                    errors[$"phases[{p}].weeks[{w}].days"] = ["A week has seven days, Monday to Sunday."];
                    continue;
                }

                foreach (var (d, day) in days.Index())
                {
                    var field = $"phases[{p}].weeks[{w}].days[{d}]";
                    var kind = ApiNames.Parse<DayKind>(day?.Kind);
                    if (kind is null)
                        errors[$"{field}.kind"] = ["A day is \"rest\", \"easy\", \"quality\", \"long\", \"swim\" or \"race\"."];
                    TooLong(errors, $"{field}.title", day?.Title, MaxNameLength);
                    TooLong(errors, $"{field}.note", day?.Note, MaxNoteLength);
                    if (day?.Distance is { } distance && (distance is not (> 0 and <= MaxDistance) || kind is DayKind.Rest or DayKind.Swim))
                        errors[$"{field}.distance"] = ["The distance is a positive number of metres, and only for a day with a Run."];
                }
            }
        }

        return errors;
    }

    /// <summary>The plan of a request that passed <see cref="Validate"/>.</summary>
    public TrainingPlan ToPlan() => new(
        [.. (PaceZones ?? []).Select(z => new PaceZone(z!.Name!.Trim(), Clean(z.Pace), Clean(z.Feel)))],
        [.. Phases!.Select(p => new Phase(
            p!.Name!.Trim(),
            Clean(p.Note),
            [.. p.Weeks!.Select(w => new PlanWeek(
                [.. w!.Days!.Select(d => new PlanDay(ApiNames.Parse<DayKind>(d!.Kind)!.Value, Clean(d.Title), Clean(d.Note), d.Distance))]))]))]);

    private static void TooLong(Dictionary<string, string[]> errors, string field, string? text, int maxLength)
    {
        if (text?.Trim().Length > maxLength)
            errors[field] = [$"At most {maxLength} characters."];
    }

    /// <summary>Trimmed; none for nothing but spaces.</summary>
    private static string? Clean(string? text) => string.IsNullOrWhiteSpace(text) ? null : text.Trim();
}

internal sealed record PaceZoneRequest(string? Name, string? Pace, string? Feel);

internal sealed record PhaseRequest(string? Name, string? Note, List<PlanWeekRequest?>? Weeks);

/// <param name="Days">Monday to Sunday.</param>
internal sealed record PlanWeekRequest(List<PlanDayRequest?>? Days);

/// <param name="Kind">"rest", "easy", "quality", "long", "swim" or "race".</param>
/// <param name="Distance">Metres to run, or none; always none for "rest" and "swim".</param>
internal sealed record PlanDayRequest(string? Kind, string? Title, string? Note, double? Distance);

/// <summary>A Goal Race's Training Plan on the calendar, with what was run in its weeks.</summary>
/// <param name="Phases">First to last.</param>
internal sealed record TrainingPlanResponse(int GoalRaceId, IReadOnlyList<PaceZone> PaceZones, IReadOnlyList<PhaseResponse> Phases)
{
    /// <param name="runDistances">The metres of each Run in the plan's Training Block, by its Training Week.</param>
    /// <param name="runDays">The days of the Training Block with a Run, by local time.</param>
    public static TrainingPlanResponse From(GoalRace race, ILookup<TrainingWeek, double> runDistances, IReadOnlySet<DateOnly> runDays, DateOnly today)
    {
        var plan = race.TrainingPlan!;
        var thisWeek = TrainingWeek.Of(today);
        var week = race.TrainingBlock.FirstWeek;
        var number = 0;
        var phases = new List<PhaseResponse>();
        foreach (var phase in plan.Phases)
        {
            var weeks = new List<PlanWeekResponse>();
            foreach (var planned in phase.Weeks)
            {
                var monday = week.Start;
                var status = week.Start > thisWeek.Start ? WeekStatus.Future : week == thisWeek ? WeekStatus.Current : WeekStatus.Past;
                weeks.Add(new PlanWeekResponse(
                    ++number,
                    week.Start,
                    week.End,
                    ApiNames.Of(status),
                    planned.Days.Sum(d => d.Distance ?? 0),
                    status == WeekStatus.Future ? null : runDistances[week].Sum(),
                    [.. planned.Days.Select((d, i) => new PlanDayResponse(
                        ApiNames.Of(d.Kind),
                        d.Title,
                        d.Note,
                        d.Distance,
                        d.Kind is not (DayKind.Rest or DayKind.Swim) && runDays.Contains(monday.AddDays(i))))]));
                week = week.Next;
            }

            phases.Add(new PhaseResponse(phase.Name, phase.Note, weeks));
        }

        return new TrainingPlanResponse(race.Id, plan.PaceZones, phases);
    }
}

/// <param name="Weeks">First to last.</param>
internal sealed record PhaseResponse(string Name, string? Note, IReadOnlyList<PlanWeekResponse> Weeks);

/// <param name="Number">1 for the plan's first week.</param>
/// <param name="Start">The Monday.</param>
/// <param name="End">The Sunday.</param>
/// <param name="Status">"past", "current" (today is in it) or "future".</param>
/// <param name="PlannedDistance">Metres: the distances of its days together.</param>
/// <param name="ActualDistance">Metres run in it, so far in the current week; none for a future week.</param>
/// <param name="Days">Monday to Sunday.</param>
internal sealed record PlanWeekResponse(
    int Number,
    DateOnly Start,
    DateOnly End,
    string Status,
    double PlannedDistance,
    double? ActualDistance,
    IReadOnlyList<PlanDayResponse> Days);

/// <param name="Kind">"rest", "easy", "quality", "long", "swim" or "race".</param>
/// <param name="Distance">Metres to run, or none.</param>
/// <param name="Done">Whether a Run was on the day, whatever its distance; never for "rest" and "swim".</param>
internal sealed record PlanDayResponse(string Kind, string? Title, string? Note, double? Distance, bool Done);
