namespace RunningDashboard.Api.Sync;

public static class SyncPhase
{
    public const string Idle = "idle";
    /// <summary>Listing the Activities and storing the Runs, Rides and Swims.</summary>
    public const string ImportingActivities = "importing-activities";

    /// <summary>Fetching the recording (for Best Efforts, splits and the route) of each Activity that has none yet.</summary>
    public const string ImportingDetails = "importing-details";
}

/// <param name="Phase">One of <see cref="SyncPhase"/>.</param>
/// <param name="ImportedActivities">Runs, Rides and Swims stored so far.</param>
/// <param name="ImportedRuns">Runs stored so far.</param>
/// <param name="DetailedRuns">Runs whose recording has been fetched.</param>
/// <param name="PausedUntil">Set while the sync waits because Garmin had too many requests.</param>
public sealed record SyncStatus(
    bool Running,
    string Phase,
    int ImportedActivities,
    int ImportedRuns,
    int DetailedRuns,
    DateTimeOffset? PausedUntil,
    DateTimeOffset? LastSyncedAt,
    string? LastError,
    bool ReconnectRequired);
