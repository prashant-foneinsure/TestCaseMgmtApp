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

/// <summary>
/// Manages traceability links between work items and test cases.
/// </summary>
[ApiController]
[Authorize]
public sealed class WorkItemTestCasesController(
    AppDbContext db,
    ProjectAccessService accessService,
    TraceabilityCoverageService coverageService) : ControllerBase
{
    [HttpGet("api/work-items/{id:int}/test-cases")]
    public async Task<ActionResult<IReadOnlyList<LinkedTestCaseDto>>> ListLinkedTestCases(
        int id,
        CancellationToken ct)
    {
        var userId = User.GetUserId();
        if (userId is null)
        {
            return Unauthorized();
        }

        var projectId = await db.WorkItems
            .AsNoTracking()
            .Where(w => w.Id == id)
            .Select(w => (int?)w.ProjectId)
            .FirstOrDefaultAsync(ct);

        if (projectId is null)
        {
            return NotFound();
        }

        var access = await accessService.GetAccessAsync(projectId.Value, userId.Value, User.GetSystemRole(), ct);
        if (!access.HasReadAccess)
        {
            return Forbid();
        }

        var items = await coverageService.GetLinkedTestCasesAsync(projectId.Value, id, ct);
        return Ok(items);
    }

    [HttpPost("api/work-items/{id:int}/test-cases")]
    public async Task<ActionResult<IReadOnlyList<LinkedTestCaseDto>>> LinkTestCases(
        int id,
        [FromBody] LinkWorkItemTestCasesRequest request,
        CancellationToken ct)
    {
        var userId = User.GetUserId();
        if (userId is null)
        {
            return Unauthorized();
        }

        var workItem = await db.WorkItems
            .AsNoTracking()
            .Where(w => w.Id == id)
            .Select(w => new { w.Id, w.ProjectId, w.Type })
            .FirstOrDefaultAsync(ct);

        if (workItem is null)
        {
            return NotFound();
        }

        var access = await accessService.GetAccessAsync(workItem.ProjectId, userId.Value, User.GetSystemRole(), ct);
        if (!access.CanManageWorkItemTestCases)
        {
            return Forbid();
        }

        if (workItem.Type == WorkItemType.Epic)
        {
            return InvalidRequest(
                "Epics cannot link test cases directly",
                "Epics roll up coverage from descendant Requirements and Stories and cannot have direct test case links.");
        }

        var distinctIds = request.TestCaseIds?.Distinct().ToList() ?? [];
        if (distinctIds.Count == 0)
        {
            return InvalidRequest("No test cases specified", "At least one testCaseId must be provided.");
        }

        var foundCases = await db.TestCases
            .AsNoTracking()
            .Where(tc => distinctIds.Contains(tc.Id))
            .Select(tc => new { tc.Id, tc.ProjectId, tc.CaseKey, tc.CaseNumber })
            .ToListAsync(ct);

        if (foundCases.Any(tc => tc.ProjectId != workItem.ProjectId))
        {
            return InvalidRequest(
                "Cross-project test case mismatch",
                "All testCaseIds must belong to the same project as the work item.");
        }

        if (foundCases.Count != distinctIds.Count)
        {
            return InvalidRequest(
                "Invalid test case selection",
                "One or more selected testCaseIds do not exist.");
        }

        var existingLinkedIds = await db.WorkItemTestCases
            .AsNoTracking()
            .Where(wt => wt.WorkItemId == id && distinctIds.Contains(wt.TestCaseId))
            .Select(wt => wt.TestCaseId)
            .ToHashSetAsync(ct);

        var newCases = foundCases
            .Where(tc => !existingLinkedIds.Contains(tc.Id))
            .OrderBy(tc => tc.CaseNumber)
            .ToList();

        if (newCases.Count > 0)
        {
            var now = DateTime.UtcNow;
            foreach (var tc in newCases)
            {
                db.WorkItemTestCases.Add(new WorkItemTestCase
                {
                    WorkItemId = id,
                    TestCaseId = tc.Id,
                    CreatedByUserId = userId.Value,
                    CreatedAt = now
                });
            }

            var keys = newCases.Select(tc => tc.CaseKey).ToList();
            db.WorkItemHistory.Add(new WorkItemHistory
            {
                WorkItemId = id,
                ChangedByUserId = userId.Value,
                ChangedAt = now,
                FieldName = "TestCases",
                OldValue = null,
                NewValue = string.Join(", ", keys),
                Summary = BuildLinkedSummary(keys)
            });

            try
            {
                await db.SaveChangesAsync(ct);
            }
            catch (DbUpdateException ex) when (SqlExceptionHelper.IsUniqueViolation(ex))
            {
                // Concurrent identical link request already persisted the row; return the current link state idempotently.
                db.ChangeTracker.Clear();
            }
        }

        var updated = await coverageService.GetLinkedTestCasesAsync(workItem.ProjectId, id, ct);
        return Ok(updated);
    }

    [HttpDelete("api/work-items/{id:int}/test-cases/{testCaseId:int}")]
    public async Task<IActionResult> UnlinkTestCase(
        int id,
        int testCaseId,
        CancellationToken ct)
    {
        var userId = User.GetUserId();
        if (userId is null)
        {
            return Unauthorized();
        }

        var projectId = await db.WorkItems
            .AsNoTracking()
            .Where(w => w.Id == id)
            .Select(w => (int?)w.ProjectId)
            .FirstOrDefaultAsync(ct);

        if (projectId is null)
        {
            return NotFound();
        }

        var access = await accessService.GetAccessAsync(projectId.Value, userId.Value, User.GetSystemRole(), ct);
        if (!access.CanManageWorkItemTestCases)
        {
            return Forbid();
        }

        var link = await db.WorkItemTestCases
            .Include(wt => wt.TestCase)
            .FirstOrDefaultAsync(wt => wt.WorkItemId == id && wt.TestCaseId == testCaseId, ct);

        if (link is null)
        {
            return NotFound();
        }

        var caseKey = link.TestCase.CaseKey;
        db.WorkItemTestCases.Remove(link);
        db.WorkItemHistory.Add(new WorkItemHistory
        {
            WorkItemId = id,
            ChangedByUserId = userId.Value,
            ChangedAt = DateTime.UtcNow,
            FieldName = "TestCases",
            OldValue = caseKey,
            NewValue = null,
            Summary = $"Unlinked test case {caseKey}"
        });

        await db.SaveChangesAsync(ct);
        return NoContent();
    }

    [HttpGet("api/test-cases/{id:int}/work-items")]
    public async Task<ActionResult<IReadOnlyList<LinkedWorkItemDto>>> ListLinkedWorkItems(
        int id,
        CancellationToken ct)
    {
        var userId = User.GetUserId();
        if (userId is null)
        {
            return Unauthorized();
        }

        var projectId = await db.TestCases
            .AsNoTracking()
            .Where(tc => tc.Id == id)
            .Select(tc => (int?)tc.ProjectId)
            .FirstOrDefaultAsync(ct);

        if (projectId is null)
        {
            return NotFound();
        }

        var access = await accessService.GetAccessAsync(projectId.Value, userId.Value, User.GetSystemRole(), ct);
        if (!access.HasReadAccess)
        {
            return Forbid();
        }

        var items = await db.WorkItemTestCases
            .AsNoTracking()
            .Where(wt => wt.TestCaseId == id)
            .OrderBy(wt => wt.WorkItem.WorkItemNumber)
            .Select(wt => new LinkedWorkItemDto(
                wt.WorkItemId,
                wt.WorkItem.WorkItemKey,
                wt.WorkItem.Type,
                wt.WorkItem.Title,
                wt.WorkItem.Status,
                wt.WorkItem.Priority))
            .ToListAsync(ct);

        return Ok(items);
    }

    private static string BuildLinkedSummary(IReadOnlyList<string> caseKeys)
    {
        if (caseKeys.Count == 1)
        {
            return $"Linked test case {caseKeys[0]}";
        }

        const int previewLimit = 5;
        var preview = string.Join(", ", caseKeys.Take(previewLimit));
        var suffix = caseKeys.Count > previewLimit
            ? $", and {caseKeys.Count - previewLimit} more"
            : string.Empty;

        var summary = $"Linked {caseKeys.Count} test cases ({preview}{suffix})";
        return summary.Length <= 500 ? summary : $"Linked {caseKeys.Count} test cases";
    }

    private static BadRequestObjectResult InvalidRequest(string title, string detail) =>
        new(new ProblemDetails
        {
            Status = StatusCodes.Status400BadRequest,
            Title = title,
            Detail = detail
        });
}
