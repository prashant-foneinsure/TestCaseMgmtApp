using Microsoft.EntityFrameworkCore;
using TestCaseMgmt.Api.Contracts;
using TestCaseMgmt.Api.Data;
using TestCaseMgmt.Api.Domain;
using TestCaseMgmt.Api.Domain.Entities;

namespace TestCaseMgmt.Api.Services;

/// <summary>
/// Resolves latest test-case execution status, requirement traceability trees, and coverage summaries.
/// </summary>
public sealed class TraceabilityCoverageService(AppDbContext db)
{
    public sealed record LatestTestExecution(
        TestRunItemStatus Status,
        int TestRunId,
        DateTime ExecutedAt);

    public sealed record CoverageCounts(
        int LinkedTestCaseCount,
        int PassedCount,
        int FailedCount,
        int BlockedCount,
        int SkippedCount,
        int UntestedCount,
        CoverageStatus CoverageStatus);

    private sealed record RequirementHierarchyItem(
        int Id,
        int? ParentId,
        int WorkItemNumber,
        string WorkItemKey,
        WorkItemType Type,
        string Title,
        WorkItemStatus Status,
        WorkItemPriority Priority,
        int? AssigneeUserId,
        string? AssigneeName,
        bool HasAcceptanceCriteria);

    public async Task<Dictionary<int, LatestTestExecution>> GetLatestExecutionsAsync(
        int projectId,
        IReadOnlyCollection<int> testCaseIds,
        CancellationToken ct = default)
    {
        if (testCaseIds.Count == 0)
        {
            return [];
        }

        var query = db.TestRunItems
            .AsNoTracking()
            .Where(i =>
                i.TestRun.ProjectId == projectId &&
                i.TestCaseId != null &&
                testCaseIds.Contains(i.TestCaseId.Value) &&
                i.ExecutedAt != null);

        return await BuildLatestExecutionsMapAsync(query, ct);
    }

    public async Task<Dictionary<int, LatestTestExecution>> GetLatestExecutionsForLinkedCasesAsync(
        int projectId,
        CancellationToken ct = default)
    {
        var query = db.TestRunItems
            .AsNoTracking()
            .Where(i =>
                i.TestRun.ProjectId == projectId &&
                i.TestCaseId != null &&
                i.ExecutedAt != null &&
                db.WorkItemTestCases.Any(wt =>
                    wt.WorkItem.ProjectId == projectId &&
                    wt.TestCaseId == i.TestCaseId.Value));

        return await BuildLatestExecutionsMapAsync(query, ct);
    }

    public async Task<IReadOnlyList<LinkedTestCaseDto>> GetLinkedTestCasesAsync(
        int projectId,
        int workItemId,
        CancellationToken ct = default)
    {
        var rows = await db.WorkItemTestCases
            .AsNoTracking()
            .Where(wt => wt.WorkItemId == workItemId)
            .OrderBy(wt => wt.TestCase.CaseNumber)
            .Select(wt => new
            {
                wt.TestCaseId,
                wt.TestCase.CaseKey,
                wt.TestCase.Title,
                wt.TestCase.ModuleId,
                wt.TestCase.Priority,
                wt.TestCase.Type,
                wt.TestCase.AutomationStatus
            })
            .ToListAsync(ct);

        if (rows.Count == 0)
        {
            return [];
        }

        var modulePaths = await LoadModulePathsAsync(projectId, ct);
        var caseIds = rows.Select(r => r.TestCaseId).Distinct().ToList();
        var latestExecutions = await GetLatestExecutionsAsync(projectId, caseIds, ct);

        return rows.Select(r => BuildLinkedTestCaseDto(
            r.TestCaseId,
            r.CaseKey,
            r.Title,
            r.ModuleId,
            modulePaths,
            r.Priority,
            r.Type,
            r.AutomationStatus,
            latestExecutions)).ToList();
    }

