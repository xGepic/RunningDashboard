using System.IO.Compression;
using System.Text;
using Dynastream.Fit;
using RunningDashboard.Api.Persistence;

namespace RunningDashboard.Api.Garmin;

/// <summary>
/// What the watch recorded of one Activity, read from its FIT file: about one <see cref="Sample"/> a second. Garmin's
/// API has no splits, Best Efforts or route, so the dashboard reckons them from this.
/// </summary>
public sealed class ActivityRecording
{
    /// <summary>The distances Best Efforts are kept for, with the names Strava gave them and the dashboard shows.</summary>
    private static readonly (string Name, double Distance)[] BestEffortDistances =
    [
        ("400m", 400), ("1/2 mile", 805), ("1K", 1000), ("1 mile", 1609), ("2 mile", 3219), ("5K", 5000), ("10K", 10000),
        ("15K", 15000), ("10 mile", 16090), ("20K", 20000), ("Half-Marathon", 21097), ("30K", 30000), ("Marathon", 42195),
    ];

    private const double Kilometre = 1000;
    private const double Mile = 1609.344;

    /// <summary>Metres over which a Split's gradient is taken: long enough to even out the altitude's noise.</summary>
    private const double GradeWindow = 100;

    /// <summary>Metres a point may lie beside the drawn route before it is kept: about what GPS is good for.</summary>
    private const double RouteTolerance = 5;

    /// <summary>The samples with a distance, which never runs backwards, starting at zero.</summary>
    private readonly List<Sample> _samples;

    private readonly List<(double Latitude, double Longitude)> _positions;

    private ActivityRecording(List<Sample> samples, List<(double Latitude, double Longitude)> positions) =>
        (_samples, _positions) = (samples, positions);

    /// <param name="Elapsed">Seconds since the start, pauses included.</param>
    /// <param name="Timer">Seconds the watch's timer had run: pauses left out.</param>
    /// <param name="Distance">Metres so far.</param>
    /// <param name="Altitude">Metres above sea level; none without an altimeter.</param>
    /// <param name="HeartRate">Beats per minute; none without a heart-rate recording.</param>
    private readonly record struct Sample(double Elapsed, double Timer, double Distance, double? Altitude, double? HeartRate);

    /// <summary>
    /// Reads the recording Garmin sends for an Activity: a zip holding the FIT file (or the FIT file itself). Null if
    /// it cannot be read.
    /// </summary>
    public static ActivityRecording? Read(byte[] download)
    {
        try
        {
            using var fit = FitFileIn(download);
            return fit is null ? null : ReadFit(fit);
        }
        catch (Exception exception) when (exception is FitException or InvalidDataException)
        {
            return null;
        }
    }

    private static MemoryStream? FitFileIn(byte[] download)
    {
        if (download is not [(byte)'P', (byte)'K', ..])
            return new MemoryStream(download);

        using var zip = new ZipArchive(new MemoryStream(download));
        var entry = zip.Entries.FirstOrDefault(e => e.Name.EndsWith(".fit", StringComparison.OrdinalIgnoreCase));
        if (entry is null)
            return null;

        var fit = new MemoryStream();
        using (var content = entry.Open())
            content.CopyTo(fit);
        fit.Position = 0;
        return fit;
    }

    private static ActivityRecording ReadFit(Stream fit)
    {
        var samples = new List<Sample>();
        var positions = new List<(double, double)>();
        // FIT timestamps, in seconds: when the timer first started, when it was last stopped, and how long it stood still.
        long? start = null;
        long? pausedAt = null;
        long paused = 0;

        var decode = new Decode();
        decode.MesgEvent += (_, e) =>
        {
            if (e.mesg.Num == MesgNum.Event)
            {
                var timerEvent = new EventMesg(e.mesg);
                if (timerEvent.GetEvent() != Event.Timer || timerEvent.GetTimestamp()?.GetTimeStamp() is not { } timestamp)
                    return;

                long at = timestamp;

                if (timerEvent.GetEventType() == EventType.Start)
                {
                    start ??= at;
                    if (pausedAt is { } since)
                        paused += at - since;
                    pausedAt = null;
                }
                else if (timerEvent.GetEventType() is EventType.Stop or EventType.StopAll or EventType.StopDisable or EventType.StopDisableAll)
                {
                    pausedAt ??= at;
                }
            }
            else if (e.mesg.Num == MesgNum.Record)
            {
                var record = new RecordMesg(e.mesg);
                if (record.GetTimestamp()?.GetTimeStamp() is not { } timestamp)
                    return;

                long at = timestamp;
                start ??= at;
                if (record.GetPositionLat() is { } latitude && record.GetPositionLong() is { } longitude)
                    positions.Add((Degrees(latitude), Degrees(longitude)));
                // Never backwards: a watch may correct its distance by a few centimetres.
                if (record.GetDistance() is not { } distance || (samples.Count > 0 && distance < samples[^1].Distance))
                    return;

                var altitude = record.GetEnhancedAltitude() ?? record.GetAltitude();
                if (samples.Count == 0 && (distance > 0 || at > start))
                    samples.Add(new Sample(0, 0, 0, altitude, null));
                var timer = (pausedAt ?? at) - start.Value - paused;
                samples.Add(new Sample(Math.Max(0, at - start.Value), Math.Max(0, timer), distance, altitude, record.GetHeartRate()));
            }
        };
        decode.Read(fit);
        return new ActivityRecording(samples, positions);
    }

