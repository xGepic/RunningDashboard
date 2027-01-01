namespace RunningDashboard.Api.Training;

public static class TrainingCalendar
{
    /// <summary>The Long Run: the longest Run; of equally long ones, the one that took longer.</summary>
    public static RunSummary? LongRunOf(IEnumerable<RunSummary> runs) =>
        runs.OrderByDescending(r => r.Distance).ThenByDescending(r => r.MovingTime).ThenBy(r => r.Id).FirstOrDefault();
}
