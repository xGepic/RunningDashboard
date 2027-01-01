using Microsoft.EntityFrameworkCore;
using RunningDashboard.Api.Persistence;
using RunningDashboard.Api.Training;

namespace RunningDashboard.Api.GoalRaces;

public static class TrainingPlanEndpoints
{
    public static void MapTrainingPlanEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapGet("/api/goal-races/{id:int}/training-plan", async (int id, AppDbContext db, TimeProvider clock, CancellationToken cancellationToken) =>
            await db.GoalRaces.FindAsync([id], cancellationToken) is { TrainingPlan: not null } race
                ? Results.Ok(await ResponseAsync(race, db, clock, cancellationToken))
                : Results.NotFound());

        // Creates the Goal Race's Training Plan, or replaces the one it has: every change to a plan saves it whole.
        app.MapPut("/api/goal-races/{id:int}/training-plan", async (int id, TrainingPlanRequest request, AppDbContext db, TimeProvider clock, CancellationToken cancellationToken) =>
        {
            var race = await db.GoalRaces.FindAsync([id], cancellationToken);
            if (race is null)
                return Results.NotFound();

            var errors = request.Validate();
            if (errors.Count > 0)
                return Results.ValidationProblem(errors);

            var plan = request.ToPlan();
            var block = TrainingBlock.Ending(race.Date, plan.Length);
            var otherRaces = await db.GoalRaces.Where(r => r.Id != id).ToListAsync(cancellationToken);
            if (PlanningRules.OverlapError(block, otherRaces) is { } overlap)
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["phases"] = [overlap] });

            race.TrainingPlan = plan;
            // The plan's length is the Training Block's from now on, also once the plan is deleted.
            race.TrainingBlockWeeks = plan.Length;
            await db.SaveChangesAsync(cancellationToken);
            return Results.Ok(await ResponseAsync(race, db, clock, cancellationToken));
        });

        // Deletes the plan; the race keeps the Training Block the plan gave it.
        app.MapDelete("/api/goal-races/{id:int}/training-plan", async (int id, AppDbContext db, CancellationToken cancellationToken) =>
        {
            var race = await db.GoalRaces.FindAsync([id], cancellationToken);
            if (race?.TrainingPlan is null)
                return Results.NotFound();

            race.TrainingPlan = null;
            await db.SaveChangesAsync(cancellationToken);
            return Results.NoContent();
        });
    }

    /// <summary>The plan of <paramref name="race"/> with the distance run in each of its weeks, and which of its days are done.</summary>
    private static async Task<TrainingPlanResponse> ResponseAsync(GoalRace race, AppDbContext db, TimeProvider clock, CancellationToken cancellationToken)
    {
        var block = race.TrainingBlock;
        var from = block.Start.ToDateTime(TimeOnly.MinValue);
        var until = block.End.AddDays(1).ToDateTime(TimeOnly.MinValue);
        var runs = await db.Runs
            .Where(r => r.StartLocal >= from && r.StartLocal < until)
            .Select(r => new { r.Id, r.Name, r.StartLocal, r.Distance })
            .ToListAsync(cancellationToken);
        var listed = await db.ListedActivities
            .Where(a => a.StartLocal >= from && a.StartLocal < until)
            .Select(a => a.StartLocal)
            .ToListAsync(cancellationToken);
        return TrainingPlanResponse.From(
            race,
            runs.ToLookup(r => TrainingWeek.Of(r.StartLocal), r => r.Distance),
            runs.GroupBy(r => DateOnly.FromDateTime(r.StartLocal)).ToDictionary(day => day.Key, day => day.Select(r => (r.Id, r.Name, r.Distance)).MaxBy(r => r.Distance)),
            runs.Select(r => r.StartLocal).Concat(listed).Select(DateOnly.FromDateTime).ToHashSet(),
            clock.Today());
    }
}
