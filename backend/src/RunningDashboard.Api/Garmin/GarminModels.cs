using System.Globalization;
using RunningDashboard.Api.Persistence;

namespace RunningDashboard.Api.Garmin;

// Garmin's JSON as GarminClient reads it (camelCase on the wire). Only the client uses these.

internal sealed record ActivityResponse(
    long ActivityId,
    string? ActivityName,
    ActivityTypeResponse ActivityType,
    string StartTimeGMT,
    string StartTimeLocal,
    double? Distance,
    double? Duration,
    double? MovingDuration,
    double? ElapsedDuration,
    double? ElevationGain,
    double? ActivityTrainingLoad,
    double? AverageHR,
    double? AverageRunningCadenceInStepsPerMinute,
    double? StartLatitude,
    double? StartLongitude)
{
    private const string TimeFormat = "yyyy-MM-dd HH:mm:ss";

    public GarminActivity ToActivity(string rawJson)
    {
        var timerTime = Duration ?? 0;
        return new GarminActivity(
            ActivityId,
            ActivityName ?? "Activity",
            Sports.Of(ActivityType.TypeKey, ActivityType.TypeId, ActivityType.ParentTypeId),
            ActivityType.TypeKey is "treadmill_running" or "indoor_running",
            DateTime.SpecifyKind(DateTime.ParseExact(StartTimeGMT, TimeFormat, CultureInfo.InvariantCulture), DateTimeKind.Utc),
            DateTime.ParseExact(StartTimeLocal, TimeFormat, CultureInfo.InvariantCulture),
            Distance ?? 0,
            Seconds(timerTime),
            Seconds(MovingDuration ?? timerTime),
            Seconds(ElapsedDuration ?? timerTime),
            ElevationGain ?? 0,
            ActivityTrainingLoad,
            AverageHR,
            AverageRunningCadenceInStepsPerMinute,
            StartLatitude,
            StartLongitude,
            rawJson);
    }

    private static int Seconds(double seconds) => (int)Math.Round(seconds);
}

internal sealed record ActivityTypeResponse(string TypeKey, int TypeId, int? ParentTypeId);

// What GarminClient hands to the rest of the app.

/// <summary>
/// An Activity as Garmin lists it; <see cref="RawJson"/> is the untouched JSON for later re-derivation.
/// </summary>
/// <param name="SportType">The dashboard's sport type (see <see cref="Sports"/>); none for a sport it does not keep.</param>
/// <param name="Trainer">A Run recorded indoors, on a treadmill.</param>
/// <param name="TimerTime">Seconds the watch's timer ran: pauses, by hand or automatic, left out.</param>
/// <param name="MovingTime">Seconds in motion, as Garmin reckons them afterwards.</param>
/// <param name="ElapsedTime">Seconds from start to finish, pauses included.</param>
/// <param name="TrainingLoad">Garmin's Training Load; none for an Activity from before Garmin reckoned it, or without heart rate.</param>
/// <param name="AverageHeartRate">Beats per minute; none without a heart-rate recording.</param>
/// <param name="Cadence">Steps per minute of a Run, both feet together.</param>
/// <param name="StartLatitude">Where it started; none for an Activity recorded without GPS.</param>
public sealed record GarminActivity(
    long Id,
    string Name,
    string? SportType,
    bool Trainer,
    DateTime StartUtc,
    DateTime StartLocal,
    double Distance,
    int TimerTime,
    int MovingTime,
    int ElapsedTime,
    double ElevationGain,
    double? TrainingLoad,
    double? AverageHeartRate,
    double? Cadence,
    double? StartLatitude,
    double? StartLongitude,
    string RawJson);
