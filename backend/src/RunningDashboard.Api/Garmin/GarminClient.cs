using System.Net;
using System.Net.Http.Headers;
using System.Text.Json;

namespace RunningDashboard.Api.Garmin;

/// <summary>
/// The only place that talks to Garmin's Personal API. Calls use an access token Garmin gives for the API key, asking
/// for a new one when Garmin refuses the last; callers never deal with keys or tokens. When Garmin answers that there
/// were too many requests (about a hundred in a few minutes are fine), a call waits and tries again.
/// </summary>
public sealed class GarminClient(HttpClient http, GarminKey key, GarminSession session, TimeProvider clock, ILogger<GarminClient> logger)
{
    /// <summary>How long to wait after "too many requests" when Garmin does not say; a minute was enough when tried.</summary>
    private static readonly TimeSpan DefaultPause = TimeSpan.FromMinutes(1);

    /// <summary>After this many waits in a row the call gives up, and the next sync carries on.</summary>
    private const int MaxPauses = 15;

    private const string Api = "https://personal.connectapi.garmin.com";
    private const string TokenUrl = Api + "/personalapitoken-service/personal-api/personal-api-key/token";

    /// <summary>The most Activities Garmin lists at once.</summary>
    public const int PageSize = 99;

    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    /// <summary>
    /// One page of the Athlete's Activities of any sport, newest first, skipping the <paramref name="start"/> newest. A
    /// page shorter than <see cref="PageSize"/> is the last.
    /// </summary>
    public async Task<IReadOnlyList<GarminActivity>> ListActivitiesAsync(int start, CancellationToken cancellationToken)
    {
        using var response = await GetAsync($"{Api}/activitylist-service/activities/search/activities?start={start}&limit={PageSize}", cancellationToken);
        using var json = await JsonDocument.ParseAsync(await response.Content.ReadAsStreamAsync(cancellationToken), cancellationToken: cancellationToken);
        return [.. json.RootElement.EnumerateArray().Select(element => element.Deserialize<ActivityResponse>(Json)!.ToActivity(element.GetRawText()))];
    }

    /// <summary>
    /// The Activity's recording as the watch wrote it: a zip holding its FIT file. Null if Garmin has none, as for an
    /// Activity entered by hand.
    /// </summary>
    public async Task<byte[]?> DownloadRecordingAsync(long activityId, CancellationToken cancellationToken)
    {
        try
        {
            using var response = await GetAsync($"{Api}/download-service/files/activity/{activityId}", cancellationToken);
            return await response.Content.ReadAsByteArrayAsync(cancellationToken);
        }
        catch (HttpRequestException exception) when (exception.StatusCode == HttpStatusCode.NotFound)
        {
            return null;
        }
    }

    /// <summary>Whether Garmin accepts <paramref name="apiKey"/>, for a key just entered on the Settings page.</summary>
    public async Task<bool> AcceptsAsync(string apiKey, CancellationToken cancellationToken)
    {
        try
        {
            await RequestTokenAsync(apiKey, cancellationToken);
            return true;
        }
        catch (GarminKeyRejectedException)
        {
            return false;
        }
    }

    /// <summary>
    /// GETs from the API. An access token Garmin refuses (they last a day) is replaced once; if the new one is refused
    /// too, only a new key helps. "Too many requests" waits as long as Garmin says, or a minute, and tries again.
    /// </summary>
    private async Task<HttpResponseMessage> GetAsync(string url, CancellationToken cancellationToken)
    {
        var apiKey = await key.GetAsync(cancellationToken) ?? throw new GarminKeyRejectedException("No Garmin API key is set up.");
        var (fresh, pauses) = (false, 0);
        while (true)
        {
            var accessToken = (fresh ? null : session.TokenFor(apiKey)) ?? await RequestTokenAsync(apiKey, cancellationToken);
            using var request = new HttpRequestMessage(HttpMethod.Get, url);
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", accessToken);
            var response = await http.SendAsync(request, cancellationToken);

            if (response.StatusCode == HttpStatusCode.Unauthorized)
            {
                response.Dispose();
                if (fresh)
                    throw new GarminKeyRejectedException("Garmin refused even a new access token.");
                fresh = true;
                continue;
            }

            if (response.StatusCode == HttpStatusCode.TooManyRequests && pauses++ < MaxPauses)
            {
                var pause = response.Headers.RetryAfter switch
                {
                    { Delta: { } delta } => delta,
                    { Date: { } date } => date - clock.GetUtcNow(),
                    _ => DefaultPause,
                };
                response.Dispose();
                if (pause > TimeSpan.Zero)
                    await PauseAsync(pause, cancellationToken);
                continue;
            }

            if (!response.IsSuccessStatusCode)
            {
                var status = response.StatusCode;
                response.Dispose();
                // Without the query: the message is shown on the Settings page.
                throw new HttpRequestException($"Garmin answered {(int)status} ({status}) for {new Uri(url).AbsolutePath}.", null, status);
            }

            return response;
        }
    }

    private async Task PauseAsync(TimeSpan pause, CancellationToken cancellationToken)
    {
        logger.LogInformation("Garmin had too many requests; waiting {Seconds} s", (int)pause.TotalSeconds);
        session.PausedUntil = clock.GetUtcNow() + pause;
        try
        {
            await Task.Delay(pause, clock, cancellationToken);
        }
        finally
        {
            session.PausedUntil = null;
        }
    }

    /// <summary>Trades the API key for an access token, which Garmin sends as plain text.</summary>
    private async Task<string> RequestTokenAsync(string apiKey, CancellationToken cancellationToken)
    {
        using var request = new HttpRequestMessage(HttpMethod.Post, TokenUrl);
        request.Headers.TryAddWithoutValidation("Authorization", $"ApiKey {apiKey}");
        using var response = await http.SendAsync(request, cancellationToken);
        if (response.StatusCode is HttpStatusCode.BadRequest or HttpStatusCode.Unauthorized or HttpStatusCode.Forbidden)
            throw new GarminKeyRejectedException("Garmin does not accept the API key.");
        response.EnsureSuccessStatusCode();

        var accessToken = (await response.Content.ReadAsStringAsync(cancellationToken)).Trim().Trim('"');
        if (accessToken.Length == 0)
            throw new InvalidOperationException("Garmin returned an empty access token.");
        session.KeepToken(apiKey, accessToken);
        return accessToken;
    }
}

/// <summary>
/// Garmin does not accept the API key (or there is none); only a new key from Garmin Connect fixes it.
/// </summary>
public sealed class GarminKeyRejectedException(string message) : Exception(message);