    /// <summary>FIT keeps positions in semicircles: 2^31 of them are 180°.</summary>
    private static double Degrees(int semicircles) => semicircles * (180.0 / 2147483648.0);

    public IReadOnlyList<Split> KilometreSplits() => Splits(SplitUnit.Kilometre, Kilometre);

    public IReadOnlyList<Split> MileSplits() => Splits(SplitUnit.Mile, Mile);

    /// <summary>
    /// The Activity cut every <paramref name="length"/> metres; the last Split is what is left. Times are whole seconds
    /// that add up to the Activity's.
    /// </summary>
    private List<Split> Splits(SplitUnit unit, double length)
    {
        var splits = new List<Split>();
        if (_samples.Count < 2)
            return splits;

        var total = _samples[^1].Distance;
        var cursor = 0;
        var from = PointAt(0, ref cursor);
        // A last Split under a metre is the distance's rounding, not a Split.
        for (var index = 1; index == 1 || total - from.Distance >= 1; index++)
        {
            var first = cursor;
            var to = PointAt(Math.Min(index * length, total), ref cursor);
            var timer = to.Timer - from.Timer;
            splits.Add(new Split
            {
                Unit = unit,
                Index = index,
                Distance = Math.Round(to.Distance - from.Distance, 1),
                MovingTime = Seconds(to.Timer) - Seconds(from.Timer),
                ElapsedTime = Seconds(to.Elapsed) - Seconds(from.Elapsed),
                ElevationDifference = to.Altitude is { } end && from.Altitude is { } begin ? Math.Round(end - begin, 1) : 0,
                HeartRate = HeartRateBetween(from.Distance, first, cursor),
                GradeAdjustedSpeed = timer > 0 ? FlatDistanceBetween(from.Distance, to.Distance) / timer : null,
            });
            from = to;
        }

        return splits;
    }

    private static int Seconds(double seconds) => (int)Math.Round(seconds);

    /// <summary>
    /// The recording at <paramref name="distance"/> metres, between the two samples around it. <paramref name="cursor"/>
    /// is left at the first sample at or past it, so asking for ever greater distances walks the samples once.
    /// </summary>
    private Sample PointAt(double distance, ref int cursor)
    {
        while (cursor < _samples.Count - 1 && _samples[cursor].Distance < distance)
            cursor++;
        var after = _samples[cursor];
        if (cursor == 0 || after.Distance <= distance)
            return after with { Distance = distance };

        var before = _samples[cursor - 1];
        var part = (distance - before.Distance) / (after.Distance - before.Distance);
        return new Sample(
            before.Elapsed + part * (after.Elapsed - before.Elapsed),
            before.Timer + part * (after.Timer - before.Timer),
            distance,
            before.Altitude + part * (after.Altitude - before.Altitude),
            null);
    }

    /// <summary>
    /// The average heart rate of the samples past <paramref name="from"/> metres, among those from
    /// <paramref name="first"/> to <paramref name="last"/>, each weighted by the time it stands for.
    /// </summary>
    private double? HeartRateBetween(double from, int first, int last)
    {
        double beats = 0, seconds = 0;
        for (var i = Math.Max(first, 1); i <= last; i++)
        {
            if (_samples[i].Distance <= from || _samples[i].HeartRate is not { } heartRate)
                continue;
            var time = _samples[i].Timer - _samples[i - 1].Timer;
            beats += heartRate * time;
            seconds += time;
        }

        return seconds > 0 ? Math.Round(beats / seconds, 1) : null;
    }

    /// <summary>
    /// The metres on the flat that cost as much as those from <paramref name="from"/> to <paramref name="to"/> with
    /// their ups and downs, by Minetti's cost of running on a gradient (J Appl Physiol 2002). Without altitude, the
    /// metres as they are.
    /// </summary>
    private double FlatDistanceBetween(double from, double to)
    {
        double flat = 0;
        var cursor = 0;
        var before = PointAt(from, ref cursor);
        while (before.Distance < to)
        {
            var after = PointAt(Math.Min(before.Distance + GradeWindow, to), ref cursor);
            var metres = after.Distance - before.Distance;
            // Minetti measured between 45% down and 45% up.
            var grade = before.Altitude is { } low && after.Altitude is { } high ? Math.Clamp((high - low) / metres, -0.45, 0.45) : 0;
            flat += metres * CostOfRunning(grade) / CostOfRunning(0);
            before = after;
        }

        return flat;
    }

