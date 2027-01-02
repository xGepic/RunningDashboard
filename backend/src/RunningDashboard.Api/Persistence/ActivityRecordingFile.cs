namespace RunningDashboard.Api.Persistence;

/// <summary>
/// An Activity's recording as Garmin sent it: a zip holding the watch's FIT file. Kept so that what is reckoned from
/// it can be reckoned again without asking Garmin.
/// </summary>
public sealed class ActivityRecordingFile
{
    /// <summary>Garmin's activity id, of a Run or a Listed Activity.</summary>
    public long ActivityId { get; set; }

    public required byte[] Zip { get; set; }
}
