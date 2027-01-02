namespace RunningDashboard.Api.Persistence;

/// <summary>
/// The Athlete's Garmin API key as entered on the Settings page, for a PC without it in its configuration (the
/// packaged app has no user secrets). There is at most one row.
/// </summary>
public sealed class GarminConnection
{
    public const int SingletonId = 1;

    public const int MaxApiKeyLength = 500;

    public int Id { get; set; } = SingletonId;

    public required string ApiKey { get; set; }

    public DateTimeOffset ConnectedAt { get; set; }
}
