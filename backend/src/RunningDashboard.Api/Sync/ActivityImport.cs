using Microsoft.EntityFrameworkCore;
using RunningDashboard.Api.Garmin;
using RunningDashboard.Api.Persistence;

namespace RunningDashboard.Api.Sync;

/// <summary>
/// Brings the stored Runs and Listed Activities (Rides and Swims) up to date with the Athlete's Activities on Garmin.
/// The first import takes in the whole history; later syncs list only the most recent Activities, one request, and
/// within the time those span add what is new, take over edits and remove what is gone (ADR 0002).
/// </summary>
public sealed class ActivityImport(AppDbContext db, GarminClient garmin)
{
    public async Task ImportAsync(CancellationToken cancellationToken)
    {
        var state = await db.GetSyncStateAsync(cancellationToken);
        var wholeHistory = !state.InitialImportCompleted;

        var listed = new List<GarminActivity>();
        for (var start = 0; ; start += GarminClient.PageSize)
        {
            var page = await garmin.ListActivitiesAsync(start, cancellationToken);
            listed.AddRange(page);
            if (!wholeHistory || page.Count < GarminClient.PageSize)
                break;
        }

        // An empty list removes nothing: an account without Activities has nothing to remove either.
        if (listed.Count > 0)
            await StoreAsync(listed, wholeHistory, cancellationToken);
        state.InitialImportCompleted = true;
        await db.SaveChangesAsync(cancellationToken);
    }

    /// <summary>
    /// Makes the stored Activities match <paramref name="listed"/> within the time it spans (all time for the whole
    /// history): adds and updates the Runs and Listed Activities among them, and removes stored ones that have changed
    /// sport or are no longer on Garmin. Older ones are never touched, and neither is one Garmin never had: an
    /// Activity from the time of Strava that was recorded another way.
    /// </summary>
    private async Task StoreAsync(List<GarminActivity> listed, bool wholeHistory, CancellationToken cancellationToken)
    {
        var ids = listed.Select(a => a.Id).ToList();
        var oldest = listed.Min(a => a.StartUtc);
        // A second earlier than the oldest: one that started then may be the same Activity as another source had it.
        var from = oldest.AddSeconds(-1);
        var runs = await db.Runs.Where(r => wholeHistory || ids.Contains(r.Id) || r.StartUtc >= from).ToListAsync(cancellationToken);
        var others = await db.ListedActivities.Where(a => wholeHistory || ids.Contains(a.Id) || a.StartUtc >= from).ToListAsync(cancellationToken);
        var currentShoe = await db.AthleteSettings.Select(s => s.CurrentShoeId).SingleOrDefaultAsync(cancellationToken);

        var keptRuns = new HashSet<Run>();
        var keptOthers = new HashSet<ListedActivity>();
        foreach (var activity in listed)
        {
            if (Sports.IsRun(activity.SportType))
            {
                if (runs.FirstOrDefault(r => r.Id == activity.Id) is { } run)
                {
                    run.UpdateFrom(activity);
                    keptRuns.Add(run);
                }
                else if (runs.FirstOrDefault(r => IsSameStart(r.StartUtc, activity) && !ids.Contains(r.Id)) is { } former)
                {
                    db.Runs.Add(Run.Replacing(former, activity));
                    db.Runs.Remove(former);
                    runs.Remove(former);
                }
                else
                {
                    run = Run.From(activity);
                    run.ShoeId = currentShoe;
                    db.Runs.Add(run);
                }
            }
            else if (Sports.IsListed(activity.SportType))
            {
                if (others.FirstOrDefault(a => a.Id == activity.Id) is { } other)
                {
                    other.UpdateFrom(activity);
                    keptOthers.Add(other);
                }
                else if (others.FirstOrDefault(a => IsSameStart(a.StartUtc, activity) && !ids.Contains(a.Id)) is { } former)
                {
                    db.ListedActivities.Add(ListedActivity.Replacing(former, activity));
                    db.ListedActivities.Remove(former);
                    others.Remove(former);
                }
                else
                {
                    db.ListedActivities.Add(ListedActivity.From(activity));
                }
            }
        }

        // One listed with another sport is gone. One missing from the list is gone only if it started strictly after
        // the oldest listed Activity: one in that same second may simply be the next, unlisted.
        bool IsGone(long id, DateTime startUtc, string summaryJson) =>
            (wholeHistory || ids.Contains(id) || startUtc > oldest) && ActivityJson.IsFromGarmin(summaryJson);
        var goneRuns = runs.Where(r => !keptRuns.Contains(r) && IsGone(r.Id, r.StartUtc, r.RawSummaryJson)).ToList();
        var goneOthers = others.Where(a => !keptOthers.Contains(a) && IsGone(a.Id, a.StartUtc, a.RawSummaryJson)).ToList();
        db.Runs.RemoveRange(goneRuns);
        db.ListedActivities.RemoveRange(goneOthers);
        // Only those whose id is gone for good: one that changed sport keeps its recording for its new place.
        var goneIds = goneRuns.Select(r => r.Id).Concat(goneOthers.Select(a => a.Id)).Except(ids).ToList();
        var recorded = await db.ActivityRecordingFiles.Where(f => goneIds.Contains(f.ActivityId)).Select(f => f.ActivityId).ToListAsync(cancellationToken);
        // By id alone, without loading the recordings to delete them.
        db.ActivityRecordingFiles.RemoveRange(recorded.Select(id => new ActivityRecordingFile { ActivityId = id, Zip = [] }));
    }

    /// <summary>
    /// Whether a stored Activity that started at <paramref name="startUtc"/> is <paramref name="activity"/> as another
    /// source had it: Strava's start is Garmin's, at most a second later.
    /// </summary>
    private static bool IsSameStart(DateTime startUtc, GarminActivity activity) =>
        Math.Abs((startUtc - activity.StartUtc).TotalSeconds) <= 1;
}
