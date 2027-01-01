namespace RunningDashboard.Api.Persistence;

/// <summary>A pace the plan's days refer to, as the Athlete wrote it: "Easy", "6:50–7:30 /km", "full sentences are no problem".</summary>
public sealed record PaceZone(string Name, string? Pace, string? Feel);

/// <summary>Consecutive Training Weeks of a Training Plan with one purpose, named by the Athlete.</summary>
/// <param name="Weeks">First to last, at least one.</param>
public sealed record Phase(string Name, string? Note, IReadOnlyList<PlanWeek> Weeks);

/// <summary>One Training Week of a Training Plan.</summary>
/// <param name="Days">Monday to Sunday.</param>
public sealed record PlanWeek(IReadOnlyList<PlanDay> Days);

/// <summary>What a Training Plan has for one day.</summary>
/// <param name="Title">E.g. "7 km Tempo"; none for a day that only has its kind.</param>
/// <param name="Note">E.g. the warm-up and the repeats.</param>
/// <param name="Distance">Metres to run; none for a day without a Run.</param>
public sealed record PlanDay(DayKind Kind, string? Title, string? Note, double? Distance);

/// <summary>What a Plan Day is for. Runs themselves never have one.</summary>
public enum DayKind
{
    Rest,
    Easy,

    /// <summary>Tempo, intervals or marathon pace.</summary>
    Quality,
    Long,
    Swim,

    /// <summary>A test run or the Goal Race itself.</summary>
    Race,
}