    public async Task<IReadOnlyList<RequirementTreeNodeDto>> BuildRequirementsTreeAsync(
        int projectId,
        CancellationToken ct = default)
    {
        var items = await LoadRequirementHierarchyItemsAsync(projectId, ct);
        if (items.Count == 0)
        {
            return [];
        }

        var links = await db.WorkItemTestCases
            .AsNoTracking()
            .Where(wt =>
                wt.WorkItem.ProjectId == projectId &&
                (wt.WorkItem.Type == WorkItemType.Requirement ||
                 wt.WorkItem.Type == WorkItemType.Story))
            .Select(wt => new { wt.WorkItemId, wt.TestCaseId })
            .ToListAsync(ct);

        var directCasesByWorkItem = links
            .GroupBy(l => l.WorkItemId)
            .ToDictionary(g => g.Key, g => g.Select(x => x.TestCaseId).ToHashSet());

        var latestExecutions = links.Count == 0
            ? new Dictionary<int, LatestTestExecution>()
            : await GetLatestExecutionsForLinkedCasesAsync(projectId, ct);

        var nodesById = items.ToDictionary(
            item => item.Id,
            item => new RequirementTreeNodeDto
            {
                Id = item.Id,
                ParentId = item.ParentId,
                WorkItemKey = item.WorkItemKey,
                Type = item.Type,
                Title = item.Title,
                Status = item.Status,
                Priority = item.Priority,
                AssigneeName = item.AssigneeName,
                HasAcceptanceCriteria = item.HasAcceptanceCriteria
            });

        var roots = new List<RequirementTreeNodeDto>();
        foreach (var item in items)
        {
            var node = nodesById[item.Id];
            if (item.ParentId is int parentId && nodesById.TryGetValue(parentId, out var parentNode))
            {
                parentNode.Children.Add(node);
            }
            else
            {
                roots.Add(node);
            }
        }

        foreach (var node in nodesById.Values)
        {
            node.ChildCount = node.Children.Count;
        }

        var visited = new HashSet<int>();
        foreach (var root in roots)
        {
            PopulateTreeCoverage(root, directCasesByWorkItem, latestExecutions, visited);
        }

        return roots;
    }

    public async Task<RequirementsCoverageResponseDto> GetRequirementsCoverageAsync(
        int projectId,
        string? search,
        WorkItemType? type,
        WorkItemStatus? status,
        WorkItemPriority? priority,
        CoverageStatus? coverageStatus,
        int? epicId,
        CancellationToken ct = default)
    {
        var hierarchyItems = await LoadRequirementHierarchyItemsAsync(projectId, ct);
        var requirementItems = hierarchyItems
            .Where(i => i.Type is WorkItemType.Requirement or WorkItemType.Story)
            .ToList();

        if (requirementItems.Count == 0)
        {
            return new RequirementsCoverageResponseDto(
                new RequirementsCoverageSummaryDto(0, 0, 0, 0d, 0, 0, 0, 0),
                []);
        }

        var links = await db.WorkItemTestCases
            .AsNoTracking()
            .Where(wt =>
                wt.WorkItem.ProjectId == projectId &&
                (wt.WorkItem.Type == WorkItemType.Requirement ||
                 wt.WorkItem.Type == WorkItemType.Story))
            .OrderBy(wt => wt.TestCase.CaseNumber)
            .Select(wt => new
            {
                wt.WorkItemId,
                wt.TestCaseId,
                wt.TestCase.CaseKey,
                wt.TestCase.Title,
                wt.TestCase.ModuleId,
                wt.TestCase.Priority,
                wt.TestCase.Type,
                wt.TestCase.AutomationStatus
            })
            .ToListAsync(ct);

        Dictionary<int, string> modulePaths;
        Dictionary<int, LatestTestExecution> latestExecutions;
        if (links.Count > 0)
        {
            modulePaths = await LoadModulePathsAsync(projectId, ct);
            latestExecutions = await GetLatestExecutionsForLinkedCasesAsync(projectId, ct);
        }
        else
        {
            modulePaths = [];
            latestExecutions = [];
        }

        var linkedCasesByWorkItem = links
            .GroupBy(l => l.WorkItemId)
            .ToDictionary(
                g => g.Key,
                g => (IReadOnlyList<LinkedTestCaseDto>)g.Select(l => BuildLinkedTestCaseDto(
                    l.TestCaseId,
                    l.CaseKey,
                    l.Title,
                    l.ModuleId,
                    modulePaths,
                    l.Priority,
                    l.Type,
                    l.AutomationStatus,
                    latestExecutions)).ToList());

        var itemsById = hierarchyItems.ToDictionary(i => i.Id);
        var allCoverageItems = new List<RequirementCoverageItemDto>(requirementItems.Count);

        var totalRequirements = requirementItems.Count;
        var uncoveredCount = 0;
        var passingCount = 0;
        var failingCount = 0;
        var blockedCount = 0;
        var partialCount = 0;

        foreach (var item in requirementItems)
        {
            var linkedCases = linkedCasesByWorkItem.GetValueOrDefault(item.Id, []);
            var caseIds = linkedCases.Select(c => c.TestCaseId).ToHashSet();
            var counts = EvaluateCoverage(caseIds, latestExecutions);

            switch (counts.CoverageStatus)
            {
                case CoverageStatus.Uncovered:
                    uncoveredCount++;
                    break;
                case CoverageStatus.Passing:
                    passingCount++;
                    break;
                case CoverageStatus.Failing:
                    failingCount++;
                    break;
                case CoverageStatus.Blocked:
                    blockedCount++;
                    break;
                case CoverageStatus.Partial:
                    partialCount++;
                    break;
            }

            var ancestorEpic = ResolveNearestAncestorEpic(item.ParentId, itemsById);

            allCoverageItems.Add(new RequirementCoverageItemDto(
                item.Id,
                item.WorkItemKey,
                item.Type,
                item.Title,
                item.Status,
                item.Priority,
                item.AssigneeUserId,
                item.AssigneeName,
                item.HasAcceptanceCriteria,
                item.ParentId,
                ancestorEpic,
                counts.CoverageStatus,
                counts.LinkedTestCaseCount,
                counts.PassedCount,
                counts.FailedCount,
                counts.BlockedCount,
                counts.SkippedCount,
                counts.UntestedCount,
                linkedCases));
        }

        var coveredCount = totalRequirements - uncoveredCount;
        var coveragePercent = totalRequirements == 0
            ? 0d
            : Math.Round(coveredCount * 100d / totalRequirements, 1);

        var summary = new RequirementsCoverageSummaryDto(
            totalRequirements,
            coveredCount,
            uncoveredCount,
            coveragePercent,
            passingCount,
            failingCount,
            blockedCount,
            partialCount);

        IEnumerable<RequirementCoverageItemDto> filtered = allCoverageItems;

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim();
            filtered = filtered.Where(i =>
                i.WorkItemKey.Contains(term, StringComparison.OrdinalIgnoreCase) ||
                i.Title.Contains(term, StringComparison.OrdinalIgnoreCase));
        }

