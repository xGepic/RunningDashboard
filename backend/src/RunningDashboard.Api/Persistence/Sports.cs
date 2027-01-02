namespace RunningDashboard.Api.Persistence;

/// <summary>
/// The sports the dashboard keeps: running, and Rides and Swims, which are only listed. Every other Activity is
/// ignored. The sport types are the dashboard's own names; <see cref="Of"/> gives the one for a Garmin activity type.
/// </summary>
public static class Sports
{
    /// <summary>Road, trail and virtual.</summary>
    public static readonly string[] Runs = ["Run", "TrailRun", VirtualRun];

    /// <summary>A Run in an app such as Zwift; like one on a treadmill, its Pace is unreliable.</summary>
    public const string VirtualRun = "VirtualRun";

    /// <summary>Road, virtual, gravel and mountain bike; e-bike rides are not Rides.</summary>
    public static readonly string[] Rides = ["Ride", VirtualRide, "GravelRide", "MountainBikeRide"];

    /// <summary>A Ride on a trainer in an app such as Zwift; the other Rides are outdoor ones.</summary>
    public const string VirtualRide = "VirtualRide";

    /// <summary>In a pool or open water.</summary>
    public static readonly string[] Swims = ["Swim"];

    public static bool IsRun(string? sportType) => Runs.Contains(sportType);

    public static bool IsListed(string? sportType) => Rides.Contains(sportType) || Swims.Contains(sportType);

    // Garmin's activity types form a tree; these are the ids of the three branches the dashboard keeps.
    private const int GarminRunning = 1;
    private const int GarminCycling = 2;
    private const int GarminSwimming = 26;

    /// <summary>
    /// The sport type of a Garmin activity type, by its key and its place in Garmin's tree of types; none for a sport
    /// the dashboard does not keep.
    /// </summary>
    public static string? Of(string typeKey, int typeId, int? parentTypeId)
    {
        bool Is(int branch) => typeId == branch || parentTypeId == branch;
        if (Is(GarminRunning))
            return typeKey switch { "trail_running" => "TrailRun", "virtual_run" => VirtualRun, _ => "Run" };
        if (Is(GarminCycling))
        {
            return typeKey switch
            {
                "virtual_ride" or "indoor_cycling" => VirtualRide,
                "gravel_cycling" => "GravelRide",
                "mountain_biking" => "MountainBikeRide",
                _ when typeKey.StartsWith("e_bike", StringComparison.Ordinal) => null,
                _ => "Ride",
            };
        }

        return Is(GarminSwimming) ? "Swim" : null;
    }
}
