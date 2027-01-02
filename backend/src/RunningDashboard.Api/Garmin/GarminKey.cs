using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using RunningDashboard.Api.Persistence;

namespace RunningDashboard.Api.Garmin;

/// <summary>
/// The Garmin API key the dashboard reads the Athlete's Activities with: the one in configuration, otherwise the one
/// entered on the Settings page. With a key, Garmin is connected.
/// </summary>
public sealed class GarminKey(IOptions<GarminOptions> options, AppDbContext db)
{
    public bool InConfiguration => !string.IsNullOrWhiteSpace(options.Value.ApiKey);

    /// <summary>None when neither configuration nor the Settings page has one.</summary>
    public async Task<string?> GetAsync(CancellationToken cancellationToken) =>
        InConfiguration ? options.Value.ApiKey.Trim() : (await db.GarminConnections.SingleOrDefaultAsync(cancellationToken))?.ApiKey;
}

/// <summary>
/// What the backend remembers of its talk with Garmin while it runs: the access token Garmin last gave for the key
/// (they last a day, and a restarted backend just asks for a new one), and until when Garmin wants no more requests.
/// </summary>
public sealed class GarminSession
{
    private readonly Lock _lock = new();
    private string? _apiKey;
    private string? _token;
    private DateTimeOffset? _pausedUntil;

    /// <summary>Set while a request waits because Garmin answered that there were too many.</summary>
    public DateTimeOffset? PausedUntil
    {
        get
        {
            lock (_lock)
                return _pausedUntil;
        }
        set
        {
            lock (_lock)
                _pausedUntil = value;
        }
    }

    /// <summary>The token for <paramref name="apiKey"/>; none yet, or the last one was for another key.</summary>
    public string? TokenFor(string apiKey)
    {
        lock (_lock)
            return _apiKey == apiKey ? _token : null;
    }

    public void KeepToken(string apiKey, string token)
    {
        lock (_lock)
            (_apiKey, _token) = (apiKey, token);
    }
}