    /// <summary>Joules per kilogram and metre at <paramref name="grade"/> (0.1 is 10% uphill).</summary>
    private static double CostOfRunning(double grade) =>
        155.4 * Math.Pow(grade, 5) - 30.4 * Math.Pow(grade, 4) - 43.3 * Math.Pow(grade, 3) + 46.3 * grade * grade + 19.5 * grade + 3.6;

    /// <summary>
    /// The fastest time over each standard distance the Activity is long enough for, by elapsed time: a pause within
    /// counts, as in a race.
    /// </summary>
    public IReadOnlyList<BestEffort> BestEfforts() =>
        [.. BestEffortDistances
            .Select(d => (d.Name, d.Distance, Time: FastestOver(d.Distance)))
            .Where(e => e.Time is not null)
            .Select(e => new BestEffort { Name = e.Name, Distance = e.Distance, ElapsedTime = Seconds(e.Time!.Value) })];

    /// <summary>
    /// The shortest elapsed time in which <paramref name="distance"/> metres were covered; none if the Activity is shorter.
    /// </summary>
    /// <remarks>shortcut: only stretches ending at a sample are tried, exact to the second at one sample a second; try those starting at one too if recordings get sparser.</remarks>
    private double? FastestOver(double distance)
    {
        double? fastest = null;
        var start = 0;
        for (var end = 1; end < _samples.Count; end++)
        {
            var from = _samples[end].Distance - distance;
            if (from < 0)
                continue;
            // The last sample at or before the stretch's start: after a pause there, not before it.
            while (_samples[start + 1].Distance <= from)
                start++;
            var (before, after) = (_samples[start], _samples[start + 1]);
            var part = after.Distance > before.Distance ? (from - before.Distance) / (after.Distance - before.Distance) : 0;
            var time = _samples[end].Elapsed - (before.Elapsed + part * (after.Elapsed - before.Elapsed));
            if (fastest is null || time < fastest)
                fastest = time;
        }

        return fastest;
    }

    /// <summary>
    /// The route as Google's encoded polyline, which the maps draw: the recorded positions without those that lie
    /// within <see cref="RouteTolerance"/> of the line through their neighbours. None for an Activity without GPS.
    /// </summary>
    public string? Route()
    {
        if (_positions.Count < 2)
            return null;

        // Douglas-Peucker: keep the point farthest from the line between two kept points, as long as it is too far.
        var keep = new bool[_positions.Count];
        keep[0] = keep[^1] = true;
        var stretches = new Stack<(int First, int Last)>([(0, _positions.Count - 1)]);
        while (stretches.TryPop(out var stretch))
        {
            var (farthest, distance) = (-1, RouteTolerance);
            for (var i = stretch.First + 1; i < stretch.Last; i++)
            {
                var beside = MetresBeside(_positions[i], _positions[stretch.First], _positions[stretch.Last]);
                if (beside > distance)
                    (farthest, distance) = (i, beside);
            }

            if (farthest < 0)
                continue;
            keep[farthest] = true;
            stretches.Push((stretch.First, farthest));
            stretches.Push((farthest, stretch.Last));
        }

        return Polyline(_positions.Where((_, i) => keep[i]));
    }

    /// <summary>How far <paramref name="point"/> lies from the straight line between two others, on a flat map around them.</summary>
    private static double MetresBeside((double Latitude, double Longitude) point, (double Latitude, double Longitude) from, (double Latitude, double Longitude) to)
    {
        const double MetresPerDegree = 111_320;
        var east = MetresPerDegree * Math.Cos(from.Latitude * Math.PI / 180);
        var (x, y) = ((point.Longitude - from.Longitude) * east, (point.Latitude - from.Latitude) * MetresPerDegree);
        var (dx, dy) = ((to.Longitude - from.Longitude) * east, (to.Latitude - from.Latitude) * MetresPerDegree);
        var length = dx * dx + dy * dy;
        var along = length > 0 ? Math.Clamp((x * dx + y * dy) / length, 0, 1) : 0;
        return Math.Sqrt(Math.Pow(x - along * dx, 2) + Math.Pow(y - along * dy, 2));
    }

    private static string Polyline(IEnumerable<(double Latitude, double Longitude)> positions)
    {
        var polyline = new StringBuilder();
        long lastLatitude = 0, lastLongitude = 0;
        foreach (var (latitude, longitude) in positions)
        {
            var (lat, lng) = ((long)Math.Round(latitude * 1e5, MidpointRounding.AwayFromZero), (long)Math.Round(longitude * 1e5, MidpointRounding.AwayFromZero));
            Append(lat - lastLatitude);
            Append(lng - lastLongitude);
            (lastLatitude, lastLongitude) = (lat, lng);
        }

        return polyline.ToString();

        void Append(long difference)
        {
            var bits = difference < 0 ? ~(difference << 1) : difference << 1;
            for (; bits >= 0x20; bits >>= 5)
                polyline.Append((char)((0x20 | (bits & 0x1f)) + 63));
            polyline.Append((char)(bits + 63));
        }
    }
}
