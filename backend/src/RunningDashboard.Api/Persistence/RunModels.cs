namespace RunningDashboard.Api.Persistence;

public enum RunDetailStatus
{
    /// <summary>The import has not fetched the detailed Activity yet.</summary>
    Pending,

    /// <summary>Best Efforts and splits are stored.</summary>
    Loaded,

    /// <summary>Garmin has no recording of the Activity, or one that cannot be read.</summary>
    Unavailable,
}
