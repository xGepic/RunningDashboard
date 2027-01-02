namespace RunningDashboard.Api.Tests.Harness;

/// <summary>
/// The Athlete's Activities on Garmin that many tests start from, against the test clock's Fri 9 Oct 2026: five Runs
/// (two of them recorded), a Ride, a walk and a strength session, which the dashboard does not keep.
/// </summary>
public static class TestActivities
{
    /// <summary>Google's polyline example, standing in for a real route: three positions far apart.</summary>
    public const string ExampleRoute = "_p~iF~ps|U_ulLnnqC_mqNvxq`@";

    /// <summary>Tue 6 Oct 2026, 5.08 km with a recording: six km splits with heart rate, a little up and down, and a route.</summary>
    public static readonly TestActivity EveningRun = new(
        20479305419, "Evening Run", new DateTime(2026, 10, 6, 20, 35, 26), 5081.2, 2096, ElevationGain: 11, TrainingLoad: 16,
        AverageHeartRate: 151.3, MaxHeartRate: 168, AverageCadence: 151.6, StartLatLng: [48.3843, 16.2077], MaxSpeed: 3.46, Route: ExampleRoute,
        Splits:
        [
            new(1000, 410, 146, 1.2), new(1000, 415, 150, -0.8), new(1000, 412, 152, 2), new(1000, 408, 154, -1.4),
            new(1000, 418, 155, 0.6), new(81.2, 33, 156, -0.2),
        ]);

    public static readonly TestActivity MorningRide = new(
        20462211873, "Morning Ride", new DateTime(2026, 10, 5, 9, 12, 3), 21534, 3120, "Ride", ElevationGain: 64, ElapsedTime: 3410,
        AverageHeartRate: 128.4, MaxHeartRate: 151, MaxSpeed: 11.2);

    /// <summary>Sat 3 Oct 2026, 4.51 km with a recording, without GPS: five km splits.</summary>
    public static readonly TestActivity LaufAmNachmittag = new(
        20436100848, "Lauf am Nachmittag", new DateTime(2026, 10, 3, 17, 43, 43), 4513.7, 1885, ElevationGain: 11, TrainingLoad: 16,
        AverageHeartRate: 150.1, MaxHeartRate: 163, AverageCadence: 152.6, MaxSpeed: 3.16,
        Splits: [new(1000, 415, 144), new(1000, 418, 149), new(1000, 420, 152), new(1000, 417, 153), new(513.7, 215, 154)]);

    public static readonly TestActivity EveningWalk = new(
        20410987654, "Evening Walk", new DateTime(2026, 10, 1, 19, 2, 10), 3210.5, 2390, "Walk", ElevationGain: 8, ElapsedTime: 2502,
        AverageHeartRate: 98.2, MaxHeartRate: 112, MaxSpeed: 1.9);

    /// <summary>Sun 27 Sep 2026: the marathon, 42.58 km.</summary>
    public static readonly TestActivity Finisher = new(
        20351282630, "Finisher.", new DateTime(2026, 9, 27, 9, 47, 0), 42582.8, 18043, ElevationGain: 203, ElapsedTime: 18178, TrainingLoad: 487,
        AverageHeartRate: 158.7, MaxHeartRate: 181, AverageCadence: 153, MaxSpeed: 8.74);

    /// <summary>Thu 24 Sep 2026, on a treadmill.</summary>
    public static readonly TestActivity TreadmillIntervals = new(
        20312345678, "Treadmill intervals", new DateTime(2026, 9, 24, 18, 5, 0), 6000, 2280, Trainer: true, TrainingLoad: 31,
        AverageHeartRate: 156, MaxHeartRate: 174, MaxSpeed: 3.33);

    /// <summary>Mon 21 Sep 2026, a trail run.</summary>
    public static readonly TestActivity WienerwaldTrail = new(
        20287654321, "Wienerwald trail", new DateTime(2026, 9, 21, 8, 30, 12), 12105.4, 5940, "TrailRun", ElevationGain: 412, ElapsedTime: 6312,
        TrainingLoad: 64, AverageHeartRate: 149.5, MaxHeartRate: 172, AverageCadence: 148.4, MaxSpeed: 4.1);

    public static readonly TestActivity Strength = new(20265432109, "Strength", new DateTime(2026, 9, 19, 18, 0, 0), 0, 1800, "WeightTraining");

    /// <summary>Evening Run, Morning Ride, Lauf am Nachmittag and Evening Walk: everything since 1 Oct 2026.</summary>
    public static readonly TestActivity[] Recent = [EveningRun, MorningRide, LaufAmNachmittag, EveningWalk];

    /// <summary>All eight, newest first; the five Runs are Evening Run, Lauf am Nachmittag, Finisher., Treadmill intervals and Wienerwald trail.</summary>
    public static readonly TestActivity[] All = [.. Recent, Finisher, TreadmillIntervals, WienerwaldTrail, Strength];
}
