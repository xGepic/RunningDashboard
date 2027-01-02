namespace RunningDashboard.Api.Persistence;

/// <summary>
/// How the Athlete wants the dashboard shown (the Language, the Distance Unit, the Theme and which goals the Overview
/// shows), the Shoes' Maximum Distance and the current Shoe. There is at most one row; without it, the defaults apply.
/// </summary>
public sealed class AthleteSettings
{
    public const int SingletonId = 1;

    public const string Kilometres = "km";
    public const string Miles = "mi";

    public int Id { get; set; } = SingletonId;

    /// <summary>The Distance Unit: <see cref="Kilometres"/> or <see cref="Miles"/>. Everything is still stored in metres.</summary>
    public string DistanceUnit { get; set; } = Kilometres;

    /// <summary>Metres after which every Shoe is due to be retired.</summary>
    public double ShoeMaximumDistance { get; set; } = 700_000;

    /// <summary>The current Shoe, which every Run that comes in is logged with; none if the Athlete named none.</summary>
    public string? CurrentShoeId { get; set; }

    public const string Blue = "blue";
    public const string Teal = "teal";
    public const string Green = "green";
    public const string Orange = "orange";
    public const string Red = "red";
    public const string Pink = "pink";
    public const string Purple = "purple";

    /// <summary>The Theme, the dashboard's colours: <see cref="Blue"/> unless the Athlete picks another.</summary>
    public string Theme { get; set; } = Blue;

    /// <summary>Whether the Overview shows the Yearly Goal; a hidden goal is kept for when it is shown again.</summary>
    public bool ShowYearlyGoal { get; set; } = true;

    public const string English = "en";
    public const string German = "de";

    /// <summary>The dashboard's Language: <see cref="English"/> unless the Athlete picks <see cref="German"/>.</summary>
    public string Language { get; set; } = English;

    public static bool IsLanguage(string? language) => language is English or German;

    public static bool IsDistanceUnit(string? unit) => unit is Kilometres or Miles;

    public static bool IsTheme(string? theme) => theme is Blue or Teal or Green or Orange or Red or Pink or Purple;
}
