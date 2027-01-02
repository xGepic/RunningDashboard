using System.Net;
using Microsoft.EntityFrameworkCore;
using RunningDashboard.Api.Garmin;
using RunningDashboard.Api.Persistence;

namespace RunningDashboard.Api.Sync;

/// <summary>
/// Fetches the recording of every Run that has none yet, newest first, one Run at a time, and reckons its Best Efforts,
/// splits and route from it; then the recordings of the Rides and Swims, for their route. Each Activity is saved as
/// soon as its recording is in, so an interrupted sync continues with those still missing one. One whose recording
/// fails to load is skipped for this sync, so it cannot hold up the older ones; the next sync tries it again.
/// </summary>
public sealed class RunDetailImport(AppDbContext db, GarminClient garmin, TimeProvider clock, ILogger<RunDetailImport> logger)
{
    public async Task ImportAsync(CancellationToken cancellationToken)
    {
        var failed = new List<long>();
        while (await NextRunWithoutDetailAsync(failed, cancellationToken) is { } run)
        {
            if (await DownloadAsync(run.Id, failed, cancellationToken) is not { } download)
                continue;

            run.UseRecording(Read(run.Id, download.Zip), clock.GetUtcNow());
            await SaveAsync(run.Id, download.Zip, cancellationToken);
        }

        while (await NextListedActivityWithoutDetailAsync(failed, cancellationToken) is { } activity)
        {
            if (await DownloadAsync(activity.Id, failed, cancellationToken) is not { } download)
                continue;

            activity.Route = Read(activity.Id, download.Zip)?.Route();
            activity.DetailFetchedAt = clock.GetUtcNow();
            await SaveAsync(activity.Id, download.Zip, cancellationToken);
        }

        if (failed.Count > 0)
            throw new RunDetailsMissingException(failed.Count);
    }

    /// <summary>
    /// The Activity's recording, with a null zip if Garmin has none. Null if it failed to load, which
    /// <paramref name="failed"/> then remembers; when Garmin still has too many requests after all the waiting, the
    /// whole sync stops instead.
    /// </summary>
    private async Task<Download?> DownloadAsync(long activityId, List<long> failed, CancellationToken cancellationToken)
    {
        try
        {
            return new Download(await garmin.DownloadRecordingAsync(activityId, cancellationToken));
        }
        catch (HttpRequestException exception) when (exception.StatusCode != HttpStatusCode.TooManyRequests)
        {
            logger.LogWarning(exception, "Could not load the recording of Activity {ActivityId}; the next sync tries again", activityId);
            failed.Add(activityId);
            return null;
        }
    }

    private sealed record Download(byte[]? Zip);

    private ActivityRecording? Read(long activityId, byte[]? zip)
    {
        var recording = zip is null ? null : ActivityRecording.Read(zip);
        if (zip is not null && recording is null)
            logger.LogWarning("The recording of Activity {ActivityId} cannot be read", activityId);
        return recording;
    }

    /// <summary>Saves the Activity with what was reckoned, and keeps its recording in the place of an earlier one.</summary>
    private async Task SaveAsync(long activityId, byte[]? zip, CancellationToken cancellationToken)
    {
        var kept = await db.ActivityRecordingFiles.AnyAsync(f => f.ActivityId == activityId, cancellationToken);
        if (zip is not null)
            db.Entry(new ActivityRecordingFile { ActivityId = activityId, Zip = zip }).State = kept ? EntityState.Modified : EntityState.Added;
        else if (kept)
            await db.ActivityRecordingFiles.Where(f => f.ActivityId == activityId).ExecuteDeleteAsync(cancellationToken);
        await db.SaveChangesAsync(cancellationToken);
        // Each Activity carries its raw JSON and its recording; don't keep hundreds of them tracked.
        db.ChangeTracker.Clear();
    }

    private Task<Run?> NextRunWithoutDetailAsync(List<long> skip, CancellationToken cancellationToken) =>
        db.Runs
            .Include(r => r.BestEfforts)
            .Include(r => r.Splits)
            .AsSplitQuery()
            .Where(r => r.DetailFetchedAt == null && !skip.Contains(r.Id))
            .OrderByDescending(r => r.StartUtc)
            .FirstOrDefaultAsync(cancellationToken);

    private Task<ListedActivity?> NextListedActivityWithoutDetailAsync(List<long> skip, CancellationToken cancellationToken) =>
        db.ListedActivities
            .Where(a => a.DetailFetchedAt == null && !skip.Contains(a.Id))
            .OrderByDescending(a => a.StartUtc)
            .FirstOrDefaultAsync(cancellationToken);
}

public sealed class RunDetailsMissingException(int activities)
    : Exception($"Could not load the recording of {activities} {(activities == 1 ? "Activity" : "Activities")}; the next sync tries again.");
