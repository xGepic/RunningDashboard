namespace RunningDashboard.Api.Garmin;

/// <param name="Connected">Whether the dashboard has a Garmin API key to read the Athlete's Activities with.</param>
/// <param name="InConfiguration">The key is set in the backend's configuration, which wins over the Settings page.</param>
/// <param name="ConnectedAt">When the key was entered on the Settings page; none for one from the configuration.</param>
/// <param name="AthleteName">The Athlete's full name as Garmin has it; none until a Run is in, since Garmin sends it with the Activities.</param>
internal sealed record ConnectionResponse(bool Connected, bool InConfiguration, DateTimeOffset? ConnectedAt, string? AthleteName);

internal sealed record GarminKeyRequest(string? ApiKey);