        if (type.HasValue)
        {
            filtered = filtered.Where(i => i.Type == type.Value);
        }

        if (status.HasValue)
        {
            filtered = filtered.Where(i => i.Status == status.Value);
        }

        if (priority.HasValue)
        {
            filtered = filtered.Where(i => i.Priority == priority.Value);
        }

        if (coverageStatus.HasValue)
        {
            filtered = filtered.Where(i => i.CoverageStatus == coverageStatus.Value);
        }

        if (epicId.HasValue)
        {
            filtered = filtered.Where(i => i.Epic is not null && i.Epic.Id == epicId.Value);
        }

        return new RequirementsCoverageResponseDto(summary, filtered.ToList());
    }

    public static CoverageCounts EvaluateCoverage(
        IReadOnlyCollection<int> distinctTestCaseIds,
        IReadOnlyDictionary<int, LatestTestExecution> latestExecutions)
    {
        if (distinctTestCaseIds.Count == 0)
        {
            return new CoverageCounts(0, 0, 0, 0, 0, 0, CoverageStatus.Uncovered);
        }

        var passed = 0;
        var failed = 0;
        var blocked = 0;
        var skipped = 0;
        var untested = 0;

        foreach (var testCaseId in distinctTestCaseIds)
        {
            var status = latestExecutions.TryGetValue(testCaseId, out var execution)
                ? execution.Status
                : TestRunItemStatus.Untested;

            switch (status)
            {
                case TestRunItemStatus.Passed:
                    passed++;
                    break;
                case TestRunItemStatus.Failed:
                    failed++;
                    break;
                case TestRunItemStatus.Blocked:
                    blocked++;
                    break;
                case TestRunItemStatus.Skipped:
                    skipped++;
                    break;
                default:
                    untested++;
                    break;
            }
        }

        var coverageStatus = failed > 0
            ? CoverageStatus.Failing
            : blocked > 0
                ? CoverageStatus.Blocked
                : passed == distinctTestCaseIds.Count
                    ? CoverageStatus.Passing
                    : CoverageStatus.Partial;

        return new CoverageCounts(
            distinctTestCaseIds.Count,
            passed,
            failed,
            blocked,
            skipped,
            untested,
            coverageStatus);
    }

    private async Task<Dictionary<int, LatestTestExecution>> BuildLatestExecutionsMapAsync(
        IQueryable<TestRunItem> executedItemsQuery,
        CancellationToken ct)
    {
        var latestRows = await executedItemsQuery
            .GroupBy(i => i.TestCaseId!.Value)
            .Select(g => g
                .OrderByDescending(i => i.ExecutedAt)
                .ThenByDescending(i => i.Id)
                .First())
            .Select(i => new
            {
                TestCaseId = i.TestCaseId!.Value,
                i.Status,
                i.TestRunId,
                ExecutedAt = i.ExecutedAt!.Value
            })
            .ToListAsync(ct);

        return latestRows.ToDictionary(
            r => r.TestCaseId,
            r => new LatestTestExecution(r.Status, r.TestRunId, r.ExecutedAt));
    }

    private async Task<List<RequirementHierarchyItem>> LoadRequirementHierarchyItemsAsync(
        int projectId,
        CancellationToken ct)
    {
        return await db.WorkItems
            .AsNoTracking()
            .Where(w =>
                w.ProjectId == projectId &&
                (w.Type == WorkItemType.Epic ||
                 w.Type == WorkItemType.Requirement ||
                 w.Type == WorkItemType.Story))
            .OrderBy(w => w.WorkItemNumber)
            .Select(w => new RequirementHierarchyItem(
                w.Id,
                w.ParentId,
                w.WorkItemNumber,
                w.WorkItemKey,
                w.Type,
                w.Title,
                w.Status,
                w.Priority,
                w.AssigneeUserId,
                w.AssigneeUser != null ? w.AssigneeUser.FullName : null,
                w.AcceptanceCriteria != null && w.AcceptanceCriteria.Trim() != ""))
            .ToListAsync(ct);
    }

    private async Task<Dictionary<int, string>> LoadModulePathsAsync(int projectId, CancellationToken ct)
    {
        var modules = await db.Modules
            .AsNoTracking()
            .Where(m => m.ProjectId == projectId)
            .Select(m => new TestCaseHelper.ModuleNodeInfo(m.Id, m.ParentId, m.Name))
            .ToListAsync(ct);

        return TestCaseHelper.BuildModulePaths(modules);
    }

    private static LinkedTestCaseDto BuildLinkedTestCaseDto(
        int testCaseId,
        string caseKey,
        string title,
        int moduleId,
        Dictionary<int, string> modulePaths,
        TestCasePriority priority,
        TestCaseType type,
        AutomationStatus automationStatus,
        IReadOnlyDictionary<int, LatestTestExecution> latestExecutions)
    {
        latestExecutions.TryGetValue(testCaseId, out var latest);
        return new LinkedTestCaseDto(
            testCaseId,
            caseKey,
            title,
            moduleId,
            modulePaths.GetValueOrDefault(moduleId, string.Empty),
            priority,
            type,
            automationStatus,
            latest?.Status ?? TestRunItemStatus.Untested,
            latest?.TestRunId,
            latest?.ExecutedAt);
    }

    private static HashSet<int> PopulateTreeCoverage(
        RequirementTreeNodeDto node,
        Dictionary<int, HashSet<int>> directCasesByWorkItem,
        Dictionary<int, LatestTestExecution> latestExecutions,
        HashSet<int> visited)
    {
        if (!visited.Add(node.Id))
        {
            return [];
        }

        var descendantRequirementCases = new HashSet<int>();
        foreach (var child in node.Children)
        {
            descendantRequirementCases.UnionWith(
                PopulateTreeCoverage(child, directCasesByWorkItem, latestExecutions, visited));
        }

        if (node.Type == WorkItemType.Epic)
        {
            // Epics have no direct test case links; roll up distinct cases from descendant Requirements and Stories.
            ApplyCounts(node, EvaluateCoverage(descendantRequirementCases, latestExecutions));
            return descendantRequirementCases;
        }

        var ownCases = directCasesByWorkItem.GetValueOrDefault(node.Id) ?? [];
        ApplyCounts(node, EvaluateCoverage(ownCases, latestExecutions));

        var combined = new HashSet<int>(ownCases);
        combined.UnionWith(descendantRequirementCases);
        return combined;
    }

    private static void ApplyCounts(RequirementTreeNodeDto node, CoverageCounts counts)
    {
        node.LinkedTestCaseCount = counts.LinkedTestCaseCount;
        node.PassedCount = counts.PassedCount;
        node.FailedCount = counts.FailedCount;
        node.BlockedCount = counts.BlockedCount;
        node.SkippedCount = counts.SkippedCount;
        node.UntestedCount = counts.UntestedCount;
        node.CoverageStatus = counts.CoverageStatus;
    }

    private static RequirementEpicSummaryDto? ResolveNearestAncestorEpic(
        int? parentId,
        Dictionary<int, RequirementHierarchyItem> itemsById)
    {
        var visited = new HashSet<int>();
        var currentId = parentId;

        while (currentId is int id && visited.Add(id) && itemsById.TryGetValue(id, out var candidate))
        {
            if (candidate.Type == WorkItemType.Epic)
            {
                return new RequirementEpicSummaryDto(
                    candidate.Id,
                    candidate.WorkItemKey,
                    candidate.Title,
                    candidate.Status);
            }

            currentId = candidate.ParentId;
        }

        return null;
    }
}
