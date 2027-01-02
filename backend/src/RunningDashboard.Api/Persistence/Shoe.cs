namespace RunningDashboard.Api.Persistence;

/// <summary>
/// A pair of running shoes, kept in the dashboard: Garmin's API knows no gear. Runs refer to it by its id
/// (<see cref="Run.ShoeId"/>); its distance is that of its Runs.
/// </summary>
public sealed class Shoe
{
    public const int MaxNameLength = 200;

    /// <summary>For a Shoe from the time of Strava its gear id there, e.g. "g31444377"; otherwise made up here.</summary>
    public required string Id { get; set; }

    public required string Name { get; set; }

    /// <summary>No longer worn; kept so that its Runs still show its name.</summary>
    public bool Retired { get; set; }
}
