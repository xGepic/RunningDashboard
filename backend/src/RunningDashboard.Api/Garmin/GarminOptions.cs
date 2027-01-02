namespace RunningDashboard.Api.Garmin;

/// <summary>
/// The Athlete's Garmin API key from configuration (user secrets in development, never committed config). Without it,
/// the one entered on the Settings page applies; see <see cref="GarminKey"/>.
/// </summary>
public sealed class GarminOptions
{
    public const string Section = "Garmin";

    public string ApiKey { get; set; } = "";
}
