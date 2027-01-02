using System.Text.Json;

namespace RunningDashboard.Api.Persistence;

/// <summary>Reads what is not in its own column from an Activity's stored summary, as Garmin listed it.</summary>
internal static class ActivityJson
{
    /// <summary>The number <paramref name="property"/>; none if Garmin sent none.</summary>
    public static double? NumberIn(JsonElement activity, string property) =>
        activity.TryGetProperty(property, out var value) && value.ValueKind == JsonValueKind.Number ? value.GetDouble() : null;

    /// <summary>
    /// The name Garmin had for the Activity when <paramref name="summaryJson"/> was stored; none in a summary from the
    /// time of Strava.
    /// </summary>
    public static string? GarminNameIn(string summaryJson) => TextIn(summaryJson, "activityName");

    /// <summary>The Athlete's full name, which Garmin sends with each Activity; none in a summary from the time of Strava.</summary>
    public static string? AthleteNameIn(string summaryJson) => TextIn(summaryJson, "ownerFullName");

    private static string? TextIn(string summaryJson, string property)
    {
        using var json = JsonDocument.Parse(summaryJson);
        return json.RootElement.TryGetProperty(property, out var text) && text.ValueKind == JsonValueKind.String ? text.GetString() : null;
    }

    /// <summary>
    /// Whether <paramref name="summaryJson"/> is one Garmin listed. Otherwise the Activity is from the time of Strava
    /// and Garmin never had it, e.g. one recorded with Strava's own app.
    /// </summary>
    public static bool IsFromGarmin(string summaryJson)
    {
        using var json = JsonDocument.Parse(summaryJson);
        return json.RootElement.TryGetProperty("activityId", out _);
    }
}
