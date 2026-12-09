using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using TestCaseMgmt.Api.Contracts;
using TestCaseMgmt.Api.Data;
using TestCaseMgmt.Api.Domain.Entities;
using TestCaseMgmt.Api.Security;
using TestCaseMgmt.Api.Services;

namespace TestCaseMgmt.Api.Controllers;

/// <summary>
/// Manages discussion comments attached to work items with author and role-based permissions.
/// </summary>
[ApiController]
[Authorize]
public sealed class WorkItemCommentsController(
    AppDbContext db,
    ProjectAccessService accessService) : ControllerBase
{
    [HttpGet("api/work-items/{id:int}/comments")]
    public async Task<ActionResult<IReadOnlyList<WorkItemCommentDto>>> List(int id, CancellationToken ct)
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

        var comments = await db.WorkItemComments
            .AsNoTracking()
            .Where(c => c.WorkItemId == id)
            .OrderBy(c => c.CreatedAt)
            .ThenBy(c => c.Id)
            .Select(c => new WorkItemCommentDto(
                c.Id,
                c.WorkItemId,
                c.AuthorUserId,
                c.AuthorUser.FullName,
                c.AuthorUser.Username,
                c.Body,
                c.CreatedAt,
                c.UpdatedAt))
            .ToListAsync(ct);

        return Ok(comments);
    }

    [HttpPost("api/work-items/{id:int}/comments")]
    public async Task<ActionResult<WorkItemCommentDto>> Create(
        int id,
        [FromBody] CreateWorkItemCommentRequest request,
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
        if (!access.CanEditWorkItems)
        {
            return Forbid();
        }

        var trimmedBody = request.Body.Trim();
        if (string.IsNullOrWhiteSpace(trimmedBody))
        {
            return InvalidRequest("Invalid comment body", "Comment body is required.");
        }

        var now = DateTime.UtcNow;
        var comment = new WorkItemComment
        {
            WorkItemId = id,
            AuthorUserId = userId.Value,
            Body = trimmedBody,
            CreatedAt = now,
            UpdatedAt = now
        };

        db.WorkItemComments.Add(comment);
        await db.SaveChangesAsync(ct);

        var author = await db.Users
            .AsNoTracking()
            .Where(u => u.Id == userId.Value)
            .Select(u => new { u.FullName, u.Username })
            .FirstAsync(ct);

        var dto = new WorkItemCommentDto(
            comment.Id,
            comment.WorkItemId,
            comment.AuthorUserId,
            author.FullName,
            author.Username,
            comment.Body,
            comment.CreatedAt,
            comment.UpdatedAt);

        return Created($"/api/work-item-comments/{comment.Id}", dto);
    }

    [HttpPut("api/work-item-comments/{commentId:int}")]
    public async Task<ActionResult<WorkItemCommentDto>> Update(
        int commentId,
        [FromBody] UpdateWorkItemCommentRequest request,
        CancellationToken ct)
    {
        var userId = User.GetUserId();
        if (userId is null)
        {
            return Unauthorized();
        }

        var comment = await db.WorkItemComments
            .Include(c => c.WorkItem)
            .Include(c => c.AuthorUser)
            .FirstOrDefaultAsync(c => c.Id == commentId, ct);

        if (comment is null)
        {
            return NotFound();
        }

        var access = await accessService.GetAccessAsync(
            comment.WorkItem.ProjectId,
            userId.Value,
            User.GetSystemRole(),
            ct);

        if (!access.CanEditWorkItems || comment.AuthorUserId != userId.Value)
        {
            return Forbid();
        }

        var trimmedBody = request.Body.Trim();
        if (string.IsNullOrWhiteSpace(trimmedBody))
        {
            return InvalidRequest("Invalid comment body", "Comment body is required.");
        }

        comment.Body = trimmedBody;
        comment.UpdatedAt = DateTime.UtcNow;
        await db.SaveChangesAsync(ct);

        return Ok(new WorkItemCommentDto(
            comment.Id,
            comment.WorkItemId,
            comment.AuthorUserId,
            comment.AuthorUser.FullName,
            comment.AuthorUser.Username,
            comment.Body,
            comment.CreatedAt,
            comment.UpdatedAt));
    }

    [HttpDelete("api/work-item-comments/{commentId:int}")]
    public async Task<IActionResult> Delete(int commentId, CancellationToken ct)
    {
        var userId = User.GetUserId();
        if (userId is null)
        {
            return Unauthorized();
        }

        var comment = await db.WorkItemComments
            .Include(c => c.WorkItem)
            .FirstOrDefaultAsync(c => c.Id == commentId, ct);

        if (comment is null)
        {
            return NotFound();
        }

        var access = await accessService.GetAccessAsync(
            comment.WorkItem.ProjectId,
            userId.Value,
            User.GetSystemRole(),
            ct);

        var isOwnEditableComment = access.CanEditWorkItems && comment.AuthorUserId == userId.Value;
        if (!access.CanDeleteWorkItems && !isOwnEditableComment)
        {
            return Forbid();
        }

        var now = DateTime.UtcNow;
        comment.DeletedAt = now;
        comment.UpdatedAt = now;
        await db.SaveChangesAsync(ct);

        return NoContent();
    }

    private static BadRequestObjectResult InvalidRequest(string title, string detail) =>
        new(new ProblemDetails
        {
            Status = StatusCodes.Status400BadRequest,
            Title = title,
            Detail = detail
        });
}
