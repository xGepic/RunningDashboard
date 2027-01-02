namespace RunningDashboard.Api.Shoes;

/// <param name="Distance">Metres: those of the stored Runs logged with this Shoe.</param>
/// <param name="Current">The current Shoe, which every Run that comes in is logged with.</param>
/// <param name="Runs">Stored Runs logged with this Shoe.</param>
/// <param name="LastRun">Local start of the latest of those Runs.</param>
/// <param name="RecentDistance">Metres of those Runs in the last <see cref="ShoeEndpoints.RecentWeeks"/> weeks, today included.</param>
internal sealed record ShoeResponse(string Id, string Name, double Distance, bool Retired, bool Current, int Runs, DateTime? LastRun, double RecentDistance);

internal sealed record NewShoeRequest(string? Name);

/// <summary>What to change of a Shoe; what is left out stays as it is.</summary>
internal sealed record ShoeRequest(string? Name, bool? Retired);

/// <param name="ShoeId">The Shoe the Run was run in; none to log it with no Shoe.</param>
internal sealed record RunShoeRequest(string? ShoeId);
