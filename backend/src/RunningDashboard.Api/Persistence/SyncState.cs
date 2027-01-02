namespace RunningDashboard.Api.Persistence;

/// <summary>
/// What the last syncs left behind, kept across backend restarts. There is at most one row.
/// </summary>
public sealed class SyncState
{
    public const int SingletonId = 1;

    public int Id { get; set; } = SingletonId;

    public DateTimeOffset? LastSyncedAt { get; set; }

    /// <summary>
    /// The first import has taken in the whole history; from now on syncs look only at the most recent Activities.
    /// </summary>
    public bool InitialImportCompleted { get; set; }

    public string? LastError { get; set; }

    /// <summary>Garmin no longer accepts the API key; syncing stays broken until the Athlete enters a new one.</summary>
    public bool ReconnectRequired { get; set; }

    /// <summary>A finished sync also proves Garmin accepts the key again.</summary>
    public void Succeeded(DateTimeOffset now)
    {
        LastSyncedAt = now;
        LastError = null;
        ReconnectRequired = false;
    }

    public void Failed(string error) => LastError = error;

    public void NeedsReconnect(string error)
    {
        ReconnectRequired = true;
        LastError = error;
    }

    public void Reconnected()
    {
        ReconnectRequired = false;
        LastError = null;
    }
}
