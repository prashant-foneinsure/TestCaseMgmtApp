using System.Data;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using TestCaseMgmt.Api.Contracts;
using TestCaseMgmt.Api.Data;
using TestCaseMgmt.Api.Domain;

namespace TestCaseMgmt.Api.Services;

/// <summary>
/// Shared work-item detail projection (including linked test run evidence) and parent/assignee validation.
/// </summary>
public sealed class WorkItemService(AppDbContext db)
{
    public async Task<WorkItemDetailDto?> LoadDetailDtoAsync(int id, CancellationToken ct = default)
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

        // Load linked test run items separately to avoid multi-collection Cartesian joins and preserve TestRun/Project filters.
        var linkedRunItems = await db.TestRunItems
            .AsNoTracking()
            .Where(i => i.LinkedWorkItemId == id)
            .OrderByDescending(i => i.ExecutedAt ?? i.TestRun.CreatedAt)
            .ThenByDescending(i => i.Id)
            .Select(i => new WorkItemLinkedRunItemDto(
                i.Id,
                i.TestRunId,
                i.TestRun.Name,
                i.TestRun.Environment,
                i.CaseKeySnapshot,
                i.TitleSnapshot,
                i.Status,
                i.Comment,
                i.ExecutedByUser != null ? i.ExecutedByUser.FullName : null,
                i.ExecutedAt,
                i.Attachments
                    .OrderBy(a => a.UploadedAt)
                    .ThenBy(a => a.Id)
                    .Select(a => new WorkItemLinkedAttachmentDto(
                        a.Id,
                        a.OriginalFileName,
                        a.ContentType,
                        a.SizeBytes))
                    .ToList()))
            .ToListAsync(ct);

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
            linkedRunItems,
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

    public async Task<(string? ParentKey, ActionResult? Error)> ValidateParentAsync(
        int projectId,
        int? workItemId,
        int? parentId,
        CancellationToken ct = default)
    {
        if (parentId is null)
        {
            return (null, null);
        }

        if (workItemId.HasValue && parentId.Value == workItemId.Value)
        {
            return (null, new BadRequestObjectResult(CycleDetectedProblem()));
        }

        var parent = await db.WorkItems
            .AsNoTracking()
            .Where(w => w.Id == parentId.Value)
            .Select(w => new { w.Id, w.ProjectId, w.WorkItemKey })
            .FirstOrDefaultAsync(ct);

        if (parent is null)
        {
            return (null, new NotFoundObjectResult(new ProblemDetails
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
            return (null, new BadRequestObjectResult(CycleDetectedProblem()));
        }

        return (parent.WorkItemKey, null);
    }

    public async Task<(string? AssigneeName, ActionResult? Error)> ValidateAssigneeAsync(
        int projectId,
        int? assigneeUserId,
        CancellationToken ct = default)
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
            return (null, new NotFoundObjectResult(new ProblemDetails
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
}
