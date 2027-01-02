namespace RunningDashboard.Api.Persistence;

/// <summary>A Listed Activity's figures from its stored summary.</summary>
/// <param name="AverageHeartRate">Beats per minute; none without a heart-rate recording.</param>
/// <param name="MaxHeartRate">Beats per minute; none without a heart-rate recording.</param>
/// <param name="MaxSpeed">Kilometres per hour; none if Garmin sent none.</param>
/// <param name="AveragePower">Watts, measured with a power meter or by a trainer; none without one.</param>
/// <param name="AverageCadence">Pedal revolutions per minute for a Ride; none without a cadence sensor.</param>
public sealed record ListedActivitySummary(
    double? AverageHeartRate,
    double? MaxHeartRate,
    double? MaxSpeed,
    double? AveragePower,
    double? AverageCadence);
