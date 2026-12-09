using TestCaseMgmt.Api.Data;

namespace TestCaseMgmt.Api.Services;

/// <summary>
/// Allocates concurrency-safe sequential work item numbers and keys using an atomic SQL UPDATE.
/// </summary>
public sealed class WorkItemNumberService(AppDbContext db)
{
    public static string FormatWorkItemKey(string projectCode, int workItemNumber) =>
        $"{projectCode}-{workItemNumber}";

    public async Task<(int WorkItemNumber, string WorkItemKey)> AllocateNextWorkItemKeyAsync(
        int projectId,
        string projectCode,
        CancellationToken ct = default)
    {
        var workItemNumber = await ProjectSequenceHelper.AllocateRangeAsync(
            db,
            ProjectSequenceKind.WorkItem,
            projectId,
            1,
            ct);

        return (workItemNumber, FormatWorkItemKey(projectCode, workItemNumber));
    }
}
