using System.Net.Http.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Time.Testing;
using RunningDashboard.Api.Garmin;
using RunningDashboard.Api.Weather;

namespace RunningDashboard.Api.Tests.Harness;

/// <summary>
/// The real app in an in-memory host with its own SQLite file. Only Garmin and Open-Meteo (HTTP) and the clock are fake.
/// </summary>
/// <param name="databasePath">Reuse another TestApp's database to simulate a backend restart.</param>
public sealed class TestApp(string? databasePath = null) : WebApplicationFactory<Program>
{
    private readonly bool _ownsDatabase = databasePath is null;

    public string DatabasePath { get; } = databasePath ?? Path.Combine(Path.GetTempPath(), $"running-dashboard-test-{Guid.NewGuid():N}.db");

    /// <summary>Next to the database, so each test (and a restart of its backend) has its own.</summary>
    public string BackupFolder
    {
        get => _backupFolder ?? DatabasePath + "-backups";
        init => _backupFolder = value;
    }

    private readonly string? _backupFolder;

    /// <summary>
    /// Time between the syncs the backend starts by itself; off unless a test sets it, as most tests move the clock by
    /// hours and start their syncs themselves.
    /// </summary>
    public TimeSpan SyncInterval { get; init; } = TimeSpan.Zero;

    /// <summary>
    /// True for a PC with the Garmin API key in its configuration (user secrets), which is connected from the start.
    /// Otherwise the key is entered on the Settings page, as the packaged app needs it: see <see cref="ConnectGarminAsync"/>.
    /// </summary>
    public bool GarminInConfiguration { get; init; }

    public FakeGarmin Garmin { get; } = new();

    public FakeOpenMeteo Weather { get; } = new();

    public FakeTimeProvider Clock { get; } = new(new DateTimeOffset(2026, 10, 9, 18, 0, 0, TimeSpan.Zero));

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Testing");
        builder.UseSetting("ConnectionStrings:RunningDashboard", $"Data Source={DatabasePath};Pooling=False");
        builder.UseSetting("Backup:Folder", BackupFolder);
        builder.UseSetting("Sync:Interval", SyncInterval.ToString("c"));
        if (GarminInConfiguration)
            builder.UseSetting("Garmin:ApiKey", FakeGarmin.ApiKey);

        builder.ConfigureTestServices(services =>
        {
            services.AddSingleton<TimeProvider>(Clock);
            services.AddHttpClient<GarminClient>().ConfigurePrimaryHttpMessageHandler(() => Garmin);
            services.AddHttpClient<WeatherClient>().ConfigurePrimaryHttpMessageHandler(() => Weather);
        });
    }

    public HttpClient CreateBrowser() =>
        CreateClient(new WebApplicationFactoryClientOptions { AllowAutoRedirect = false, HandleCookies = true });

    /// <summary>Enters the Garmin API key on the Settings page, which connects Garmin and starts a sync.</summary>
    public static Task<HttpResponseMessage> ConnectGarminAsync(HttpClient browser, string apiKey = FakeGarmin.ApiKey) =>
        browser.PutAsJsonAsync("/api/garmin/key", new { apiKey });

    /// <summary>
    /// Connects Garmin, which has exactly <paramref name="activities"/>, and waits for the first sync. Those with Best
    /// Efforts, splits or a route have a recording; Garmin has none for the others.
    /// </summary>
    public async Task<HttpClient> ConnectWithActivitiesAsync(params TestActivity[] activities)
    {
        Garmin.Activities.AddRange(activities);
        var browser = CreateBrowser();
        await ConnectGarminAsync(browser);
        await WaitForSyncAsync(browser);
        return browser;
    }

    /// <summary>"Sync now" an hour after the last sync, and waits for it.</summary>
    public async Task<SyncStatusResponse> SyncAgainAsync(HttpClient browser)
    {
        var lastSync = await WaitForSyncAsync(browser);
        Clock.Advance(TimeSpan.FromHours(1));
        await browser.PostAsync("/api/sync", null);
        return await WaitForSyncAsync(browser, finishedAfter: lastSync.LastSyncedAt);
    }

    /// <summary>
    /// Waits until no sync is running and one finished (after <paramref name="finishedAfter"/>, if given).
    /// </summary>
    public static Task<SyncStatusResponse> WaitForSyncAsync(HttpClient browser, DateTimeOffset? finishedAfter = null) =>
        WaitForStatusAsync(browser, status =>
            !status.Running && status.LastSyncedAt is { } finished && (finishedAfter is null || finished > finishedAfter));

    /// <summary>
    /// Polls the sync status until <paramref name="condition"/> holds (real time; the fake clock does not move).
    /// </summary>
    public static async Task<SyncStatusResponse> WaitForStatusAsync(HttpClient browser, Func<SyncStatusResponse, bool> condition)
    {
        var deadline = DateTime.UtcNow.AddSeconds(30);
        while (true)
        {
            var status = (await browser.GetFromJsonAsync<SyncStatusResponse>("/api/sync"))!;
            if (condition(status))
                return status;
            if (DateTime.UtcNow > deadline)
                throw new TimeoutException($"Sync status never matched: {status}");
            await Task.Delay(20);
        }
    }

    public override async ValueTask DisposeAsync()
    {
        await base.DisposeAsync();
        if (_ownsDatabase)
        {
            File.Delete(DatabasePath);
            if (Directory.Exists(BackupFolder))
                Directory.Delete(BackupFolder, recursive: true);
        }
    }
}

public sealed record SyncStatusResponse(
    bool Running,
    DateTimeOffset? LastSyncedAt,
    string? Phase = null,
    int ImportedActivities = 0,
    int ImportedRuns = 0,
    int DetailedRuns = 0,
    DateTimeOffset? PausedUntil = null,
    string? LastError = null,
    bool ReconnectRequired = false);
