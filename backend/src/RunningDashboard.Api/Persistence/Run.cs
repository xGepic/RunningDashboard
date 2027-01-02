using RunningDashboard.Api.Garmin;

namespace RunningDashboard.Api.Persistence;

/// <summary>
/// A Garmin activity with a running sport type (see <see cref="Sports.Runs"/>). Rides and Swims are stored apart (see <see cref="ListedActivity"/>); other Activities never.
/// </summary>
public sealed class Run
{
    /// <summary>Garmin's activity id.</summary>
    public long Id { get; set; }

    public required string Name { get; set; }

    public required string SportType { get; set; }

    public DateTime StartUtc { get; set; }

    /// <summary>Wall-clock start time where the Run happened; decides its Training Week.</summary>
    public DateTime StartLocal { get; set; }

    /// <summary>Metres.</summary>
    public double Distance { get; set; }

    /// <summary>Seconds the watch's timer ran: pauses, by hand or automatic, left out.</summary>
    public int MovingTime { get; set; }

    /// <summary>Seconds.</summary>
    public int ElapsedTime { get; set; }

    /// <summary>Metres.</summary>
    public double ElevationGain { get; set; }

    /// <summary>Garmin's Training Load; none for a Run from before Garmin reckoned it (October 2025), or without heart rate.</summary>
    public double? TrainingLoad { get; set; }

    /// <summary>Beats per minute; none for a Run recorded without heart rate.</summary>
    public double? AverageHeartRate { get; set; }

    /// <summary>Cadence: steps per minute, both feet together; none for a Run recorded without it.</summary>
    public double? Cadence { get; set; }

    /// <summary>Recorded indoors, on a treadmill.</summary>
    public bool Trainer { get; set; }

    /// <summary>On a treadmill or virtual: its Pace is unreliable, so it is no Fitness Run.</summary>
    public bool IsTreadmill => IsTreadmillRun(Trainer, SportType);

    public static bool IsTreadmillRun(bool trainer, string sportType) => trainer || sportType == Sports.VirtualRun;

    /// <summary>The Shoe it was run in, if any: the current Shoe when the Run came in, unless the Athlete picked another.</summary>
    public string? ShoeId { get; set; }

    /// <summary>
    /// Air temperature in °C halfway through the Run, from Open-Meteo's weather history at its start; null until it is
    /// looked up, and for a Run without one (see <see cref="WeatherLocation"/>).
    /// </summary>
    public double? Temperature { get; set; }

    /// <summary>Halfway through the Run, in UTC: when its temperature is looked up.</summary>
    public DateTime MidpointUtc => StartUtc.AddSeconds(ElapsedTime / 2.0);

    /// <summary>Where the Run started; none for a Run without GPS.</summary>
    public double? StartLatitude { get; set; }

    /// <inheritdoc cref="StartLatitude"/>
    public double? StartLongitude { get; set; }

    /// <summary>
    /// Where the Run started, for looking up the weather. None for a Run without GPS, and for one on a treadmill,
    /// where the weather outside does not matter.
    /// </summary>
    public (double Latitude, double Longitude)? WeatherLocation =>
        !IsTreadmill && StartLatitude is { } latitude && StartLongitude is { } longitude ? (latitude, longitude) : null;

    public required string RawSummaryJson { get; set; }

    /// <summary>When the Run's recording was asked for; null while that is still to come.</summary>
    public DateTimeOffset? DetailFetchedAt { get; set; }

    /// <summary>Whether Garmin had a recording that could be read; Best Efforts, splits and the route come from it.</summary>
    public bool HasRecording { get; set; }

    /// <summary>
    /// The route as Google's encoded polyline, from the recording. None while that is still to come, and for a Run
    /// without GPS, e.g. on a treadmill.
    /// </summary>
    public string? Route { get; set; }

    public List<BestEffort> BestEfforts { get; } = [];

    public List<Split> Splits { get; } = [];

    /// <summary>
    /// Pace: Moving Time per kilometre, in seconds. A Run without distance has none.
    /// </summary>
    public static double? PaceOf(int movingTime, double distance) => PerKilometre(movingTime, distance);

    /// <summary>Seconds per kilometre for <paramref name="seconds"/> over <paramref name="distance"/> metres.</summary>
    public static double? PerKilometre(int seconds, double distance) => distance > 0 ? seconds / (distance / 1000) : null;

    public RunDetailStatus DetailStatus => (DetailFetchedAt, HasRecording) switch
    {
        (null, _) => RunDetailStatus.Pending,
        (_, false) => RunDetailStatus.Unavailable,
        _ => RunDetailStatus.Loaded,
    };

    /// <param name="activity">One with a running sport type.</param>
    public static Run From(GarminActivity activity)
    {
        var run = new Run { Id = activity.Id, Name = activity.Name, SportType = activity.SportType!, RawSummaryJson = activity.RawJson };
        run.UpdateFrom(activity);
        return run;
    }

    /// <summary>
    /// A Run from Garmin in the place of <paramref name="former"/>, the same Run as another source had it: what the
    /// Athlete gave it stays (its name, its Shoe), and so does its temperature.
    /// </summary>
    public static Run Replacing(Run former, GarminActivity activity)
    {
        var run = From(activity);
        run.Name = former.Name;
        run.ShoeId = former.ShoeId;
        run.Temperature = former.Temperature;
        return run;
    }

    /// <summary>
    /// Replaces Best Efforts, splits and the route with those reckoned from the recording; null when Garmin has none
    /// that can be read.
    /// </summary>
    public void UseRecording(ActivityRecording? recording, DateTimeOffset now)
    {
        DetailFetchedAt = now;
        HasRecording = recording is not null;
        Route = recording?.Route();
        BestEfforts.Clear();
        Splits.Clear();
        if (recording is null)
            return;

        BestEfforts.AddRange(recording.BestEfforts());
        Splits.AddRange(recording.KilometreSplits());
        Splits.AddRange(recording.MileSplits());
    }

    /// <summary>
    /// Takes over the summary. If the distance or times changed (e.g. the Athlete cropped the Activity on Garmin
    /// Connect), Best Efforts and splits no longer fit, so the recording is fetched again.
    /// </summary>
    public void UpdateFrom(GarminActivity activity)
    {
        if (Distance != activity.Distance || MovingTime != activity.TimerTime || ElapsedTime != activity.ElapsedTime)
            DetailFetchedAt = null;

        // Only a name changed on Garmin Connect: a Run from the time of Strava keeps the title it had there.
        if (activity.Name != ActivityJson.GarminNameIn(RawSummaryJson))
            Name = activity.Name;
        SportType = activity.SportType!;
        StartUtc = activity.StartUtc;
        StartLocal = activity.StartLocal;
        Distance = activity.Distance;
        MovingTime = activity.TimerTime;
        ElapsedTime = activity.ElapsedTime;
        ElevationGain = activity.ElevationGain;
        TrainingLoad = activity.TrainingLoad;
        AverageHeartRate = activity.AverageHeartRate;
        Cadence = activity.Cadence;
        Trainer = activity.Trainer;
        StartLatitude = activity.StartLatitude;
        StartLongitude = activity.StartLongitude;
        RawSummaryJson = activity.RawJson;
    }
}
