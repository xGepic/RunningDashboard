namespace RunningDashboard.Api.Training;

/// <summary>What picking a Training Week's Long Run needs to know about one Run.</summary>
/// <param name="Distance">Metres.</param>
/// <param name="MovingTime">Seconds.</param>
public sealed record RunSummary(long Id, string Name, DateTime StartLocal, double Distance, int MovingTime);

public enum WeekStatus
{
    Past,

    /// <summary>The week today falls in; its actual values are those so far.</summary>
    Current,

    /// <summary>Not started yet, so it has no actual values.</summary>
    Future,
}
