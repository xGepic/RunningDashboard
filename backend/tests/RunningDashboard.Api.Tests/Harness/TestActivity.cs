using System.Globalization;
using System.IO.Compression;
using System.Text.Json;
using Dynastream.Fit;
using DateTime = System.DateTime;

namespace RunningDashboard.Api.Tests.Harness;

/// <summary>
/// An Activity on Garmin for tests that need specific dates, distances or times. <see cref="ToJson"/> renders it the
/// way Garmin lists Activities, <see cref="ToRecordingZip"/> as the zip with the watch's FIT file, recorded so that the
/// given splits or Best Efforts come out of it; fields a test does not set get plausible values.
/// </summary>
/// <param name="StartLocal">Wall-clock start where the Activity happened.</param>
/// <param name="MovingTime">
/// Seconds, as the dashboard shows them: for a Run the time the watch's timer ran, for a Ride or Swim the time in motion.
/// </param>
/// <param name="SportType">The dashboard's sport type; rendered as the Garmin activity type that stands for it.</param>
/// <param name="UtcOffsetHours">Offset of that place from UTC, e.g. 2 for Vienna in summer, -4 for New York.</param>
/// <param name="BestEfforts">
/// Fastest times the recording yields: it is run that fast from the start, each stretch slower than the one before.
/// The other standard distances it is long enough for get a Best Effort too.
/// </param>
/// <param name="ElapsedTime">Seconds; the Moving Time unless a test sets it.</param>
/// <param name="TrainingLoad">Garmin's Training Load; none unless a test sets it.</param>
/// <param name="AverageHeartRate">Beats per minute; none (recorded without heart rate) unless a test sets it.</param>
/// <param name="AverageCadence">Steps per minute of both feet for a Run, pedal revolutions for a Ride; none unless a test sets it.</param>
/// <param name="Splits">The recording km by km, on the flat unless a split climbs; none unless a test sets them.</param>
/// <param name="Trainer">Recorded indoors, on a treadmill.</param>
/// <param name="StartLatLng">Where it started, latitude then longitude; none (recorded without GPS) unless a test sets it.</param>
/// <param name="MaxHeartRate">Beats per minute; none (recorded without heart rate) unless a test sets it.</param>
/// <param name="Route">The recorded positions as an encoded polyline; none (recorded without GPS) unless a test sets it.</param>
/// <param name="MaxSpeed">Metres per second, as Garmin sends it; none unless a test sets it.</param>
/// <param name="AveragePower">Watts; none (recorded without a power meter) unless a test sets it.</param>
/// <param name="Recorded">
/// Whether Garmin has a recording. Unless a test says so, only an Activity with Best Efforts, splits or a route has one.
/// </param>
public sealed record TestActivity(
    long Id,
    string Name,
    DateTime StartLocal,
    double Distance,
    int MovingTime,
    string SportType = "Run",
    double UtcOffsetHours = 2,
    double ElevationGain = 0,
    TestBestEffort[]? BestEfforts = null,
    int? ElapsedTime = null,
    int? TrainingLoad = null,
    double? AverageHeartRate = null,
    double? AverageCadence = null,
    TestSplit[]? Splits = null,
    bool Trainer = false,
    double[]? StartLatLng = null,
    double? MaxHeartRate = null,
    string? Route = null,
    double? MaxSpeed = null,
    double? AveragePower = null,
    bool? Recorded = null)
{
    /// <summary>Whose Activities Garmin lists.</summary>
    public const string AthleteName = "Alex Runner";

    /// <summary>Metres above sea level at the start of every recording.</summary>
    private const double StartAltitude = 200;

    public DateTime StartUtc => StartLocal.AddHours(-UtcOffsetHours);

    public bool HasRecording => Recorded ?? (BestEfforts is not null || Splits is not null || Route is not null);

    private bool IsRun => SportType is "Run" or "TrailRun" or "VirtualRun";

    public static string ToJson(IEnumerable<TestActivity> activities) =>
        JsonSerializer.Serialize(activities.Select(a => a.ToGarmin()));

    private Dictionary<string, object?> ToGarmin()
    {
        var (typeKey, typeId, parentTypeId) = SportType switch
        {
            "Run" when Trainer => ("treadmill_running", 18, 1),
            "Run" => ("running", 1, 17),
            "TrailRun" => ("trail_running", 6, 1),
            "VirtualRun" => ("virtual_run", 153, 1),
            "Ride" => ("cycling", 2, 17),
            "VirtualRide" => ("virtual_ride", 152, 2),
            "GravelRide" => ("gravel_cycling", 143, 2),
            "MountainBikeRide" => ("mountain_biking", 5, 2),
            "EBikeRide" => ("e_bike_fitness", 176, 2),
            "Swim" => ("lap_swimming", 27, 26),
            "OpenWaterSwim" => ("open_water_swimming", 28, 26),
            "Walk" => ("walking", 9, 17),
            "Hike" => ("hiking", 3, 17),
            _ => ("strength_training", 13, 29),
        };
        var elapsed = ElapsedTime ?? MovingTime;
        return new Dictionary<string, object?>
        {
            ["activityId"] = Id,
            ["activityName"] = Name,
            ["ownerFullName"] = AthleteName,
            ["activityType"] = new { typeId, typeKey, parentTypeId, isHidden = false },
            ["startTimeLocal"] = StartLocal.ToString("yyyy-MM-dd HH:mm:ss", CultureInfo.InvariantCulture),
            ["startTimeGMT"] = StartUtc.ToString("yyyy-MM-dd HH:mm:ss", CultureInfo.InvariantCulture),
            ["distance"] = Distance,
            // A Run's Moving Time is the timer's, which Garmin calls the duration; its own "moving" is a little less.
            // A Ride's or Swim's is Garmin's "moving", while the timer ran through the stops.
            ["duration"] = IsRun ? MovingTime : elapsed,
            ["movingDuration"] = IsRun ? Math.Max(0, MovingTime - 3) : MovingTime,
            ["elapsedDuration"] = elapsed,
            ["elevationGain"] = ElevationGain,
            ["averageHR"] = AverageHeartRate,
            ["maxHR"] = MaxHeartRate,
            ["averageRunningCadenceInStepsPerMinute"] = IsRun ? AverageCadence : null,
            ["averageBikingCadenceInRevPerMinute"] = IsRun ? null : AverageCadence,
            ["activityTrainingLoad"] = TrainingLoad,
            ["startLatitude"] = StartLatLng?[0],
            ["startLongitude"] = StartLatLng?[1],
            ["maxSpeed"] = MaxSpeed,
            ["avgPower"] = AveragePower,
            ["manufacturer"] = "GARMIN",
            ["lapCount"] = 1,
        };
    }

    /// <summary>The Activity in stretches of even speed, as the recording goes through them.</summary>
    private IEnumerable<TestSplit> Stretches()
    {
        if (Splits is not null)
            return Splits;
        if (BestEfforts is not { Length: > 0 })
            return [new TestSplit(Distance, MovingTime, AverageHeartRate)];

        var stretches = new List<TestSplit>();
        var (distance, time) = (0.0, 0);
        foreach (var effort in BestEfforts.OrderBy(e => e.Distance))
        {
            stretches.Add(new TestSplit(effort.Distance - distance, effort.ElapsedTime - time, AverageHeartRate));
            (distance, time) = (effort.Distance, effort.ElapsedTime);
        }

        // The rest is run in what is left of the Moving Time, but no faster than the stretch before, or a later
        // stretch of the recording would beat the given Best Efforts.
        if (Distance > distance)
        {
            var last = stretches[^1];
            var atLastSpeed = (int)Math.Ceiling((Distance - distance) * last.MovingTime / last.Distance);
            stretches.Add(new TestSplit(Distance - distance, Math.Max(atLastSpeed, MovingTime - time), AverageHeartRate));
        }

        return stretches;
    }

    /// <summary>The zip Garmin sends for the Activity: its FIT file, with a record a second.</summary>
    public byte[] ToRecordingZip()
    {
        var positions = Route is null ? [] : Positions(Route);
        var stretches = Stretches().ToList();
        var records = stretches.Sum(s => s.MovingTime) + 1;

        using var fit = new MemoryStream();
        var encode = new Encode(ProtocolVersion.V20);
        encode.Open(fit);
        var fileId = new FileIdMesg();
        fileId.SetType(Dynastream.Fit.File.Activity);
        fileId.SetManufacturer(Manufacturer.Development);
        fileId.SetTimeCreated(new Dynastream.Fit.DateTime(StartUtc));
        encode.Write(fileId);

        var (elapsed, distance, altitude, written) = (0, 0.0, StartAltitude, 0);
        WriteTimer(EventType.Start);
        WriteRecord(stretches[0].HeartRate);
        foreach (var stretch in stretches)
        {
            for (var second = 1; second <= stretch.MovingTime; second++)
            {
                elapsed++;
                (distance, altitude) = (distance + stretch.Distance / stretch.MovingTime, altitude + stretch.Climb / stretch.MovingTime);
                if (second == stretch.MovingTime)
                    distance = Math.Round(distance, 2);
                WriteRecord(stretch.HeartRate);
            }

            if (stretch.Pause > 0)
            {
                WriteTimer(EventType.StopAll);
                elapsed += stretch.Pause;
                WriteTimer(EventType.Start);
            }
        }

        WriteTimer(EventType.StopAll);
        encode.Close();

        using var zip = new MemoryStream();
        using (var archive = new ZipArchive(zip, ZipArchiveMode.Create, leaveOpen: true))
        {
            using var entry = archive.CreateEntry($"{Id}_ACTIVITY.fit").Open();
            entry.Write(fit.ToArray());
        }

        return zip.ToArray();

        void WriteTimer(EventType type)
        {
            var timer = new EventMesg();
            timer.SetTimestamp(new Dynastream.Fit.DateTime(StartUtc.AddSeconds(elapsed)));
            timer.SetEvent(Event.Timer);
            timer.SetEventType(type);
            encode.Write(timer);
        }

        void WriteRecord(double? heartRate)
        {
            var record = new RecordMesg();
            record.SetTimestamp(new Dynastream.Fit.DateTime(StartUtc.AddSeconds(elapsed)));
            record.SetDistance((float)distance);
            record.SetEnhancedAltitude((float)altitude);
            if (heartRate is { } beats)
                record.SetHeartRate((byte)beats);
            // The positions spread over the recording in order, each held for a while, as if standing there.
            if (positions.Count > 0)
            {
                var (latitude, longitude) = positions[Math.Min(written * positions.Count / records, positions.Count - 1)];
                record.SetPositionLat(Semicircles(latitude));
                record.SetPositionLong(Semicircles(longitude));
            }

            written++;
            encode.Write(record);
        }
    }

    private static int Semicircles(double degrees) => (int)Math.Round(degrees * (2147483648.0 / 180));

    /// <summary>The positions of an encoded polyline (Google's format).</summary>
    private static List<(double Latitude, double Longitude)> Positions(string polyline)
    {
        var positions = new List<(double, double)>();
        var (index, latitude, longitude) = (0, 0, 0);
        while (index < polyline.Length)
        {
            latitude += Next();
            longitude += Next();
            positions.Add((latitude / 1e5, longitude / 1e5));
        }

        return positions;

        int Next()
        {
            var (bits, shift, chunk) = (0, 0, 0);
            do
            {
                chunk = polyline[index++] - 63;
                bits |= (chunk & 0x1f) << shift;
                shift += 5;
            }
            while (chunk >= 0x20);
            return (bits & 1) != 0 ? ~(bits >> 1) : bits >> 1;
        }
    }
}

/// <summary>The fastest time over a standard distance within a <see cref="TestActivity"/>.</summary>
/// <param name="Name">The distance's name, e.g. "5K" or "Half-Marathon".</param>
public sealed record TestBestEffort(string Name, double Distance, int ElapsedTime);

/// <summary>One km split of a <see cref="TestActivity"/>'s recording, run at an even speed.</summary>
/// <param name="Distance">Metres.</param>
/// <param name="MovingTime">Seconds.</param>
/// <param name="HeartRate">Beats per minute.</param>
/// <param name="Climb">Metres it rises, evenly; negative downhill.</param>
/// <param name="Pause">Seconds the timer is stopped at its end.</param>
public sealed record TestSplit(double Distance, int MovingTime, double? HeartRate = null, double Climb = 0, int Pause = 0);
