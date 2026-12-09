using System.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using TestCaseMgmt.Api.Contracts;
using TestCaseMgmt.Api.Data;
using TestCaseMgmt.Api.Domain;
using TestCaseMgmt.Api.Domain.Entities;
using TestCaseMgmt.Api.Security;
using TestCaseMgmt.Api.Services;

namespace TestCaseMgmt.Api.Controllers;

/// <summary>
/// Manages unified project work items, hierarchy validation, status transitions, and change history.
/// </summary>
[ApiController]
[Authorize]
public sealed class WorkItemsController(
    AppDbContext db,
    ProjectAccessService accessService,
    WorkItemNumberService workItemNumberService) : ControllerBase
{
    [HttpGet("api/projects/{projectId:int}/work-items")]
    public async Task<ActionResult<IReadOnlyList<WorkItemSummaryDto>>> List(
        int projectId,
        [FromQuery] WorkItemType? type = null,
        [FromQuery] WorkItemStatus? status = null,
        [FromQuery] WorkItemPriority? priority = null,
        [FromQuery] int? assigneeUserId = null,
        [FromQuery] bool? unassigned = null,
        [FromQuery] int? parentId = null,
        [FromQuery] string? search = null,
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

        if (type.HasValue && !Enum.IsDefined(type.Value))
        {
            return InvalidRequest("Invalid work item type", "Specify a valid work item type filter.");
        }

        if (status.HasValue && !Enum.IsDefined(status.Value))
        {
            return InvalidRequest("Invalid work item status", "Specify a valid work item status filter.");
        }

        if (priority.HasValue && !Enum.IsDefined(priority.Value))
        {
            return InvalidRequest("Invalid work item priority", "Specify a valid work item priority filter.");
        }

        var query = db.WorkItems
            .AsNoTracking()
            .Where(w => w.ProjectId == projectId);

        if (type.HasValue)
        {
            query = query.Where(w => w.Type == type.Value);
        }

        if (status.HasValue)
        {
            query = query.Where(w => w.Status == status.Value);
        }

        if (priority.HasValue)
        {
            query = query.Where(w => w.Priority == priority.Value);
        }

        if (unassigned == true)
        {
            query = query.Where(w => w.AssigneeUserId == null);
        }
        else if (assigneeUserId.HasValue)
        {
            query = query.Where(w => w.AssigneeUserId == assigneeUserId.Value);
        }

        if (parentId.HasValue)
        {
            query = query.Where(w => w.ParentId == parentId.Value);
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLowerInvariant();
            query = query.Where(w =>
                w.WorkItemKey.ToLower().Contains(term) ||
                w.Title.ToLower().Contains(term));
        }

        var rows = await query
            .OrderByDescending(w => w.WorkItemNumber)
            .Select(w => new
            {
                w.Id,
                w.ProjectId,
                w.WorkItemNumber,
                w.WorkItemKey,
                w.Type,
                w.Title,
                w.Status,
                w.Priority,
                w.ParentId,
                ParentKey = w.Parent != null ? w.Parent.WorkItemKey : null,
                ParentTitle = w.Parent != null ? w.Parent.Title : null,
                w.AssigneeUserId,
                AssigneeName = w.AssigneeUser != null ? w.AssigneeUser.FullName : null,
                ChildCount = w.Children.Count(),
                CommentCount = w.Comments.Count(),
                LinkedTestCaseCount = w.TestCaseLinks.Count(),
                w.RowVersion,
                w.CreatedByUserId,
                w.UpdatedByUserId,
                w.CreatedAt,
                w.UpdatedAt
            })
            .ToListAsync(ct);

        var result = rows.Select(r => new WorkItemSummaryDto(
            r.Id,
            r.ProjectId,
            r.WorkItemNumber,
            r.WorkItemKey,
            r.Type,
            r.Title,
            r.Status,
            r.Priority,
            r.ParentId,
            r.ParentKey,
            r.ParentTitle,
            r.AssigneeUserId,
            r.AssigneeName,
            r.ChildCount,
            r.CommentCount,
            r.LinkedTestCaseCount,
            Convert.ToBase64String(r.RowVersion),
            r.CreatedByUserId,
            r.UpdatedByUserId,
            r.CreatedAt,
            r.UpdatedAt)).ToList();

        return Ok(result);
    }

    [HttpGet("api/work-items/{id:int}")]
    public async Task<ActionResult<WorkItemDetailDto>> GetById(int id, CancellationToken ct)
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

        var dto = await LoadDetailDtoAsync(id, ct);
        return dto is null ? NotFound() : Ok(dto);
    }

    [HttpPost("api/projects/{projectId:int}/work-items")]
    public async Task<ActionResult<WorkItemDetailDto>> Create(
        int projectId,
        [FromBody] CreateWorkItemRequest request,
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

        if (!access.CanEditWorkItems)
        {
            return Forbid();
        }

        if (!Enum.IsDefined(request.Type))
        {
            return InvalidRequest("Invalid work item type", "Specify a valid work item type.");
        }

        var status = request.Status ?? WorkItemStatus.Backlog;
        if (!Enum.IsDefined(status))
        {
            return InvalidRequest("Invalid work item status", "Specify a valid work item status.");
        }

        var priority = request.Priority ?? WorkItemPriority.Medium;
        if (!Enum.IsDefined(priority))
        {
            return InvalidRequest("Invalid work item priority", "Specify a valid work item priority.");
        }

        var trimmedTitle = request.Title.Trim();
        if (string.IsNullOrWhiteSpace(trimmedTitle))
        {
            return InvalidRequest("Invalid work item title", "Work item title is required.");
        }

        var (_, parentError) = await ValidateParentAsync(projectId, workItemId: null, request.ParentId, ct);
        if (parentError is not null)
        {
            return parentError;
        }

        var (_, assigneeError) = await ValidateAssigneeAsync(projectId, request.AssigneeUserId, ct);
        if (assigneeError is not null)
        {
            return assigneeError;
        }

        var projectCode = await db.Projects
            .AsNoTracking()
            .Where(p => p.Id == projectId)
            .Select(p => p.Code)
            .FirstAsync(ct);

        var now = DateTime.UtcNow;

        await using var transaction = await db.Database.BeginTransactionAsync(ct);

        var (workItemNumber, workItemKey) = await workItemNumberService.AllocateNextWorkItemKeyAsync(
            projectId,
            projectCode,
            ct);

        var workItem = new WorkItem
        {
            ProjectId = projectId,
            WorkItemNumber = workItemNumber,
            WorkItemKey = workItemKey,
            Type = request.Type,
            ParentId = request.ParentId,
            Title = trimmedTitle,
            Description = NormalizeOptionalText(request.Description),
            AcceptanceCriteria = NormalizeOptionalText(request.AcceptanceCriteria),
            Status = status,
            Priority = priority,
            AssigneeUserId = request.AssigneeUserId,
            CreatedByUserId = userId.Value,
            UpdatedByUserId = userId.Value,
            CreatedAt = now,
            UpdatedAt = now
        };

        db.WorkItems.Add(workItem);
        await db.SaveChangesAsync(ct);

        db.WorkItemHistory.Add(new WorkItemHistory
        {
            WorkItemId = workItem.Id,
            ChangedByUserId = userId.Value,
            ChangedAt = now,
            FieldName = "Created",
            OldValue = null,
            NewValue = workItem.WorkItemKey,
            Summary = $"Created {workItem.Type} {workItem.WorkItemKey} ({workItem.Status})"
        });

        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);

        var dto = await LoadDetailDtoAsync(workItem.Id, ct);
        return Created($"/api/work-items/{workItem.Id}", dto);
    }

    [HttpPut("api/work-items/{id:int}")]
    public async Task<ActionResult<WorkItemDetailDto>> Update(
        int id,
        [FromBody] UpdateWorkItemRequest request,
        CancellationToken ct)
    {
        var userId = User.GetUserId();
        if (userId is null)
        {
            return Unauthorized();
        }

        if (!TryParseRowVersion(request.RowVersion, out var expectedRowVersion, out var rowVersionError))
        {
            return rowVersionError!;
        }

        var workItem = await db.WorkItems
            .FirstOrDefaultAsync(w => w.Id == id, ct);

        if (workItem is null)
        {
            return NotFound();
        }

        var access = await accessService.GetAccessAsync(workItem.ProjectId, userId.Value, User.GetSystemRole(), ct);
        if (!access.CanEditWorkItems)
        {
            return Forbid();
        }

        if (!expectedRowVersion.SequenceEqual(workItem.RowVersion))
        {
            return Conflict(ConcurrencyConflictProblem());
        }

        if (!Enum.IsDefined(request.Type))
        {
            return InvalidRequest("Invalid work item type", "Specify a valid work item type.");
        }

        if (!Enum.IsDefined(request.Status))
        {
            return InvalidRequest("Invalid work item status", "Specify a valid work item status.");
        }

        if (!Enum.IsDefined(request.Priority))
        {
            return InvalidRequest("Invalid work item priority", "Specify a valid work item priority.");
        }

        var trimmedTitle = request.Title.Trim();
        if (string.IsNullOrWhiteSpace(trimmedTitle))
        {
            return InvalidRequest("Invalid work item title", "Work item title is required.");
        }

        string? oldParentKey = null;
        string? newParentKey = null;
        if (request.ParentId != workItem.ParentId)
        {
            if (workItem.ParentId is int oldParentId)
            {
                oldParentKey = await db.WorkItems
                    .AsNoTracking()
                    .Where(w => w.Id == oldParentId)
                    .Select(w => w.WorkItemKey)
                    .FirstOrDefaultAsync(ct);
            }

            var (resolvedParentKey, parentError) = await ValidateParentAsync(
                workItem.ProjectId,
                workItem.Id,
                request.ParentId,
                ct);
            if (parentError is not null)
            {
                return parentError;
            }

            newParentKey = resolvedParentKey;
        }

        string? oldAssigneeName = null;
        string? newAssigneeName = null;
        if (request.AssigneeUserId != workItem.AssigneeUserId)
        {
            if (workItem.AssigneeUserId is int oldAssigneeId)
            {
                oldAssigneeName = await db.Users
                    .AsNoTracking()
                    .Where(u => u.Id == oldAssigneeId)
                    .Select(u => u.FullName)
                    .FirstOrDefaultAsync(ct);
            }

            var (resolvedAssigneeName, assigneeError) = await ValidateAssigneeAsync(
                workItem.ProjectId,
                request.AssigneeUserId,
                ct);
            if (assigneeError is not null)
            {
                return assigneeError;
            }

            newAssigneeName = resolvedAssigneeName;
        }

        var newDescription = NormalizeOptionalText(request.Description);
        var newAcceptanceCriteria = NormalizeOptionalText(request.AcceptanceCriteria);
        var now = DateTime.UtcNow;

        var historyEntries = BuildUpdateHistoryEntries(
            workItem,
            userId.Value,
            now,
            request.Type,
            trimmedTitle,
            newDescription,
            newAcceptanceCriteria,
            request.Status,
            request.Priority,
            request.ParentId,
            oldParentKey,
            newParentKey,
            request.AssigneeUserId,
            oldAssigneeName,
            newAssigneeName);

        db.Entry(workItem).Property(x => x.RowVersion).OriginalValue = expectedRowVersion;

        workItem.Type = request.Type;
        workItem.ParentId = request.ParentId;
        workItem.Title = trimmedTitle;
        workItem.Description = newDescription;
        workItem.AcceptanceCriteria = newAcceptanceCriteria;
        workItem.Status = request.Status;
        workItem.Priority = request.Priority;
        workItem.AssigneeUserId = request.AssigneeUserId;
        workItem.UpdatedByUserId = userId.Value;
        workItem.UpdatedAt = now;

        if (historyEntries.Count > 0)
        {
            db.WorkItemHistory.AddRange(historyEntries);
        }

        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateConcurrencyException)
        {
            return Conflict(ConcurrencyConflictProblem());
        }

        var dto = await LoadDetailDtoAsync(workItem.Id, ct);
        return Ok(dto);
    }

    [HttpPatch("api/work-items/{id:int}/status")]
    public async Task<ActionResult<WorkItemDetailDto>> UpdateStatus(
        int id,
        [FromBody] UpdateWorkItemStatusRequest request,
        CancellationToken ct)
    {
        var userId = User.GetUserId();
        if (userId is null)
        {
            return Unauthorized();
        }

        if (!TryParseRowVersion(request.RowVersion, out var expectedRowVersion, out var rowVersionError))
        {
            return rowVersionError!;
        }

        if (!Enum.IsDefined(request.Status))
        {
            return InvalidRequest("Invalid work item status", "Specify a valid work item status.");
        }

        var workItem = await db.WorkItems.FirstOrDefaultAsync(w => w.Id == id, ct);
        if (workItem is null)
        {
            return NotFound();
        }

        var access = await accessService.GetAccessAsync(workItem.ProjectId, userId.Value, User.GetSystemRole(), ct);
        if (!access.CanEditWorkItems)
        {
            return Forbid();
        }

        if (!expectedRowVersion.SequenceEqual(workItem.RowVersion))
        {
            return Conflict(ConcurrencyConflictProblem());
        }

        if (workItem.Status != request.Status)
        {
            var now = DateTime.UtcNow;
            var oldStatus = workItem.Status;

            db.Entry(workItem).Property(x => x.RowVersion).OriginalValue = expectedRowVersion;

            workItem.Status = request.Status;
            workItem.UpdatedByUserId = userId.Value;
            workItem.UpdatedAt = now;

            db.WorkItemHistory.Add(new WorkItemHistory
            {
                WorkItemId = workItem.Id,
                ChangedByUserId = userId.Value,
                ChangedAt = now,
                FieldName = "Status",
                OldValue = oldStatus.ToString(),
                NewValue = request.Status.ToString(),
                Summary = $"Changed status from {oldStatus} to {request.Status}"
            });

            try
            {
                await db.SaveChangesAsync(ct);
            }
            catch (DbUpdateConcurrencyException)
            {
                return Conflict(ConcurrencyConflictProblem());
            }
        }

        var dto = await LoadDetailDtoAsync(workItem.Id, ct);
        return Ok(dto);
    }

    [HttpDelete("api/work-items/{id:int}")]
    public async Task<IActionResult> Delete(int id, CancellationToken ct)
    {
        var userId = User.GetUserId();
        if (userId is null)
        {
            return Unauthorized();
        }

        var workItem = await db.WorkItems.FirstOrDefaultAsync(w => w.Id == id, ct);
        if (workItem is null)
        {
            return NotFound();
        }

        var access = await accessService.GetAccessAsync(workItem.ProjectId, userId.Value, User.GetSystemRole(), ct);
        if (!access.CanDeleteWorkItems)
        {
            return Forbid();
        }

        var now = DateTime.UtcNow;

        await using var transaction = await db.Database.BeginTransactionAsync(ct);

        var activeChildren = await db.WorkItems
            .Where(w => w.ParentId == id)
            .ToListAsync(ct);

        foreach (var child in activeChildren)
        {
            child.ParentId = null;
            child.UpdatedByUserId = userId.Value;
            child.UpdatedAt = now;

            db.WorkItemHistory.Add(new WorkItemHistory
            {
                WorkItemId = child.Id,
                ChangedByUserId = userId.Value,
                ChangedAt = now,
                FieldName = "Parent",
                OldValue = workItem.WorkItemKey,
                NewValue = null,
                Summary = $"Cleared parent {workItem.WorkItemKey} because it was deleted"
            });
        }

        workItem.DeletedAt = now;
        workItem.UpdatedByUserId = userId.Value;
        workItem.UpdatedAt = now;

        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);

        return NoContent();
    }

    [HttpGet("api/work-items/{id:int}/history")]
    public async Task<ActionResult<IReadOnlyList<WorkItemHistoryDto>>> GetHistory(int id, CancellationToken ct)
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

        var history = await db.WorkItemHistory
            .AsNoTracking()
            .Where(h => h.WorkItemId == id)
            .OrderByDescending(h => h.ChangedAt)
            .ThenByDescending(h => h.Id)
            .Select(h => new WorkItemHistoryDto(
                h.Id,
                h.WorkItemId,
                h.ChangedByUserId,
                h.ChangedByUser.FullName,
                h.ChangedAt,
                h.FieldName,
                h.OldValue,
                h.NewValue,
                h.Summary))
            .ToListAsync(ct);

        return Ok(history);
    }

    private async Task<WorkItemDetailDto?> LoadDetailDtoAsync(int id, CancellationToken ct)
    {
        var row = await db.WorkItems
            .AsNoTracking()
            .Where(w => w.Id == id)
            .Select(w => new
            {
                w.Id,
                w.ProjectId,
                w.WorkItemNumber,
                w.WorkItemKey,
                w.Type,
                w.Title,
                w.Description,
                w.AcceptanceCriteria,
                w.Status,
                w.Priority,
                w.ParentId,
                Parent = w.Parent == null
                    ? null
                    : new WorkItemParentSummaryDto(
                        w.Parent.Id,
                        w.Parent.WorkItemKey,
                        w.Parent.Title,
                        w.Parent.Type,
                        w.Parent.Status),
                Children = w.Children
                    .OrderBy(c => c.WorkItemNumber)
                    .Select(c => new WorkItemChildSummaryDto(
                        c.Id,
                        c.WorkItemKey,
                        c.Title,
                        c.Type,
                        c.Status,
                        c.Priority,
                        c.AssigneeUserId,
                        c.AssigneeUser != null ? c.AssigneeUser.FullName : null))
                    .ToList(),
                w.AssigneeUserId,
                AssigneeName = w.AssigneeUser != null ? w.AssigneeUser.FullName : null,
                w.CreatedByUserId,
                CreatedByName = w.CreatedByUser.FullName,
                w.UpdatedByUserId,
                UpdatedByName = w.UpdatedByUser.FullName,
                CommentCount = w.Comments.Count(),
                LinkedTestCaseCount = w.TestCaseLinks.Count(),
                w.RowVersion,
                w.CreatedAt,
                w.UpdatedAt
            })
            .FirstOrDefaultAsync(ct);

        if (row is null)
        {
            return null;
        }

        return new WorkItemDetailDto(
            row.Id,
            row.ProjectId,
            row.WorkItemNumber,
            row.WorkItemKey,
            row.Type,
            row.Title,
            row.Description,
            row.AcceptanceCriteria,
            row.Status,
            row.Priority,
            row.ParentId,
            row.Parent,
            row.Children,
            row.AssigneeUserId,
            row.AssigneeName,
            row.CreatedByUserId,
            row.CreatedByName,
            row.UpdatedByUserId,
            row.UpdatedByName,
            row.CommentCount,
            row.LinkedTestCaseCount,
            Convert.ToBase64String(row.RowVersion),
            row.CreatedAt,
            row.UpdatedAt);
    }

    private async Task<(string? ParentKey, ActionResult? Error)> ValidateParentAsync(
        int projectId,
        int? workItemId,
        int? parentId,
        CancellationToken ct)
    {
        if (parentId is null)
        {
            return (null, null);
        }

        if (workItemId.HasValue && parentId.Value == workItemId.Value)
        {
            return (null, BadRequest(CycleDetectedProblem()));
        }

        var parent = await db.WorkItems
            .AsNoTracking()
            .Where(w => w.Id == parentId.Value)
            .Select(w => new { w.Id, w.ProjectId, w.WorkItemKey })
            .FirstOrDefaultAsync(ct);

        if (parent is null)
        {
            return (null, NotFound(new ProblemDetails
            {
                Status = StatusCodes.Status404NotFound,
                Title = "Parent work item not found",
                Detail = $"Parent work item {parentId.Value} does not exist."
            }));
        }

        if (parent.ProjectId != projectId)
        {
            return (null, InvalidRequest(
                "Cross-project parent mismatch",
                "Parent work item belongs to a different project."));
        }

        if (workItemId.HasValue && await IsDescendantAsync(workItemId.Value, parentId.Value, ct))
        {
            return (null, BadRequest(CycleDetectedProblem()));
        }

        return (parent.WorkItemKey, null);
    }

    private async Task<(string? AssigneeName, ActionResult? Error)> ValidateAssigneeAsync(
        int projectId,
        int? assigneeUserId,
        CancellationToken ct)
    {
        if (assigneeUserId is null)
        {
            return (null, null);
        }

        var assignee = await db.Users
            .AsNoTracking()
            .Where(u => u.Id == assigneeUserId.Value)
            .Select(u => new
            {
                u.Id,
                u.FullName,
                u.IsActive,
                u.SystemRole,
                IsMember = u.ProjectMemberships.Any(pm => pm.ProjectId == projectId)
            })
            .FirstOrDefaultAsync(ct);

        if (assignee is null)
        {
            return (null, NotFound(new ProblemDetails
            {
                Status = StatusCodes.Status404NotFound,
                Title = "Assignee user not found",
                Detail = $"User {assigneeUserId.Value} does not exist."
            }));
        }

        if (!assignee.IsActive)
        {
            return (null, InvalidRequest(
                "Assignee is inactive",
                "Cannot assign a work item to an inactive user."));
        }

        if (assignee.SystemRole != SystemRole.Admin && !assignee.IsMember)
        {
            return (null, InvalidRequest(
                "Assignee is not a project member",
                "The selected assignee is not a member of this project."));
        }

        return (assignee.FullName, null);
    }

    /// <summary>
    /// Parameterized SQL Server Recursive CTE checking whether candidateId is inside rootWorkItemId's subtree.
    /// </summary>
    private async Task<bool> IsDescendantAsync(int rootWorkItemId, int candidateId, CancellationToken ct)
    {
        var connection = db.Database.GetDbConnection();
        var shouldClose = connection.State != ConnectionState.Open;
        if (shouldClose)
        {
            await connection.OpenAsync(ct);
        }

        try
        {
            await using var command = connection.CreateCommand();
            command.Transaction = db.Database.CurrentTransaction?.GetDbTransaction();
            command.CommandText = """
                WITH Descendants AS (
                    SELECT Id
                    FROM WorkItems
                    WHERE Id = @rootWorkItemId AND DeletedAt IS NULL
                    UNION ALL
                    SELECT w.Id
                    FROM WorkItems w
                    INNER JOIN Descendants d ON w.ParentId = d.Id
                    WHERE w.DeletedAt IS NULL
                )
                SELECT CASE WHEN EXISTS (SELECT 1 FROM Descendants WHERE Id = @candidateId) THEN 1 ELSE 0 END
                OPTION (MAXRECURSION 0);
                """;

            command.Parameters.Add(new SqlParameter("@rootWorkItemId", SqlDbType.Int) { Value = rootWorkItemId });
            command.Parameters.Add(new SqlParameter("@candidateId", SqlDbType.Int) { Value = candidateId });

            var result = await command.ExecuteScalarAsync(ct);
            return Convert.ToInt32(result) == 1;
        }
        finally
        {
            if (shouldClose)
            {
                await connection.CloseAsync();
            }
        }
    }

    private static List<WorkItemHistory> BuildUpdateHistoryEntries(
        WorkItem existing,
        int changedByUserId,
        DateTime changedAt,
        WorkItemType newType,
        string newTitle,
        string? newDescription,
        string? newAcceptanceCriteria,
        WorkItemStatus newStatus,
        WorkItemPriority newPriority,
        int? newParentId,
        string? oldParentKey,
        string? newParentKey,
        int? newAssigneeUserId,
        string? oldAssigneeName,
        string? newAssigneeName)
    {
        var entries = new List<WorkItemHistory>();

        void AddEntry(string fieldName, string? oldVal, string? newVal, string summary) =>
            entries.Add(new WorkItemHistory
            {
                WorkItemId = existing.Id,
                ChangedByUserId = changedByUserId,
                ChangedAt = changedAt,
                FieldName = fieldName,
                OldValue = oldVal,
                NewValue = newVal,
                Summary = summary
            });

        if (existing.Type != newType)
        {
            AddEntry(
                "Type",
                existing.Type.ToString(),
                newType.ToString(),
                $"Changed type from {existing.Type} to {newType}");
        }

        if (existing.Status != newStatus)
        {
            AddEntry(
                "Status",
                existing.Status.ToString(),
                newStatus.ToString(),
                $"Changed status from {existing.Status} to {newStatus}");
        }

        if (existing.Priority != newPriority)
        {
            AddEntry(
                "Priority",
                existing.Priority.ToString(),
                newPriority.ToString(),
                $"Changed priority from {existing.Priority} to {newPriority}");
        }

        if (existing.AssigneeUserId != newAssigneeUserId)
        {
            var summary = (oldAssigneeName, newAssigneeName) switch
            {
                (null, not null) => $"Assigned to {newAssigneeName}",
                (not null, null) => $"Unassigned (was {oldAssigneeName})",
                _ => $"Reassigned from {oldAssigneeName} to {newAssigneeName}"
            };

            AddEntry("Assignee", oldAssigneeName, newAssigneeName, summary);
        }

        if (existing.ParentId != newParentId)
        {
            var summary = (oldParentKey, newParentKey) switch
            {
                (null, not null) => $"Set parent to {newParentKey}",
                (not null, null) => $"Cleared parent (was {oldParentKey})",
                _ => $"Changed parent from {oldParentKey} to {newParentKey}"
            };

            AddEntry("Parent", oldParentKey, newParentKey, summary);
        }

        if (!string.Equals(existing.Title, newTitle, StringComparison.Ordinal))
        {
            AddEntry("Title", existing.Title, newTitle, "Updated title");
        }

        if (!string.Equals(existing.Description, newDescription, StringComparison.Ordinal))
        {
            AddEntry("Description", existing.Description, newDescription, "Updated description");
        }

        if (!string.Equals(existing.AcceptanceCriteria, newAcceptanceCriteria, StringComparison.Ordinal))
        {
            AddEntry(
                "AcceptanceCriteria",
                existing.AcceptanceCriteria,
                newAcceptanceCriteria,
                "Updated acceptance criteria");
        }

        return entries;
    }

    private static bool TryParseRowVersion(
        string rawRowVersion,
        out byte[] rowVersion,
        out ActionResult? error)
    {
        try
        {
            rowVersion = Convert.FromBase64String(rawRowVersion.Trim());
        }
        catch (FormatException)
        {
            rowVersion = [];
            error = InvalidRequest("Invalid rowVersion", "rowVersion must be a valid Base64 string.");
            return false;
        }

        if (rowVersion.Length == 0)
        {
            error = InvalidRequest("Invalid rowVersion", "rowVersion is required.");
            return false;
        }

        error = null;
        return true;
    }

    private static string? NormalizeOptionalText(string? value) =>
        string.IsNullOrWhiteSpace(value) ? null : value.Trim();

    private static BadRequestObjectResult InvalidRequest(string title, string detail) =>
        new(new ProblemDetails
        {
            Status = StatusCodes.Status400BadRequest,
            Title = title,
            Detail = detail
        });

    private static ProblemDetails CycleDetectedProblem()
    {
        var problem = new ProblemDetails
        {
            Status = StatusCodes.Status400BadRequest,
            Title = "Work item hierarchy cycle detected",
            Detail = "Cannot move a work item under itself or one of its descendants."
        };
        problem.Extensions["code"] = "WORK_ITEM_CYCLE_DETECTED";
        return problem;
    }

    private static ProblemDetails ConcurrencyConflictProblem()
    {
        var problem = new ProblemDetails
        {
            Status = StatusCodes.Status409Conflict,
            Title = "Work item concurrency conflict",
            Detail = "This work item was modified by another user. Reload the latest version and retry."
        };
        problem.Extensions["code"] = "CONCURRENCY_CONFLICT";
        return problem;
    }
}
