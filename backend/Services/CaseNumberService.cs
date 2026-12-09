using TestCaseMgmt.Api.Data;

namespace TestCaseMgmt.Api.Services;

/// <summary>
/// Allocates concurrency-safe sequential test case numbers and keys using an atomic SQL UPDATE.
/// </summary>
public sealed class CaseNumberService(AppDbContext db)
{
    public static string FormatCaseKey(string projectCode, int caseNumber) =>
        $"{projectCode}-TC{caseNumber}";

    public async Task<(int CaseNumber, string CaseKey)> AllocateNextCaseKeyAsync(
        int projectId,
        string projectCode,
        CancellationToken ct = default)
    {
        var startNumber = await AllocateCaseNumberRangeAsync(projectId, 1, ct);
        return (startNumber, FormatCaseKey(projectCode, startNumber));
    }

    public Task<int> AllocateCaseNumberRangeAsync(
        int projectId,
        int count,
        CancellationToken ct = default) =>
        ProjectSequenceHelper.AllocateRangeAsync(db, ProjectSequenceKind.TestCase, projectId, count, ct);
}
