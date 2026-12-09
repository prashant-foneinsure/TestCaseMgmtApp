using System.Text;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.ModelBinding;
using Microsoft.EntityFrameworkCore;
using TestCaseMgmt.Api.Contracts;
using TestCaseMgmt.Api.Data;
using TestCaseMgmt.Api.Domain;
using TestCaseMgmt.Api.Domain.Entities;
using TestCaseMgmt.Api.Security;
using TestCaseMgmt.Api.Services;

namespace TestCaseMgmt.Api.Controllers;

/// <summary>
/// Manages fail-to-bug traceability, duplicate bug suggestions, and run-item bug linking.
/// </summary>
[ApiController]
[Authorize]
public sealed class TestRunItemBugsController(
    AppDbContext db,
    ProjectAccessService accessService,
    WorkItemNumberService workItemNumberService,
    WorkItemService workItemService) : ControllerBase
{
    [HttpGet("api/test-run-items/{itemId:int}/bug-suggestions")]
    public async Task<ActionResult<IReadOnlyList<BugSuggestionDto>>> GetBugSuggestions(
        int itemId,
        CancellationToken ct)
    {
        var userId = User.GetUserId();
        if (userId is null)
        {
            return Unauthorized();
        }

        var itemInfo = await db.TestRunItems
            .AsNoTracking()
            .Where(i => i.Id == itemId)
            .Select(i => new { i.Id, i.TestCaseId, i.TestRun.ProjectId })
            .FirstOrDefaultAsync(ct);

        if (itemInfo is null)
        {
            return NotFound();
        }

        var access = await accessService.GetAccessAsync(itemInfo.ProjectId, userId.Value, User.GetSystemRole(), ct);
        if (!access.HasReadAccess)
        {
            return Forbid();
        }

        if (itemInfo.TestCaseId is not int testCaseId)
        {
            return Ok(Array.Empty<BugSuggestionDto>());
        }

        var rows = await db.WorkItems
            .AsNoTracking()
            .Where(w =>
                w.ProjectId == itemInfo.ProjectId &&
                w.Type == WorkItemType.Bug &&
                (w.TestCaseLinks.Any(wt => wt.TestCaseId == testCaseId) ||
                 w.LinkedRunItems.Any(tri => tri.Id != itemId && tri.TestCaseId == testCaseId)))
            .Select(w => new
            {
                w.Id,
                w.WorkItemNumber,
                w.WorkItemKey,
                w.Title,
                w.Status,
                w.Priority,
                w.AssigneeUserId,
                AssigneeName = w.AssigneeUser != null ? w.AssigneeUser.FullName : null,
                LinkedFailureCount = w.LinkedRunItems.Count(),
                IsLinkedToTestCase = w.TestCaseLinks.Any(wt => wt.TestCaseId == testCaseId),
                w.CreatedAt,
                w.UpdatedAt
            })
            .ToListAsync(ct);

        var suggestions = rows
            .OrderBy(r => r.Status == WorkItemStatus.Done)
            .ThenByDescending(r => r.LinkedFailureCount)
            .ThenByDescending(r => r.UpdatedAt)
            .ThenByDescending(r => r.WorkItemNumber)
            .Select(r => new BugSuggestionDto(
                r.Id,
                r.WorkItemKey,
                r.Title,
                r.Status,
                r.Priority,
                r.AssigneeUserId,
                r.AssigneeName,
                r.LinkedFailureCount,
                r.IsLinkedToTestCase,
                r.CreatedAt,
                r.UpdatedAt))
            .ToList();

        return Ok(suggestions);
    }

    [HttpPost("api/test-run-items/{itemId:int}/create-bug")]
    public async Task<ActionResult<WorkItemDetailDto>> CreateBug(
        int itemId,
        [FromBody(EmptyBodyBehavior = EmptyBodyBehavior.Allow)] CreateBugFromTestRunItemRequest? request = null,
        CancellationToken ct = default)
    {
        var userId = User.GetUserId();
        if (userId is null)
        {
            return Unauthorized();
        }

        var item = await db.TestRunItems
            .Include(i => i.TestRun)
                .ThenInclude(r => r.Project)
            .Include(i => i.ExecutedByUser)
            .Include(i => i.Attachments)
            .FirstOrDefaultAsync(i => i.Id == itemId, ct);

        if (item is null)
        {
            return NotFound();
        }

        var projectId = item.TestRun.ProjectId;
        var access = await accessService.GetAccessAsync(projectId, userId.Value, User.GetSystemRole(), ct);
        if (!access.CanManageTestRunBugs)
        {
            return Forbid();
        }

        if (request?.Priority is WorkItemPriority requestedPriority && !Enum.IsDefined(requestedPriority))
        {
            return InvalidRequest("Invalid work item priority", "Specify a valid work item priority.");
        }

        var (_, parentError) = await workItemService.ValidateParentAsync(
            projectId,
            workItemId: null,
            request?.ParentId,
            ct);
        if (parentError is not null)
        {
            return parentError;
        }

        var (_, assigneeError) = await workItemService.ValidateAssigneeAsync(
            projectId,
            request?.AssigneeUserId,
            ct);
        if (assigneeError is not null)
        {
            return assigneeError;
        }

        var title = string.IsNullOrWhiteSpace(request?.Title)
            ? BuildDefaultBugTitle(item)
            : request.Title.Trim();

        var description = string.IsNullOrWhiteSpace(request?.Description)
            ? BuildDefaultBugDescription(item)
            : request.Description.Trim();

        var priority = request?.Priority ?? MapPriority(item.PrioritySnapshot);
        var linkToTestCase = request?.LinkToTestCase ?? true;
        var now = DateTime.UtcNow;

        await using var transaction = await db.Database.BeginTransactionAsync(ct);

        var (workItemNumber, workItemKey) = await workItemNumberService.AllocateNextWorkItemKeyAsync(
            projectId,
            item.TestRun.Project.Code,
            ct);

        var bug = new WorkItem
        {
            ProjectId = projectId,
            WorkItemNumber = workItemNumber,
            WorkItemKey = workItemKey,
            Type = WorkItemType.Bug,
            ParentId = request?.ParentId,
            Title = title,
            Description = description,
            Status = WorkItemStatus.ToDo,
            Priority = priority,
            AssigneeUserId = request?.AssigneeUserId,
            CreatedByUserId = userId.Value,
            UpdatedByUserId = userId.Value,
            CreatedAt = now,
            UpdatedAt = now
        };

        db.WorkItems.Add(bug);
        await db.SaveChangesAsync(ct);

        item.LinkedWorkItemId = bug.Id;

        if (item.TestCaseId is int testCaseId && linkToTestCase)
        {
            var testCaseActive = await db.TestCases
                .AsNoTracking()
                .AnyAsync(tc => tc.Id == testCaseId && tc.ProjectId == projectId, ct);

            if (testCaseActive)
            {
                var linkExists = await db.WorkItemTestCases
                    .IgnoreQueryFilters()
                    .AnyAsync(wt => wt.WorkItemId == bug.Id && wt.TestCaseId == testCaseId, ct);

                if (!linkExists)
                {
                    db.WorkItemTestCases.Add(new WorkItemTestCase
                    {
                        WorkItemId = bug.Id,
                        TestCaseId = testCaseId,
                        CreatedByUserId = userId.Value,
                        CreatedAt = now
                    });
                }
            }
        }

        db.WorkItemHistory.Add(new WorkItemHistory
        {
            WorkItemId = bug.Id,
            ChangedByUserId = userId.Value,
            ChangedAt = now,
            FieldName = "Created",
            OldValue = null,
            NewValue = bug.WorkItemKey,
            Summary = Truncate(
                $"Created Bug {bug.WorkItemKey} (ToDo) from Test Run \"{item.TestRun.Name}\" ({item.CaseKeySnapshot}: {item.TitleSnapshot})",
                500)
        });

        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);

        var dto = await workItemService.LoadDetailDtoAsync(bug.Id, ct);
        return Created($"/api/work-items/{bug.Id}", dto);
    }

    [HttpPut("api/test-run-items/{itemId:int}/link-bug")]
    public async Task<ActionResult<TestRunItemDto>> LinkBug(
        int itemId,
        [FromBody] LinkTestRunItemBugRequest request,
        CancellationToken ct)
    {
        var userId = User.GetUserId();
        if (userId is null)
        {
            return Unauthorized();
        }

        var item = await db.TestRunItems
            .Include(i => i.TestRun)
            .Include(i => i.ExecutedByUser)
            .Include(i => i.Attachments)
                .ThenInclude(a => a.UploadedByUser)
            .FirstOrDefaultAsync(i => i.Id == itemId, ct);

        if (item is null)
        {
            return NotFound();
        }

        var projectId = item.TestRun.ProjectId;
        var access = await accessService.GetAccessAsync(projectId, userId.Value, User.GetSystemRole(), ct);
        if (!access.CanManageTestRunBugs)
        {
            return Forbid();
        }

        var workItem = await db.WorkItems
            .AsNoTracking()
            .Where(w => w.Id == request.WorkItemId)
            .Select(w => new
            {
                w.Id,
                w.ProjectId,
                w.WorkItemKey,
                w.Type,
                w.Title,
                w.Status,
                w.Priority
            })
            .FirstOrDefaultAsync(ct);

        if (workItem is null)
        {
            return NotFound(new ProblemDetails
            {
                Status = StatusCodes.Status404NotFound,
                Title = "Work item not found",
                Detail = $"Work item {request.WorkItemId} does not exist."
            });
        }

        if (workItem.ProjectId != projectId)
        {
            return InvalidRequest(
                "Cross-project work item mismatch",
                "Work item belongs to a different project.");
        }

        var now = DateTime.UtcNow;
        await using var transaction = await db.Database.BeginTransactionAsync(ct);

        if (item.LinkedWorkItemId != workItem.Id)
        {
            item.LinkedWorkItemId = workItem.Id;
            db.WorkItemHistory.Add(new WorkItemHistory
            {
                WorkItemId = workItem.Id,
                ChangedByUserId = userId.Value,
                ChangedAt = now,
                FieldName = "TestRunItem",
                OldValue = null,
                NewValue = $"{item.CaseKeySnapshot} (Run #{item.TestRunId})",
                Summary = Truncate(
                    $"Linked {item.Status.ToString().ToLowerInvariant()} execution {item.CaseKeySnapshot} from Test Run \"{item.TestRun.Name}\"",
                    500)
            });

            await db.SaveChangesAsync(ct);
        }

        if (item.TestCaseId is int testCaseId && workItem.Type != WorkItemType.Epic)
        {
            var activeCaseKey = await db.TestCases
                .AsNoTracking()
                .Where(tc => tc.Id == testCaseId && tc.ProjectId == projectId)
                .Select(tc => tc.CaseKey)
                .FirstOrDefaultAsync(ct);

            if (activeCaseKey is not null)
            {
                var linkExists = await db.WorkItemTestCases
                    .IgnoreQueryFilters()
                    .AnyAsync(wt => wt.WorkItemId == workItem.Id && wt.TestCaseId == testCaseId, ct);

                if (!linkExists)
                {
                    await transaction.CreateSavepointAsync("BeforeTestCaseLink", ct);

                    var link = new WorkItemTestCase
                    {
                        WorkItemId = workItem.Id,
                        TestCaseId = testCaseId,
                        CreatedByUserId = userId.Value,
                        CreatedAt = now
                    };
                    var history = new WorkItemHistory
                    {
                        WorkItemId = workItem.Id,
                        ChangedByUserId = userId.Value,
                        ChangedAt = now,
                        FieldName = "TestCases",
                        OldValue = null,
                        NewValue = activeCaseKey,
                        Summary = $"Linked test case {activeCaseKey}"
                    };

                    db.WorkItemTestCases.Add(link);
                    db.WorkItemHistory.Add(history);

                    try
                    {
                        await db.SaveChangesAsync(ct);
                    }
                    catch (DbUpdateException ex) when (SqlExceptionHelper.IsUniqueViolation(ex))
                    {
                        await transaction.RollbackToSavepointAsync("BeforeTestCaseLink", ct);
                        db.Entry(link).State = EntityState.Detached;
                        db.Entry(history).State = EntityState.Detached;
                    }
                }
            }
        }

        await transaction.CommitAsync(ct);

        var linkedSummary = new TestRunLinkedWorkItemDto(
            workItem.Id,
            workItem.WorkItemKey,
            workItem.Type,
            workItem.Title,
            workItem.Status,
            workItem.Priority);

        return Ok(TestCaseHelper.ToTestRunItemDto(
            item,
            item.ExecutedByUser?.FullName,
            linkedSummary));
    }

    [HttpDelete("api/test-run-items/{itemId:int}/link-bug")]
    public async Task<IActionResult> UnlinkBug(int itemId, CancellationToken ct)
    {
        var userId = User.GetUserId();
        if (userId is null)
        {
            return Unauthorized();
        }

        var item = await db.TestRunItems
            .Include(i => i.TestRun)
            .FirstOrDefaultAsync(i => i.Id == itemId, ct);

        if (item is null)
        {
            return NotFound();
        }

        var access = await accessService.GetAccessAsync(item.TestRun.ProjectId, userId.Value, User.GetSystemRole(), ct);
        if (!access.CanManageTestRunBugs)
        {
            return Forbid();
        }

        if (item.LinkedWorkItemId is int oldWorkItemId)
        {
            item.LinkedWorkItemId = null;

            var oldWorkItemActive = await db.WorkItems
                .AsNoTracking()
                .AnyAsync(w => w.Id == oldWorkItemId, ct);

            if (oldWorkItemActive)
            {
                db.WorkItemHistory.Add(new WorkItemHistory
                {
                    WorkItemId = oldWorkItemId,
                    ChangedByUserId = userId.Value,
                    ChangedAt = DateTime.UtcNow,
                    FieldName = "TestRunItem",
                    OldValue = $"{item.CaseKeySnapshot} (Run #{item.TestRunId})",
                    NewValue = null,
                    Summary = Truncate(
                        $"Unlinked execution {item.CaseKeySnapshot} from Test Run \"{item.TestRun.Name}\"",
                        500)
                });
            }

            await db.SaveChangesAsync(ct);
        }

        return NoContent();
    }

    private static WorkItemPriority MapPriority(TestCasePriority priority) => priority switch
    {
        TestCasePriority.Low => WorkItemPriority.Low,
        TestCasePriority.Medium => WorkItemPriority.Medium,
        TestCasePriority.High => WorkItemPriority.High,
        TestCasePriority.Critical => WorkItemPriority.Critical,
        _ => WorkItemPriority.Medium
    };

    private static string BuildDefaultBugTitle(TestRunItem item) =>
        Truncate($"[{item.CaseKeySnapshot}] {item.TitleSnapshot}", 300);

    private static string BuildDefaultBugDescription(TestRunItem item)
    {
        var sb = new StringBuilder();
        sb.AppendLine($"**Source Test Run:** {item.TestRun.Name} (Run #{item.TestRunId})");

        if (!string.IsNullOrWhiteSpace(item.TestRun.Environment))
        {
            sb.AppendLine($"**Environment:** {item.TestRun.Environment}");
        }

        if (!string.IsNullOrWhiteSpace(item.ModulePathSnapshot))
        {
            sb.AppendLine($"**Module:** {item.ModulePathSnapshot}");
        }

        sb.AppendLine($"**Test Case:** {item.CaseKeySnapshot} — {item.TitleSnapshot}");
        sb.AppendLine($"**Execution Status:** {item.Status}");

        if (item.ExecutedByUser is not null && item.ExecutedAt.HasValue)
        {
            sb.AppendLine($"**Executed By:** {item.ExecutedByUser.FullName} at {item.ExecutedAt.Value:yyyy-MM-dd HH:mm} UTC");
        }

        if (!string.IsNullOrWhiteSpace(item.Comment))
        {
            sb.AppendLine();
            sb.AppendLine("**Failure Notes:**");
            sb.AppendLine(item.Comment.Trim());
        }

        if (!string.IsNullOrWhiteSpace(item.PreconditionsSnapshot))
        {
            sb.AppendLine();
            sb.AppendLine("**Preconditions:**");
            sb.AppendLine(item.PreconditionsSnapshot.Trim());
        }

        var steps = TestCaseHelper.ParseStepsSnapshotJson(item.StepsJsonSnapshot);
        if (steps.Count > 0)
        {
            sb.AppendLine();
            sb.AppendLine("**Test Steps:**");
            foreach (var step in steps)
            {
                var dataPart = string.IsNullOrWhiteSpace(step.TestData) ? string.Empty : $" (Data: {step.TestData})";
                var expectedPart = string.IsNullOrWhiteSpace(step.ExpectedResult) ? string.Empty : $" -> Expected: {step.ExpectedResult}";
                sb.AppendLine($"{step.StepNumber}. {step.Action}{dataPart}{expectedPart}");
            }
        }

        var attachmentCount = item.Attachments.Count;
        sb.AppendLine();
        if (attachmentCount > 0)
        {
            var fileNames = string.Join(", ", item.Attachments
                .OrderBy(a => a.UploadedAt)
                .ThenBy(a => a.Id)
                .Select(a => a.OriginalFileName));
            sb.AppendLine($"**Screenshots Attached:** {attachmentCount} ({fileNames})");
        }
        else
        {
            sb.AppendLine("**Screenshots Attached:** 0");
        }

        return Truncate(sb.ToString().TrimEnd(), 20000);
    }

    private static string Truncate(string value, int maxLength) =>
        value.Length <= maxLength ? value : value[..maxLength];

    private static BadRequestObjectResult InvalidRequest(string title, string detail) =>
        new(new ProblemDetails
        {
            Status = StatusCodes.Status400BadRequest,
            Title = title,
            Detail = detail
        });
}
