using Microsoft.EntityFrameworkCore;
using RunningDashboard.Api.Persistence;

namespace RunningDashboard.Api.Shoes;

/// <summary>The Shoes, which the Athlete keeps here: adds a pair, renames it, retires it, and says which Run was run in which.</summary>
public static class ShoeEndpoints
{
    /// <summary>How many weeks back a Shoe's recent distance goes, for when it is due to reach the Maximum Distance.</summary>
    internal const int RecentWeeks = 5;

    public static void MapShoeEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapGet("/api/shoes", async (AppDbContext db, TimeProvider clock, CancellationToken cancellationToken) =>
        {
            var shoes = await db.Shoes.ToListAsync(cancellationToken);
            var current = await db.AthleteSettings.Select(s => s.CurrentShoeId).SingleOrDefaultAsync(cancellationToken);
            var recentFrom = clock.Today().AddDays(1 - RecentWeeks * 7).ToDateTime(TimeOnly.MinValue);
            var usage = await db.Runs
                .Where(r => r.ShoeId != null)
                .GroupBy(r => r.ShoeId!)
                .Select(g => new
                {
                    ShoeId = g.Key,
                    Runs = g.Count(),
                    Distance = g.Sum(r => r.Distance),
                    LastRun = g.Max(r => r.StartLocal),
                    RecentDistance = g.Where(r => r.StartLocal >= recentFrom).Sum(r => r.Distance),
                })
                .ToDictionaryAsync(u => u.ShoeId, cancellationToken);

            // Active Shoes first; within each group the most recently used first.
            return shoes
                .Select(s =>
                {
                    var used = usage.GetValueOrDefault(s.Id);
                    return new ShoeResponse(s.Id, s.Name, used?.Distance ?? 0, s.Retired, s.Id == current, used?.Runs ?? 0, used?.LastRun, used?.RecentDistance ?? 0);
                })
                .OrderBy(s => s.Retired)
                .ThenByDescending(s => s.LastRun ?? DateTime.MinValue)
                .ThenBy(s => s.Name)
                .ToList();
        });

        app.MapPost("/api/shoes", async (NewShoeRequest request, AppDbContext db, CancellationToken cancellationToken) =>
        {
            if (NameErrors(request.Name) is { } errors)
                return Results.ValidationProblem(errors);

            var shoe = new Shoe { Id = Guid.NewGuid().ToString("N"), Name = request.Name!.Trim() };
            db.Shoes.Add(shoe);
            await db.SaveChangesAsync(cancellationToken);
            return Results.Created($"/api/shoes/{shoe.Id}", new ShoeResponse(shoe.Id, shoe.Name, 0, false, false, 0, null, 0));
        });

        app.MapPatch("/api/shoes/{id}", async (string id, ShoeRequest request, AppDbContext db, CancellationToken cancellationToken) =>
        {
            if (request.Name is not null && NameErrors(request.Name) is { } errors)
                return Results.ValidationProblem(errors);
            if (await db.Shoes.FindAsync([id], cancellationToken) is not { } shoe)
                return Results.NotFound();

            shoe.Name = request.Name?.Trim() ?? shoe.Name;
            shoe.Retired = request.Retired ?? shoe.Retired;
            // A retired Shoe is not the one the next Run is run in.
            if (shoe.Retired && await db.AthleteSettings.SingleOrDefaultAsync(s => s.CurrentShoeId == id, cancellationToken) is { } settings)
                settings.CurrentShoeId = null;
            await db.SaveChangesAsync(cancellationToken);
            return Results.NoContent();
        });

        // Which Shoe a Run was run in: the current Shoe when it came in, until the Athlete says otherwise here.
        app.MapPut("/api/runs/{id:long}/shoe", async (long id, RunShoeRequest request, AppDbContext db, CancellationToken cancellationToken) =>
        {
            if (await db.Runs.FindAsync([id], cancellationToken) is not { } run)
                return Results.NotFound();
            if (request.ShoeId is not null && !await db.Shoes.AnyAsync(s => s.Id == request.ShoeId, cancellationToken))
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["shoeId"] = ["There is no such Shoe."] });

            run.ShoeId = request.ShoeId;
            await db.SaveChangesAsync(cancellationToken);
            return Results.NoContent();
        });
    }

    private static Dictionary<string, string[]>? NameErrors(string? name) =>
        name?.Trim().Length is > 0 and <= Shoe.MaxNameLength
            ? null
            : new() { ["name"] = [$"The Shoe needs a name of at most {Shoe.MaxNameLength} characters."] };
}
