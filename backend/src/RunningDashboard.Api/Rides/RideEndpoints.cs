using Microsoft.EntityFrameworkCore;
using RunningDashboard.Api.Lists;
using RunningDashboard.Api.Persistence;
using RunningDashboard.Api.Strava;

namespace RunningDashboard.Api.Rides;

public static class RideEndpoints
{
    /// <summary>The Rides list and export; with a kind, only the outdoor or the virtual Rides.</summary>
    private static readonly ActivityHistory<RideResponse, RideResponse, RideTotalsResponse> History = new(
        "Rides",
        r => r.Name,
        r => r.StartLocal,
        new Dictionary<string, Func<RideResponse, double?>>
        {
            ["distance"] = r => r.Distance,
            ["movingTime"] = r => r.MovingTime,
            ["speed"] = r => r.Speed,
            ["elevation"] = r => r.ElevationGain,
        },
        r => r,
        RideTotalsResponse.Of);

    /// <summary>The ?kind= that lists only the outdoor Rides; without a kind, all of them are listed.</summary>
    private const string Outdoor = "outdoor";

    /// <summary>The ?kind= that lists only the virtual Rides.</summary>
    private const string Virtual = "virtual";

    public static void MapRideEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapGet("/api/rides", ([AsParameters] ListQuery query, string? kind, AppDbContext db, CancellationToken cancellationToken) =>
            History.PageAsync(query, () => AllAsync(db, cancellationToken), r => IsOfKind(r.SportType, kind), KindErrors(kind)));

        app.MapGet("/api/rides/export", ([AsParameters] ListQuery query, string? kind, AppDbContext db, CancellationToken cancellationToken) =>
            History.ExportAsync(query, () => AllAsync(db, cancellationToken), r => IsOfKind(r.SportType, kind), KindErrors(kind)));

        app.MapGet("/api/rides/{id:long}", async (long id, AppDbContext db, CancellationToken cancellationToken) =>
        {
            var ride = await db.ListedActivities.SingleOrDefaultAsync(a => a.Id == id && Sports.Rides.Contains(a.SportType), cancellationToken);
            return ride is null ? Results.NotFound() : Results.Ok(RideDetailResponse.From(ride));
        });
    }

    private static Dictionary<string, string[]> KindErrors(string? kind) =>
        kind is null or Outdoor or Virtual ? [] : new() { [nameof(kind)] = [$"The kind is {Outdoor} or {Virtual}, or none for all Rides."] };

    private static bool IsOfKind(string sportType, string? kind) => kind switch
    {
        Outdoor => sportType != Sports.VirtualRide,
        Virtual => sportType == Sports.VirtualRide,
        _ => true,
    };

    /// <summary>Every Ride, of every kind, unsorted.</summary>
    private static async Task<List<RideResponse>> AllAsync(AppDbContext db, CancellationToken cancellationToken) =>
        [.. (await db.ListedActivities
            .Where(a => Sports.Rides.Contains(a.SportType))
            .Select(a => new { a.Id, a.Name, a.SportType, a.StartLocal, a.Distance, a.MovingTime, a.ElevationGain })
            .ToListAsync(cancellationToken))
        .Select(a => new RideResponse(
            a.Id, a.Name, a.SportType, a.StartLocal, a.Distance, a.MovingTime, ListedActivity.AvgSpeedOf(a.MovingTime, a.Distance), a.ElevationGain,
            StravaLinks.Activity(a.Id)))];
}
