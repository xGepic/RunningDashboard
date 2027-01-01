using System.Text.Json.Serialization;

namespace RunningDashboard.Api.Persistence;

/// <summary>
/// What the Athlete intends to do during a Goal Race's Training Block: Pace Zones, and Phases of Training Weeks with a
/// Plan Day for every day. The weeks are counted from the plan's first, not dated, so moving the Goal Race moves the
/// plan. It is stored whole with its Goal Race, and replaced whole when it changes.
/// </summary>
/// <param name="Phases">First to last; the last week of the last Phase is the Race Week.</param>
public sealed record TrainingPlan(IReadOnlyList<PaceZone> PaceZones, IReadOnlyList<Phase> Phases)
{
    /// <summary>Training Weeks, including the Race Week; it is the Training Block's length.</summary>
    [JsonIgnore]
    public int Length => Phases.Sum(p => p.Weeks.Count);
}
