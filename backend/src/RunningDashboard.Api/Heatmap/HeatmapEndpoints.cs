using Microsoft.EntityFrameworkCore;
using RunningDashboard.Api.Persistence;

namespace RunningDashboard.Api.Heatmap;

public static class HeatmapEndpoints
{
    public static void MapHeatmapEndpoints(this IEndpointRouteBuilder app)
    {
        // Every Run's route at once: simplified as they are, they stay small (a few hundred KB for hundreds of Runs), and
        // the page switches years without asking again. Treadmill and virtual Runs are left out: a virtual Run's
        // route lies in an invented world.
        app.MapGet("/api/heatmap", async (AppDbContext db, CancellationToken cancellationToken) =>
        {
            var runs = await db.Runs
                .Where(r => !r.Trainer && r.SportType != Sports.VirtualRun && r.Route != null)
                .OrderBy(r => r.StartLocal).ThenBy(r => r.Id)
                .Select(r => new HeatmapRunResponse(r.Id, r.Name, r.StartLocal, r.Distance, r.Route!))
                .ToListAsync(cancellationToken);
            return Results.Ok(new HeatmapResponse(runs));
        });
    }
}
