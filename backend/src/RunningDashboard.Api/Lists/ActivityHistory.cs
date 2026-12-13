namespace RunningDashboard.Api.Lists;

/// <summary>
/// The history list of one kind of Activity (Runs, Rides or Swims) and its export: what matches the search and date
/// range, in the requested order, as one page with the totals of all that match and the years to narrow to, or all of it
/// for a spreadsheet. Filtered in memory over a lean projection: a few thousand items at most, and it keeps the name
/// search case-insensitive beyond ASCII (SQLite's LIKE is not), independent of the server's culture.
/// </summary>
/// <param name="items">What the list holds, e.g. "Runs", for the messages.</param>
/// <param name="name">The name the search looks in.</param>
/// <param name="startLocal">The local start: the date range, the date order and the years.</param>
/// <param name="figures">The sort keys besides date, each with the figure it sorts by.</param>
/// <param name="item">What the list shows of each; the export has all of it.</param>
/// <param name="totals">The totals of everything that matches, not only of the page.</param>
internal sealed class ActivityHistory<T, TItem, TTotals>(
    string items,
    Func<T, string> name,
    Func<T, DateTime> startLocal,
    IReadOnlyDictionary<string, Func<T, double?>> figures,
    Func<T, TItem> item,
    Func<IReadOnlyCollection<T>, TTotals> totals)
{
    /// <param name="all">Every item of the kind, unsorted; loaded only when the query is valid. The years come from all of them.</param>
    /// <param name="only">A filter of the list's own, e.g. one kind of Ride.</param>
    /// <param name="filterErrors">What is wrong with that filter's parameters.</param>
    public async Task<IResult> PageAsync(
        ListQuery query, Func<Task<List<T>>> all, Func<T, bool>? only = null, Dictionary<string, string[]>? filterErrors = null)
    {
        var errors = Validate(query, filterErrors);
        if (errors.Count > 0)
            return Results.ValidationProblem(errors);

        var loaded = await all();
        var matching = Matching(loaded, query, only);
        return Results.Ok(new HistoryPageResponse<TItem, TTotals>(
            [.. query.PageOf(matching, startLocal, figures).Select(item)], query.PageOrDefault, query.PageSizeOrDefault, matching.Count,
            totals(matching), [.. loaded.Select(i => startLocal(i).Year).Distinct().OrderDescending()]));
    }

    /// <summary>Everything the list would show, on one "page", with all there is of each; the page and its size are ignored.</summary>
    public async Task<IResult> ExportAsync(
        ListQuery query, Func<Task<List<T>>> all, Func<T, bool>? only = null, Dictionary<string, string[]>? filterErrors = null)
    {
        var errors = Validate(query, filterErrors);
        if (errors.Count > 0)
            return Results.ValidationProblem(errors);

        return Results.Ok(query.Sorted(Matching(await all(), query, only), startLocal, figures).ToList());
    }

    private Dictionary<string, string[]> Validate(ListQuery query, Dictionary<string, string[]>? filterErrors)
    {
        var errors = query.Validate(figures.Keys, items);
        foreach (var (key, messages) in filterErrors ?? [])
            errors[key] = messages;
        return errors;
    }

    private List<T> Matching(IEnumerable<T> all, ListQuery query, Func<T, bool>? only) =>
        [.. all.Where(i => (only is null || only(i)) && query.Matches(name(i), startLocal(i)))];
}

/// <param name="TotalCount">How many match, on every page.</param>
/// <param name="Totals">Of everything that matches, not only the page.</param>
/// <param name="Years">The years of the kind's items, each once, newest first.</param>
internal sealed record HistoryPageResponse<TItem, TTotals>(
    IReadOnlyList<TItem> Items, int Page, int PageSize, int TotalCount, TTotals Totals, IReadOnlyList<int> Years);
