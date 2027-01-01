namespace RunningDashboard.Api;

public static class TimeProviderExtensions
{
    /// <summary>Today's date where the backend runs, which is where the Athlete is.</summary>
    public static DateOnly Today(this TimeProvider clock) => DateOnly.FromDateTime(clock.GetLocalNow().DateTime);
}

/// <summary>The system's clock, moved by a fixed time.</summary>
public sealed class OffsetClock(TimeSpan offset) : TimeProvider
{
    public override DateTimeOffset GetUtcNow() => base.GetUtcNow() + offset;
}
