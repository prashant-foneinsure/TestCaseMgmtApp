using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using TestCaseMgmt.Api.Contracts;
using TestCaseMgmt.Api.Data;
using TestCaseMgmt.Api.Domain;
using TestCaseMgmt.Api.Security;
using TestCaseMgmt.Api.Services;

namespace TestCaseMgmt.Api.Controllers;

[ApiController]
[Authorize]
public sealed class DashboardController(
    AppDbContext db,
    ProjectAccessService accessService) : ControllerBase
{
    /// <summary>
    /// Returns QA metrics, breakdowns, recent runs, and recent activity for a project.
    /// </summary>
    [HttpGet("api/projects/{projectId:int}/dashboard")]
    public async Task<ActionResult<ProjectDashboardDto>> GetProjectDashboard(
        int projectId,
        CancellationToken ct = default)
    {
        var userId = User.GetUserId();
        if (userId is null)
        {
            return Unauthorized();
        }

        var access = await accessService.GetAccessAsync(projectId, userId.Value, User.GetSystemRole(), ct);
        if (!access.ProjectExists)
        {
            return NotFound();
        }

        if (!access.HasReadAccess)
        {
            return Forbid();
        }

        var project = await db.Projects
            .AsNoTracking()
            .Where(p => p.Id == projectId)
            .Select(p => new { p.Id, p.Code, p.Name })
            .FirstOrDefaultAsync(ct);

        if (project is null)
        {
            return NotFound();
        }

        var totalModules = await db.Modules
            .AsNoTracking()
            .CountAsync(m => m.ProjectId == projectId, ct);

        var priorityCountsRaw = await db.TestCases
            .AsNoTracking()
            .Where(tc => tc.ProjectId == projectId)
            .GroupBy(tc => tc.Priority)
            .Select(g => new { Key = g.Key, Count = g.Count() })
            .ToListAsync(ct);

        var typeCountsRaw = await db.TestCases
            .AsNoTracking()
            .Where(tc => tc.ProjectId == projectId)
            .GroupBy(tc => tc.Type)
            .Select(g => new { Key = g.Key, Count = g.Count() })
            .ToListAsync(ct);

        var automationCountsRaw = await db.TestCases
            .AsNoTracking()
            .Where(tc => tc.ProjectId == projectId)
            .GroupBy(tc => tc.AutomationStatus)
            .Select(g => new { Key = g.Key, Count = g.Count() })
            .ToListAsync(ct);

        var casesByPriority = BuildEnumBreakdown(priorityCountsRaw.ToDictionary(x => x.Key, x => x.Count));
        var casesByType = BuildEnumBreakdown(typeCountsRaw.ToDictionary(x => x.Key, x => x.Count));
        var casesByAutomationStatus = BuildEnumBreakdown(automationCountsRaw.ToDictionary(x => x.Key, x => x.Count));
        var totalTestCases = casesByPriority.Sum(x => x.Count);

        var runStatusCounts = await db.TestRuns
            .AsNoTracking()
            .Where(r => r.ProjectId == projectId)
            .GroupBy(r => r.Status)
            .Select(g => new { Status = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.Status, x => x.Count, ct);

        var itemStatusCounts = await db.TestRunItems
            .AsNoTracking()
            .Where(i => i.TestRun.ProjectId == projectId)
            .GroupBy(i => i.Status)
            .Select(g => new { Status = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.Status, x => x.Count, ct);

        var totalRuns = runStatusCounts.Values.Sum();
        var totalRunItems = itemStatusCounts.Values.Sum();
        var passedItems = itemStatusCounts.GetValueOrDefault(TestRunItemStatus.Passed);

        var runStats = new DashboardRunSummaryStatsDto(
            totalRuns,
            runStatusCounts.GetValueOrDefault(TestRunStatus.InProgress),
            runStatusCounts.GetValueOrDefault(TestRunStatus.Completed),
            runStatusCounts.GetValueOrDefault(TestRunStatus.Archived),
            totalRunItems,
            passedItems,
            itemStatusCounts.GetValueOrDefault(TestRunItemStatus.Failed),
            itemStatusCounts.GetValueOrDefault(TestRunItemStatus.Blocked),
            itemStatusCounts.GetValueOrDefault(TestRunItemStatus.Skipped),
            itemStatusCounts.GetValueOrDefault(TestRunItemStatus.Untested),
            CalculatePassRate(passedItems, totalRunItems));

        var recentRunsRaw = await db.TestRuns
            .AsNoTracking()
            .Where(r => r.ProjectId == projectId)
            .OrderByDescending(r => r.CreatedAt)
            .ThenByDescending(r => r.Id)
            .Take(5)
            .Select(r => new
            {
                r.Id,
                r.ProjectId,
                r.Name,
                r.Description,
                r.Environment,
                r.Status,
                r.CreatedByUserId,
                CreatedByName = r.CreatedByUser.FullName,
                r.CreatedAt,
                r.CompletedAt
            })
            .ToListAsync(ct);

        var recentRunIds = recentRunsRaw.Select(r => r.Id).ToList();
        var recentRunCounts = recentRunIds.Count == 0
            ? new Dictionary<int, (int Total, int Passed, int Failed, int Blocked, int Skipped, int Untested)>()
            : await db.TestRunItems
                .AsNoTracking()
                .Where(i => recentRunIds.Contains(i.TestRunId))
                .GroupBy(i => i.TestRunId)
                .Select(g => new
                {
                    TestRunId = g.Key,
                    Total = g.Count(),
                    Passed = g.Count(i => i.Status == TestRunItemStatus.Passed),
                    Failed = g.Count(i => i.Status == TestRunItemStatus.Failed),
                    Blocked = g.Count(i => i.Status == TestRunItemStatus.Blocked),
                    Skipped = g.Count(i => i.Status == TestRunItemStatus.Skipped),
                    Untested = g.Count(i => i.Status == TestRunItemStatus.Untested)
                })
                .ToDictionaryAsync(
                    x => x.TestRunId,
                    x => (x.Total, x.Passed, x.Failed, x.Blocked, x.Skipped, x.Untested),
                    ct);

        var recentRuns = recentRunsRaw.Select(r =>
        {
            recentRunCounts.TryGetValue(r.Id, out var counts);
            return new TestRunSummaryDto(
                r.Id,
                r.ProjectId,
                r.Name,
                r.Description,
                r.Environment,
                r.Status,
                r.CreatedByUserId,
                r.CreatedByName,
                r.CreatedAt,
                r.CompletedAt,
                counts.Total,
                counts.Passed,
                counts.Failed,
                counts.Blocked,
                counts.Skipped,
                counts.Untested,
                CalculatePassRate(counts.Passed, counts.Total));
        }).ToList();

        var recentCaseChanges = await db.TestCaseHistory
            .AsNoTracking()
            .Where(h => h.TestCase.ProjectId == projectId)
            .OrderByDescending(h => h.ChangedAt)
            .ThenByDescending(h => h.Id)
            .Take(15)
            .Select(h => new
            {
                h.ChangedAt,
                h.ChangedByUserId,
                ChangedByName = h.ChangedByUser.FullName,
                h.TestCaseId,
                h.TestCase.CaseKey,
                h.TestCase.Title,
                h.Version,
                h.Summary
            })
            .ToListAsync(ct);

        var recentExecutions = await db.TestRunItems
            .AsNoTracking()
            .Where(i => i.TestRun.ProjectId == projectId && i.ExecutedAt != null && i.ExecutedByUserId != null)
            .OrderByDescending(i => i.ExecutedAt)
            .ThenByDescending(i => i.Id)
            .Take(15)
            .Select(i => new
            {
                ExecutedAt = i.ExecutedAt!.Value,
                ExecutedByUserId = i.ExecutedByUserId!.Value,
                ExecutedByName = i.ExecutedByUser != null ? i.ExecutedByUser.FullName : "Unknown",
                i.TestRunId,
                i.Id,
                i.CaseKeySnapshot,
                i.TitleSnapshot,
                RunName = i.TestRun.Name,
                i.Status
            })
            .ToListAsync(ct);

        var recentActivity = recentCaseChanges
            .Select(c => new DashboardActivityItemDto(
                "TestCaseChange",
                c.ChangedAt,
                c.ChangedByUserId,
                c.ChangedByName,
                c.TestCaseId,
                null,
                c.CaseKey,
                c.Title,
                $"v{c.Version}: {c.Summary}",
                null))
            .Concat(recentExecutions.Select(e => new DashboardActivityItemDto(
                "TestRunExecution",
                e.ExecutedAt,
                e.ExecutedByUserId,
                e.ExecutedByName,
                e.TestRunId,
                e.Id,
                e.CaseKeySnapshot,
                e.TitleSnapshot,
                $"Marked {e.Status} in {e.RunName}",
                e.Status.ToString())))
            .OrderByDescending(a => a.Timestamp)
            .Take(15)
            .ToList();

        return Ok(new ProjectDashboardDto(
            project.Id,
            project.Code,
            project.Name,
            totalModules,
            totalTestCases,
            casesByPriority,
            casesByType,
            casesByAutomationStatus,
            runStats,
            recentRuns,
            recentActivity));
    }

    private static IReadOnlyList<EnumCountDto> BuildEnumBreakdown<TEnum>(Dictionary<TEnum, int> counts)
        where TEnum : struct, Enum
    {
        return Enum.GetValues<TEnum>()
            .Select(value => new EnumCountDto(value.ToString(), counts.GetValueOrDefault(value)))
            .ToList();
    }

    private static double CalculatePassRate(int passed, int total) =>
        total == 0 ? 0d : Math.Round(passed * 100d / total, 1);
}
