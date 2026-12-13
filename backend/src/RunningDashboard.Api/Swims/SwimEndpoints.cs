using Microsoft.EntityFrameworkCore;
using RunningDashboard.Api.Lists;
using RunningDashboard.Api.Persistence;
using RunningDashboard.Api.Strava;

namespace RunningDashboard.Api.Swims;

public static class SwimEndpoints
{
    private static readonly ActivityHistory<SwimResponse, SwimResponse, SwimTotalsResponse> History = new(
        "Swims",
        s => s.Name,
        s => s.StartLocal,
        new Dictionary<string, Func<SwimResponse, double?>>
        {
            ["distance"] = s => s.Distance,
            ["movingTime"] = s => s.MovingTime,
            ["pace"] = s => s.Pace,
        },
        s => s,
        SwimTotalsResponse.Of);

    public static void MapSwimEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapGet("/api/swims", ([AsParameters] ListQuery query, AppDbContext db, CancellationToken cancellationToken) =>
            History.PageAsync(query, () => AllAsync(db, cancellationToken)));

        app.MapGet("/api/swims/export", ([AsParameters] ListQuery query, AppDbContext db, CancellationToken cancellationToken) =>
            History.ExportAsync(query, () => AllAsync(db, cancellationToken)));

        app.MapGet("/api/swims/{id:long}", async (long id, AppDbContext db, CancellationToken cancellationToken) =>
        {
            var swim = await db.ListedActivities.SingleOrDefaultAsync(a => a.Id == id && Sports.Swims.Contains(a.SportType), cancellationToken);
            return swim is null ? Results.NotFound() : Results.Ok(SwimDetailResponse.From(swim));
        });
    }

    /// <summary>Every Swim, unsorted.</summary>
    private static async Task<List<SwimResponse>> AllAsync(AppDbContext db, CancellationToken cancellationToken) =>
        [.. (await db.ListedActivities
            .Where(a => Sports.Swims.Contains(a.SportType))
            .Select(a => new { a.Id, a.Name, a.StartLocal, a.Distance, a.MovingTime })
            .ToListAsync(cancellationToken))
        .Select(a => new SwimResponse(
            a.Id, a.Name, a.StartLocal, a.Distance, a.MovingTime, ListedActivity.SwimPaceOf(a.MovingTime, a.Distance),
            StravaLinks.Activity(a.Id)))];
}
