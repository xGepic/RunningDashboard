using Microsoft.EntityFrameworkCore;
using RunningDashboard.Api.Persistence;

namespace RunningDashboard.Api.Records;

public static class RecordEndpoints
{
    public static void MapRecordEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapGet("/api/records", async (AppDbContext db, CancellationToken cancellationToken) =>
        {
            var efforts = await PersonalBests.BestEfforts(db).ToListAsync(cancellationToken);
            return efforts
                .GroupBy(e => e.Distance)
                .OrderBy(g => g.Key)
                .Select(g =>
                {
                    var progression = PersonalBests.Progression(g).Select(PersonalBestResponse.From).ToList();
                    var name = g.MaxBy(e => e.StartUtc)!.Name;
                    return new RecordDistanceResponse(name, g.Key, progression, progression[^1]);
                })
                .ToList();
        });
    }
}
