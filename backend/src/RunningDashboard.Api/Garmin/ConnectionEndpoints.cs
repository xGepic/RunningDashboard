using Microsoft.EntityFrameworkCore;
using RunningDashboard.Api.Persistence;
using RunningDashboard.Api.Sync;

namespace RunningDashboard.Api.Garmin;

public static class ConnectionEndpoints
{
    public static void MapConnectionEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapGet("/api/connection", (AppDbContext db, GarminKey key, CancellationToken cancellationToken) =>
            ConnectionAsync(db, key, cancellationToken));

        // Connects Garmin, or replaces a key Garmin no longer accepts. The key is never sent back.
        app.MapPut("/api/garmin/key", async (GarminKeyRequest request, AppDbContext db, GarminKey key, GarminClient garmin, SyncWorker sync, TimeProvider clock, CancellationToken cancellationToken) =>
        {
            var apiKey = request.ApiKey?.Trim() ?? "";
            if (apiKey.Length is 0 or > GarminConnection.MaxApiKeyLength)
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["apiKey"] = ["Copy the API key from Garmin Connect."] });

            try
            {
                if (!await garmin.AcceptsAsync(apiKey, cancellationToken))
                    return Results.ValidationProblem(new Dictionary<string, string[]> { ["apiKey"] = ["Garmin does not accept this key."] });
            }
            catch (HttpRequestException)
            {
                return Results.Problem("Garmin could not be reached to check the key.", statusCode: StatusCodes.Status502BadGateway);
            }

            var stored = await db.GarminConnections.SingleOrDefaultAsync(cancellationToken);
            if (stored is null)
                db.GarminConnections.Add(new GarminConnection { ApiKey = apiKey, ConnectedAt = clock.GetUtcNow() });
            else
                stored.ApiKey = apiKey;
            (await db.GetSyncStateAsync(cancellationToken)).Reconnected();
            await db.SaveChangesAsync(cancellationToken);

            var connection = await ConnectionAsync(db, key, cancellationToken);
            sync.RequestSyncAfterReconnect();
            return Results.Ok(connection);
        });
    }

    private static async Task<ConnectionResponse> ConnectionAsync(AppDbContext db, GarminKey key, CancellationToken cancellationToken)
    {
        var stored = await db.GarminConnections.SingleOrDefaultAsync(cancellationToken);
        var latestRun = await db.Runs.OrderByDescending(r => r.StartUtc).Select(r => r.RawSummaryJson).FirstOrDefaultAsync(cancellationToken);
        return new ConnectionResponse(
            key.InConfiguration || stored is not null,
            key.InConfiguration,
            key.InConfiguration ? null : stored?.ConnectedAt,
            latestRun is null ? null : ActivityJson.AthleteNameIn(latestRun));
    }
}
