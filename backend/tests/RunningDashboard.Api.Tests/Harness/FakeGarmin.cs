using System.Net;
using System.Text;
using System.Web;

namespace RunningDashboard.Api.Tests.Harness;

/// <summary>
/// Stands in for Garmin's Personal API at the HTTP level: it has the Athlete's <see cref="Activities"/>, which a test
/// changes as the Athlete would on Garmin Connect, lists them newest first and hands out their recordings. It gives an
/// access token for its <see cref="Key"/> and wants the latest one on every other request. A test can queue another answer for a
/// path, or hold one back; every request the app sends is kept for assertions.
/// </summary>
public sealed class FakeGarmin : HttpMessageHandler
{
    public const string ApiKey = "test-garmin-api-key";

    public const string TokenPath = "/personalapitoken-service/personal-api/personal-api-key/token";

    public const string ActivitiesPath = "/activitylist-service/activities/search/activities";

    public static string RecordingPath(long activityId) => $"/download-service/files/activity/{activityId}";

    private readonly Dictionary<(HttpMethod, string), Queue<Func<Task<HttpResponseMessage?>>>> _responses = [];

    private int _tokens;

    private string? _key = ApiKey;

    /// <summary>What the Athlete has on Garmin Connect.</summary>
    public List<TestActivity> Activities { get; } = [];

    public List<RecordedRequest> Requests { get; } = [];

    /// <summary>
    /// The API key the Athlete has on Garmin Connect, <see cref="ApiKey"/> unless a test makes another; null once it
    /// is deleted. The access tokens given for an earlier key no longer count.
    /// </summary>
    public string? Key
    {
        get => _key;
        set
        {
            _key = value;
            ExpireTokens();
        }
    }

    /// <summary>The access tokens given so far have run out, as they do after a day.</summary>
    public void ExpireTokens()
    {
        lock (_responses)
            _tokens += 100;
    }

    /// <summary>Answers the next request for <paramref name="path"/> with <paramref name="response"/> instead of Garmin's usual answer.</summary>
    public void Respond(HttpMethod method, string path, Func<HttpResponseMessage> response) =>
        Enqueue(method, path, () => Task.FromResult<HttpResponseMessage?>(response()));

    /// <summary>
    /// Answers the next request for <paramref name="path"/> only once <paramref name="release"/> completes, so a test
    /// can observe the app mid-request.
    /// </summary>
    public void RespondAfter(Task release, HttpMethod method, string path) =>
        Enqueue(method, path, async () =>
        {
            await release;
            return null;
        });

    private void Enqueue(HttpMethod method, string path, Func<Task<HttpResponseMessage?>> response)
    {
        lock (_responses)
        {
            if (!_responses.TryGetValue((method, path), out var queue))
                _responses[(method, path)] = queue = new Queue<Func<Task<HttpResponseMessage?>>>();
            queue.Enqueue(response);
        }
    }

    protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
    {
        var path = request.RequestUri!.AbsolutePath;
        var authorization = request.Headers.TryGetValues("Authorization", out var values) ? values.Single() : null;
        Func<Task<HttpResponseMessage?>>? queued = null;
        lock (_responses)
        {
            Requests.Add(new RecordedRequest(request.Method, request.RequestUri, authorization));
            if (_responses.TryGetValue((request.Method, path), out var queue) && queue.Count > 0)
                queued = queue.Dequeue();
        }

        if (queued is not null && await queued().WaitAsync(cancellationToken) is { } response)
            return response;

        lock (_responses)
        {
            if (request.Method == HttpMethod.Post && path == TokenPath)
            {
                return _key is not null && authorization == $"ApiKey {_key}"
                    ? Text(HttpStatusCode.OK, $"access-token-{++_tokens}")
                    : Text(HttpStatusCode.Unauthorized, "Invalid API key");
            }

            if (authorization != $"Bearer access-token-{_tokens}")
                return Text(HttpStatusCode.Unauthorized, "Invalid access token");

            if (request.Method == HttpMethod.Get && path == ActivitiesPath)
            {
                var query = HttpUtility.ParseQueryString(request.RequestUri.Query);
                var page = Activities.OrderByDescending(a => a.StartUtc).Skip(int.Parse(query["start"]!)).Take(int.Parse(query["limit"]!));
                return new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent(TestActivity.ToJson(page), Encoding.UTF8, "application/json") };
            }

            if (request.Method == HttpMethod.Get && Activities.FirstOrDefault(a => path == RecordingPath(a.Id)) is { HasRecording: true } recorded)
                return new HttpResponseMessage(HttpStatusCode.OK) { Content = new ByteArrayContent(recorded.ToRecordingZip()) };
        }

        return Text(HttpStatusCode.NotFound, $"FakeGarmin has nothing for {request.Method} {request.RequestUri}");
    }

    private static HttpResponseMessage Text(HttpStatusCode status, string text) => new(status) { Content = new StringContent(text) };
}

public sealed record RecordedRequest(HttpMethod Method, Uri Uri, string? Authorization);
