using System.Net.Http.Json;

namespace RunningDashboard.Api.Tests.Harness;

// The JSON of /api/connection, as the tests read it.

/// <param name="InConfiguration">The API key is set in the backend's configuration rather than on the Settings page.</param>
/// <param name="AthleteName">As Garmin sends it with each Activity; none before the first Run is in.</param>
public sealed record ConnectionResponse(bool Connected, bool InConfiguration, DateTimeOffset? ConnectedAt, string? AthleteName = null);

public static class ConnectionApi
{
    public static async Task<ConnectionResponse> GetConnectionAsync(this HttpClient browser) =>
        (await browser.GetFromJsonAsync<ConnectionResponse>("/api/connection"))!;
}
