using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using TestCaseMgmt.Api.Contracts;
using TestCaseMgmt.Api.Data;
using TestCaseMgmt.Api.Domain;
using TestCaseMgmt.Api.Domain.Entities;
using TestCaseMgmt.Api.Security;
using TestCaseMgmt.Api.Services;

namespace TestCaseMgmt.Api.Controllers;

[ApiController]
[Authorize]
public sealed class TestRunsController(
    AppDbContext db,
    ProjectAccessService accessService) : ControllerBase
{
    [HttpGet("api/projects/{projectId:int}/test-runs")]
    public async Task<ActionResult<IReadOnlyList<TestRunSummaryDto>>> List(
        int projectId,
        [FromQuery] TestRunStatus? status = null,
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

        var query = db.TestRuns
            .AsNoTracking()
            .Where(r => r.ProjectId == projectId);

        if (status.HasValue)
        {
            query = query.Where(r => r.Status == status.Value);
        }

        var runs = await query
            .OrderByDescending(r => r.CreatedAt)
            .ThenByDescending(r => r.Id)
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

        if (runs.Count == 0)
        {
            return Ok(Array.Empty<TestRunSummaryDto>());
        }

        var runIds = runs.Select(r => r.Id).ToList();
        var countsByRun = await db.TestRunItems
            .AsNoTracking()
            .Where(i => runIds.Contains(i.TestRunId))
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
            .ToDictionaryAsync(x => x.TestRunId, ct);

        var result = runs.Select(r =>
        {
            countsByRun.TryGetValue(r.Id, out var counts);
            var total = counts?.Total ?? 0;
            var passed = counts?.Passed ?? 0;
            var failed = counts?.Failed ?? 0;
            var blocked = counts?.Blocked ?? 0;
            var skipped = counts?.Skipped ?? 0;
            var untested = counts?.Untested ?? 0;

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
                total,
                passed,
                failed,
                blocked,
                skipped,
                untested,
                CalculatePassRate(passed, total));
        }).ToList();

        return Ok(result);
    }

    [HttpPost("api/projects/{projectId:int}/test-runs")]
    public async Task<ActionResult<TestRunDetailDto>> Create(
        int projectId,
        [FromBody] CreateTestRunRequest request,
        CancellationToken ct)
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

        if (!access.CanExecuteTestRuns)
        {
            return Forbid();
        }

        var trimmedName = request.Name.Trim();
        if (string.IsNullOrWhiteSpace(trimmedName))
        {
            return InvalidRequest("Invalid test run name", "Test run name is required.");
        }

        var requestedModuleIds = request.ModuleIds?.Distinct().ToList() ?? [];
        var requestedCaseIds = request.TestCaseIds?.Distinct().ToList() ?? [];

        if (requestedModuleIds.Count == 0 && requestedCaseIds.Count == 0)
        {
            return InvalidRequest(
                "No test cases selected",
                "Provide at least one moduleId or testCaseId to create a test run.");
        }

        var modules = await db.Modules
            .AsNoTracking()
            .Where(m => m.ProjectId == projectId)
            .Select(m => new TestCaseHelper.ModuleNodeInfo(m.Id, m.ParentId, m.Name))
            .ToListAsync(ct);

        var moduleLookup = modules.ToDictionary(m => m.Id);
        var expandedModuleIds = new HashSet<int>();

        foreach (var moduleId in requestedModuleIds)
        {
            if (!moduleLookup.ContainsKey(moduleId))
            {
                return InvalidRequest(
                    "Invalid module selection",
                    $"Module {moduleId} does not exist in project {projectId}.");
            }

            expandedModuleIds.UnionWith(TestCaseHelper.CollectDescendantIds(moduleId, modules));
        }

        if (requestedCaseIds.Count > 0)
        {
            var validCaseIds = await db.TestCases
                .AsNoTracking()
                .Where(tc => tc.ProjectId == projectId && requestedCaseIds.Contains(tc.Id))
                .Select(tc => tc.Id)
                .ToListAsync(ct);

            if (validCaseIds.Count != requestedCaseIds.Count)
            {
                return InvalidRequest(
                    "Invalid test case selection",
                    "One or more selected testCaseIds do not exist in this project.");
            }
        }

        var targetCases = await db.TestCases
            .AsNoTracking()
            .Include(tc => tc.Steps)
            .Where(tc => tc.ProjectId == projectId &&
                         (expandedModuleIds.Contains(tc.ModuleId) || requestedCaseIds.Contains(tc.Id)))
            .ToListAsync(ct);

        if (targetCases.Count == 0)
        {
            return InvalidRequest(
                "No active test cases found",
                "The selected modules and test cases resolved to zero active test cases.");
        }

        var modulePaths = TestCaseHelper.BuildModulePaths(modules);
        var orderedCases = targetCases
            .OrderBy(tc => modulePaths.GetValueOrDefault(tc.ModuleId, string.Empty), StringComparer.OrdinalIgnoreCase)
            .ThenBy(tc => tc.CaseNumber)
            .ToList();

        var now = DateTime.UtcNow;
        var run = new TestRun
        {
            ProjectId = projectId,
            Name = trimmedName,
            Description = string.IsNullOrWhiteSpace(request.Description) ? null : request.Description.Trim(),
            Environment = string.IsNullOrWhiteSpace(request.Environment) ? null : request.Environment.Trim(),
            Status = TestRunStatus.InProgress,
            CreatedByUserId = userId.Value,
            CreatedAt = now
        };

        foreach (var tc in orderedCases)
        {
            var orderedSteps = tc.Steps.OrderBy(s => s.StepNumber).ToList();
            run.Items.Add(new TestRunItem
            {
                TestCaseId = tc.Id,
                ModulePathSnapshot = modulePaths.GetValueOrDefault(tc.ModuleId, string.Empty),
                CaseKeySnapshot = tc.CaseKey,
                TitleSnapshot = tc.Title,
                PreconditionsSnapshot = tc.Preconditions,
                StepsJsonSnapshot = TestCaseHelper.BuildStepsSnapshotJson(orderedSteps),
                PrioritySnapshot = tc.Priority,
                Status = TestRunItemStatus.Untested
            });
        }

        await using var transaction = await db.Database.BeginTransactionAsync(ct);
        db.TestRuns.Add(run);
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);

        var creatorName = await db.Users
            .AsNoTracking()
            .Where(u => u.Id == userId.Value)
            .Select(u => u.FullName)
            .FirstAsync(ct);

        var itemDtos = run.Items
            .Select(i => ToItemDto(i, null, []))
            .ToList();

        var metrics = BuildMetrics(itemDtos);

        return Created(
            $"/api/test-runs/{run.Id}",
            new TestRunDetailDto(
                run.Id,
                run.ProjectId,
                run.Name,
                run.Description,
                run.Environment,
                run.Status,
                run.CreatedByUserId,
                creatorName,
                run.CreatedAt,
                run.CompletedAt,
                metrics,
                itemDtos));
    }

    [HttpGet("api/test-runs/{runId:int}")]
    public async Task<ActionResult<TestRunDetailDto>> GetById(int runId, CancellationToken ct)
    {
        var userId = User.GetUserId();
        if (userId is null)
        {
            return Unauthorized();
        }

        var run = await db.TestRuns
            .AsNoTracking()
            .Where(r => r.Id == runId)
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
            .FirstOrDefaultAsync(ct);

        if (run is null)
        {
            return NotFound();
        }

        var access = await accessService.GetAccessAsync(run.ProjectId, userId.Value, User.GetSystemRole(), ct);
        if (!access.HasReadAccess)
        {
            return Forbid();
        }

        var items = await db.TestRunItems
            .AsNoTracking()
            .Where(i => i.TestRunId == runId)
            .Include(i => i.ExecutedByUser)
            .Include(i => i.Attachments)
                .ThenInclude(a => a.UploadedByUser)
            .ToListAsync(ct);

        var orderedItemDtos = items
            .OrderBy(i => i.ModulePathSnapshot, StringComparer.OrdinalIgnoreCase)
            .ThenBy(i => ParseCaseKeySortTuple(i.CaseKeySnapshot))
            .Select(i =>
            {
                var attachments = i.Attachments
                    .OrderBy(a => a.UploadedAt)
                    .ThenBy(a => a.Id)
                    .Select(a => new TestRunAttachmentDto(
                        a.Id,
                        a.TestRunItemId,
                        a.OriginalFileName,
                        a.ContentType,
                        a.SizeBytes,
                        a.UploadedByUserId,
                        a.UploadedByUser.FullName,
                        a.UploadedAt))
                    .ToList();

                return ToItemDto(i, i.ExecutedByUser?.FullName, attachments);
            })
            .ToList();

        var metrics = BuildMetrics(orderedItemDtos);

        return Ok(new TestRunDetailDto(
            run.Id,
            run.ProjectId,
            run.Name,
            run.Description,
            run.Environment,
            run.Status,
            run.CreatedByUserId,
            run.CreatedByName,
            run.CreatedAt,
            run.CompletedAt,
            metrics,
            orderedItemDtos));
    }

    [HttpPut("api/test-runs/{runId:int}")]
    public async Task<ActionResult<TestRunSummaryDto>> Update(
        int runId,
        [FromBody] UpdateTestRunRequest request,
        CancellationToken ct)
    {
        var userId = User.GetUserId();
        if (userId is null)
        {
            return Unauthorized();
        }

        var run = await db.TestRuns
            .Include(r => r.CreatedByUser)
            .FirstOrDefaultAsync(r => r.Id == runId, ct);

        if (run is null)
        {
            return NotFound();
        }

        var access = await accessService.GetAccessAsync(run.ProjectId, userId.Value, User.GetSystemRole(), ct);
        if (!access.CanExecuteTestRuns)
        {
            return Forbid();
        }

        var trimmedName = request.Name.Trim();
        if (string.IsNullOrWhiteSpace(trimmedName))
        {
            return InvalidRequest("Invalid test run name", "Test run name is required.");
        }

        run.Name = trimmedName;
        run.Description = string.IsNullOrWhiteSpace(request.Description) ? null : request.Description.Trim();
        run.Environment = string.IsNullOrWhiteSpace(request.Environment) ? null : request.Environment.Trim();
        run.Status = request.Status;

        if (request.Status == TestRunStatus.Completed)
        {
            run.CompletedAt ??= DateTime.UtcNow;
        }
        else if (request.Status == TestRunStatus.InProgress)
        {
            run.CompletedAt = null;
        }

        await db.SaveChangesAsync(ct);

        var counts = await db.TestRunItems
            .AsNoTracking()
            .Where(i => i.TestRunId == run.Id)
            .GroupBy(i => i.TestRunId)
            .Select(g => new
            {
                Total = g.Count(),
                Passed = g.Count(i => i.Status == TestRunItemStatus.Passed),
                Failed = g.Count(i => i.Status == TestRunItemStatus.Failed),
                Blocked = g.Count(i => i.Status == TestRunItemStatus.Blocked),
                Skipped = g.Count(i => i.Status == TestRunItemStatus.Skipped),
                Untested = g.Count(i => i.Status == TestRunItemStatus.Untested)
            })
            .FirstOrDefaultAsync(ct);

        var total = counts?.Total ?? 0;
        var passed = counts?.Passed ?? 0;

        return Ok(new TestRunSummaryDto(
            run.Id,
            run.ProjectId,
            run.Name,
            run.Description,
            run.Environment,
            run.Status,
            run.CreatedByUserId,
            run.CreatedByUser.FullName,
            run.CreatedAt,
            run.CompletedAt,
            total,
            passed,
            counts?.Failed ?? 0,
            counts?.Blocked ?? 0,
            counts?.Skipped ?? 0,
            counts?.Untested ?? 0,
            CalculatePassRate(passed, total)));
    }

    [HttpDelete("api/test-runs/{runId:int}")]
    public async Task<IActionResult> Delete(int runId, CancellationToken ct)
    {
        var userId = User.GetUserId();
        if (userId is null)
        {
            return Unauthorized();
        }

        var run = await db.TestRuns.FirstOrDefaultAsync(r => r.Id == runId, ct);
        if (run is null)
        {
            return NotFound();
        }

        var access = await accessService.GetAccessAsync(run.ProjectId, userId.Value, User.GetSystemRole(), ct);
        if (!access.CanDeleteTestRuns)
        {
            return Forbid();
        }

        run.DeletedAt = DateTime.UtcNow;
        await db.SaveChangesAsync(ct);

        return NoContent();
    }

    [HttpPut("api/test-run-items/{itemId:int}/result")]
    public async Task<ActionResult<TestRunItemDto>> UpdateItemResult(
        int itemId,
        [FromBody] UpdateTestRunItemResultRequest request,
        CancellationToken ct)
    {
        var userId = User.GetUserId();
        if (userId is null)
        {
            return Unauthorized();
        }

        var item = await db.TestRunItems
            .Include(i => i.TestRun)
            .Include(i => i.Attachments)
                .ThenInclude(a => a.UploadedByUser)
            .FirstOrDefaultAsync(i => i.Id == itemId, ct);

        if (item is null)
        {
            return NotFound();
        }

        var access = await accessService.GetAccessAsync(item.TestRun.ProjectId, userId.Value, User.GetSystemRole(), ct);
        if (!access.CanExecuteTestRuns)
        {
            return Forbid();
        }

        if (item.TestRun.Status == TestRunStatus.Archived)
        {
            return InvalidRequest(
                "Test run archived",
                "Results cannot be modified on an archived test run.");
        }

        item.Status = request.Status;
        item.Comment = string.IsNullOrWhiteSpace(request.Comment) ? null : request.Comment.Trim();

        string? executedByName = null;
        if (request.Status == TestRunItemStatus.Untested)
        {
            item.ExecutedByUserId = null;
            item.ExecutedAt = null;
        }
        else
        {
            item.ExecutedByUserId = userId.Value;
            item.ExecutedAt = DateTime.UtcNow;
            executedByName = await db.Users
                .AsNoTracking()
                .Where(u => u.Id == userId.Value)
                .Select(u => u.FullName)
                .FirstAsync(ct);
        }

        await db.SaveChangesAsync(ct);

        var attachments = item.Attachments
            .OrderBy(a => a.UploadedAt)
            .ThenBy(a => a.Id)
            .Select(a => new TestRunAttachmentDto(
                a.Id,
                a.TestRunItemId,
                a.OriginalFileName,
                a.ContentType,
                a.SizeBytes,
                a.UploadedByUserId,
                a.UploadedByUser.FullName,
                a.UploadedAt))
            .ToList();

        return Ok(ToItemDto(item, executedByName, attachments));
    }

    private static TestRunItemDto ToItemDto(
        TestRunItem item,
        string? executedByName,
        IReadOnlyList<TestRunAttachmentDto> attachments)
    {
        return new TestRunItemDto(
            item.Id,
            item.TestRunId,
            item.TestCaseId,
            item.ModulePathSnapshot,
            item.CaseKeySnapshot,
            item.TitleSnapshot,
            item.PreconditionsSnapshot,
            TestCaseHelper.ParseStepsSnapshotJson(item.StepsJsonSnapshot),
            item.StepsJsonSnapshot,
            item.PrioritySnapshot,
            item.Status,
            item.Comment,
            item.ExecutedByUserId,
            executedByName,
            item.ExecutedAt,
            attachments);
    }

    private static TestRunMetricsDto BuildMetrics(IReadOnlyList<TestRunItemDto> items)
    {
        var total = items.Count;
        var passed = items.Count(i => i.Status == TestRunItemStatus.Passed);
        var failed = items.Count(i => i.Status == TestRunItemStatus.Failed);
        var blocked = items.Count(i => i.Status == TestRunItemStatus.Blocked);
        var skipped = items.Count(i => i.Status == TestRunItemStatus.Skipped);
        var untested = items.Count(i => i.Status == TestRunItemStatus.Untested);

        return new TestRunMetricsDto(
            total,
            passed,
            failed,
            blocked,
            skipped,
            untested,
            CalculatePassRate(passed, total));
    }

    private static double CalculatePassRate(int passed, int total) =>
        total == 0 ? 0d : Math.Round(passed * 100d / total, 1);

    private static (string Prefix, int Number, string Raw) ParseCaseKeySortTuple(string caseKey)
    {
        var dashIndex = caseKey.LastIndexOf('-');
        if (dashIndex > 0 && dashIndex + 1 < caseKey.Length)
        {
            var suffix = caseKey[(dashIndex + 1)..];
            if (suffix.StartsWith("TC", StringComparison.OrdinalIgnoreCase))
            {
                suffix = suffix[2..];
            }

            if (int.TryParse(suffix, out var number))
            {
                return (caseKey[..dashIndex], number, caseKey);
            }
        }

        return (caseKey, int.MaxValue, caseKey);
    }

    private static BadRequestObjectResult InvalidRequest(string title, string detail) =>
        new(new ProblemDetails
        {
            Status = StatusCodes.Status400BadRequest,
            Title = title,
            Detail = detail
        });
}
