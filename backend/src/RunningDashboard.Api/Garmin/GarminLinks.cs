namespace RunningDashboard.Api.Garmin;

/// <summary>Links to the Athlete's pages on Garmin Connect.</summary>
public static class GarminLinks
{
    /// <summary>The Activity's page on Garmin Connect, by Garmin's activity id.</summary>
    public static string Activity(long id) => $"https://connect.garmin.com/app/activity/{id}";
}
