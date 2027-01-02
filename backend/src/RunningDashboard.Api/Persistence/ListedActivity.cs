using System.Text.Json;
using RunningDashboard.Api.Garmin;

namespace RunningDashboard.Api.Persistence;

/// <summary>
/// A Ride or a Swim: an Activity that is only listed, in the Ride or Swim history. Listed Activities never count
/// toward the running figures. Which sport one is follows from its sport type (see <see cref="Sports"/>).
/// </summary>
public sealed class ListedActivity
{
    /// <summary>Garmin's activity id.</summary>
    public long Id { get; set; }

    public required string Name { get; set; }

    public required string SportType { get; set; }

    public DateTime StartUtc { get; set; }

    /// <summary>Wall-clock start time where the Activity happened.</summary>
    public DateTime StartLocal { get; set; }

    /// <summary>Metres.</summary>
    public double Distance { get; set; }

    /// <summary>Seconds in motion, as Garmin reckons them: a Ride's stops and a Swim's rests at the wall left out.</summary>
    public int MovingTime { get; set; }

    /// <summary>Seconds.</summary>
    public int ElapsedTime { get; set; }

    /// <summary>Metres.</summary>
    public double ElevationGain { get; set; }

    public required string RawSummaryJson { get; set; }

    /// <summary>When the Activity's recording was asked for; null while that is still to come.</summary>
    public DateTimeOffset? DetailFetchedAt { get; set; }

    /// <summary>
    /// The route as Google's encoded polyline, from the recording. None while that is still to come, and for an
    /// Activity without GPS, such as a Swim in a pool.
    /// </summary>
    public string? Route { get; set; }

    /// <summary>What its page shows beyond the columns, from the stored summary, read in one go.</summary>
    public ListedActivitySummary ReadSummary()
    {
        using var json = JsonDocument.Parse(RawSummaryJson);
        var activity = json.RootElement;
        return new ListedActivitySummary(
            ActivityJson.NumberIn(activity, "averageHR"),
            ActivityJson.NumberIn(activity, "maxHR"),
            ActivityJson.NumberIn(activity, "maxSpeed") * 3.6,
            ActivityJson.NumberIn(activity, "avgPower"),
            ActivityJson.NumberIn(activity, "averageBikingCadenceInRevPerMinute"));
    }

    /// <summary>
    /// Avg Speed: distance per Moving Time, in kilometres per hour. An Activity without Moving Time has none.
    /// </summary>
    public static double? AvgSpeedOf(int movingTime, double distance) => movingTime > 0 ? distance / 1000 / (movingTime / 3600.0) : null;

    /// <summary>
    /// Swim Pace: Moving Time per 100 metres, in seconds. An Activity without distance has none.
    /// </summary>
    public static double? SwimPaceOf(int movingTime, double distance) => distance > 0 ? movingTime / (distance / 100) : null;

    /// <param name="activity">A Ride or a Swim.</param>
    public static ListedActivity From(GarminActivity activity)
    {
        var listed = new ListedActivity { Id = activity.Id, Name = activity.Name, SportType = activity.SportType!, RawSummaryJson = activity.RawJson };
        listed.UpdateFrom(activity);
        return listed;
    }

    /// <summary>
    /// A Listed Activity from Garmin in the place of <paramref name="former"/>, the same one as another source had it:
    /// the name the Athlete gave it stays.
    /// </summary>
    public static ListedActivity Replacing(ListedActivity former, GarminActivity activity)
    {
        var listed = From(activity);
        listed.Name = former.Name;
        return listed;
    }

    /// <summary>Takes over the summary; if the distance changed, the route no longer fits, so the recording is fetched again.</summary>
    public void UpdateFrom(GarminActivity activity)
    {
        if (Distance != activity.Distance)
            DetailFetchedAt = null;

        // Only a name changed on Garmin Connect: an Activity from the time of Strava keeps the title it had there.
        if (activity.Name != ActivityJson.GarminNameIn(RawSummaryJson))
            Name = activity.Name;
        SportType = activity.SportType!;
        StartUtc = activity.StartUtc;
        StartLocal = activity.StartLocal;
        Distance = activity.Distance;
        MovingTime = activity.MovingTime;
        ElapsedTime = activity.ElapsedTime;
        ElevationGain = activity.ElevationGain;
        RawSummaryJson = activity.RawJson;
    }
}
