using System.Numerics;

namespace RunningDashboard.Api.Training;

/// <summary>
/// A Training Week: Monday to Sunday. A Run belongs to the week of its local start date, so a Run late on Sunday,
/// or one abroad, counts where and when it was run.
/// </summary>
/// <param name="Start">The Monday.</param>
public readonly record struct TrainingWeek(DateOnly Start)
{
    public static TrainingWeek Of(DateOnly date) => new(date.AddDays(-(((int)date.DayOfWeek + 6) % 7)));

    public static TrainingWeek Of(DateTime startLocal) => Of(DateOnly.FromDateTime(startLocal));

    /// <summary>The Sunday.</summary>
    public DateOnly End => Start.AddDays(6);

    public TrainingWeek Next => new(Start.AddDays(7));

    /// <summary>The Training Week <paramref name="weeks"/> weeks before this one.</summary>
    public TrainingWeek WeeksBefore(int weeks) => new(Start.AddDays(-7 * weeks));

    /// <summary>Every Training Week from <paramref name="first"/> through <paramref name="last"/>.</summary>
    public static IEnumerable<TrainingWeek> Range(TrainingWeek first, TrainingWeek last)
    {
        for (var week = first; week.Start <= last.Start; week = week.Next)
            yield return week;
    }

    /// <summary>
    /// The Longest Streak from <paramref name="first"/> through <paramref name="last"/>: the most consecutive Training
    /// Weeks that are among <paramref name="weeksWithRuns"/>; of two equally long ones the more recent. None if none
    /// of them is.
    /// </summary>
    public static (TrainingWeek First, TrainingWeek Last, int Weeks)? LongestStreak(IReadOnlySet<TrainingWeek> weeksWithRuns, TrainingWeek first, TrainingWeek last)
    {
        (TrainingWeek First, TrainingWeek Last, int Weeks)? longest = null;
        var length = 0;
        foreach (var week in Range(first, last))
        {
            length = weeksWithRuns.Contains(week) ? length + 1 : 0;
            if (length > 0 && length >= (longest?.Weeks ?? 0))
                longest = (week.WeeksBefore(length - 1), week, length);
        }

        return longest;
    }

    /// <summary>
    /// The total of <paramref name="value"/> in each Training Week from <paramref name="first"/> through
    /// <paramref name="last"/>, by each item's local start; weeks without items as zero, items outside them left out.
    /// </summary>
    public static List<(TrainingWeek Week, TValue Total)> Totals<TItem, TValue>(
        IEnumerable<TItem> items, Func<TItem, DateTime> startLocal, Func<TItem, TValue> value, TrainingWeek first, TrainingWeek last)
        where TValue : INumber<TValue>
    {
        var byWeek = items.ToLookup(i => Of(startLocal(i)));
        return [.. Range(first, last).Select(w => (w, byWeek[w].Aggregate(TValue.Zero, (sum, i) => sum + value(i))))];
    }

    /// <summary>
    /// The Training Weeks from the first of <paramref name="startsLocal"/> through <paramref name="thisWeek"/>, or through a
    /// later one's: an Activity abroad can already be in the next week by its local time. None without any.
    /// </summary>
    public static (TrainingWeek First, TrainingWeek Last)? SpanThrough(IEnumerable<DateTime> startsLocal, TrainingWeek thisWeek)
    {
        var weeks = startsLocal.Select(d => Of(d)).ToList();
        return weeks.Count == 0 ? null : (weeks.MinBy(w => w.Start), weeks.Append(thisWeek).MaxBy(w => w.Start));
    }
}
