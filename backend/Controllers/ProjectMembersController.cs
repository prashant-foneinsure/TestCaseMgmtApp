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
[Route("api/projects/{projectId:int}")]
public sealed class ProjectMembersController(
    AppDbContext db,
    ProjectAccessService accessService) : ControllerBase
{
    [HttpGet("members")]
    public async Task<ActionResult<IReadOnlyList<ProjectMemberDto>>> ListMembers(
        int projectId,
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

        if (!access.HasReadAccess)
        {
            return Forbid();
        }

        var members = await db.ProjectMembers
            .AsNoTracking()
            .Where(pm => pm.ProjectId == projectId)
            .OrderBy(pm => pm.Role)
            .ThenBy(pm => pm.User.FullName)
            .Select(pm => new ProjectMemberDto(
                pm.UserId,
                pm.User.FullName,
                pm.User.Username,
                pm.User.Email,
                pm.User.SystemRole,
                pm.User.IsActive,
                pm.Role))
            .ToListAsync(ct);

        return Ok(members);
    }

    [HttpGet("available-users")]
    public async Task<ActionResult<IReadOnlyList<UserLookupDto>>> ListAvailableUsers(
        int projectId,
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

        if (!access.CanManageProject)
        {
            return Forbid();
        }

        var query = db.Users
            .AsNoTracking()
            .Where(u => u.IsActive && !u.ProjectMemberships.Any(pm => pm.ProjectId == projectId));

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLower();
            query = query.Where(u =>
                u.FullName.ToLower().Contains(term) ||
                u.Username.ToLower().Contains(term) ||
                (u.Email != null && u.Email.ToLower().Contains(term)));
        }

        var users = await query
            .OrderBy(u => u.FullName)
            .Take(50)
            .Select(u => new UserLookupDto(u.Id, u.FullName, u.Username, u.Email))
            .ToListAsync(ct);

        return Ok(users);
    }

    [HttpPost("members")]
    public async Task<ActionResult<ProjectMemberDto>> AddMember(
        int projectId,
        [FromBody] AddProjectMemberRequest request,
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

        if (!access.CanManageProject)
        {
            return Forbid();
        }

        if (!Enum.IsDefined(request.Role))
        {
            return InvalidRequest("Invalid project role", "Specify a valid project role.");
        }

        User? targetUser;
        if (request.UserId is int targetUserId)
        {
            targetUser = await db.Users
                .AsNoTracking()
                .FirstOrDefaultAsync(u => u.Id == targetUserId, ct);
        }
        else if (!string.IsNullOrWhiteSpace(request.Username))
        {
            var normalizedUsername = request.Username.Trim().ToLower();
            targetUser = await db.Users
                .AsNoTracking()
                .FirstOrDefaultAsync(u => u.Username.ToLower() == normalizedUsername, ct);
        }
        else if (!string.IsNullOrWhiteSpace(request.Email))
        {
            var normalizedEmail = request.Email.Trim().ToLower();
            targetUser = await db.Users
                .AsNoTracking()
                .FirstOrDefaultAsync(u => u.Email != null && u.Email.ToLower() == normalizedEmail, ct);
        }
        else
        {
            return InvalidRequest("User identifier required", "Specify userId, username, or email.");
        }

        if (targetUser is null)
        {
            return NotFound(new ProblemDetails
            {
                Status = StatusCodes.Status404NotFound,
                Title = "User not found",
                Detail = "The specified user account does not exist."
            });
        }

        if (!targetUser.IsActive)
        {
            return InvalidRequest("User is inactive", "Inactive user accounts cannot be added to a project.");
        }

        var alreadyMember = await db.ProjectMembers
            .AsNoTracking()
            .AnyAsync(pm => pm.ProjectId == projectId && pm.UserId == targetUser.Id, ct);

        if (alreadyMember)
        {
            return Conflict(new ProblemDetails
            {
                Status = StatusCodes.Status409Conflict,
                Title = "User already assigned",
                Detail = $"{targetUser.FullName} is already a member of this project."
            });
        }

        var member = new ProjectMember
        {
            ProjectId = projectId,
            UserId = targetUser.Id,
            Role = request.Role
        };

        db.ProjectMembers.Add(member);
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException ex) when (SqlExceptionHelper.IsUniqueViolation(ex))
        {
            return Conflict(new ProblemDetails
            {
                Status = StatusCodes.Status409Conflict,
                Title = "User already assigned",
                Detail = $"{targetUser.FullName} is already a member of this project."
            });
        }

        var dto = new ProjectMemberDto(
            targetUser.Id,
            targetUser.FullName,
            targetUser.Username,
            targetUser.Email,
            targetUser.SystemRole,
            targetUser.IsActive,
            member.Role);

        return Created($"/api/projects/{projectId}/members", dto);
    }

    [HttpPut("members/{memberUserId:int}")]
    public async Task<ActionResult<ProjectMemberDto>> UpdateMemberRole(
        int projectId,
        int memberUserId,
        [FromBody] UpdateProjectMemberRoleRequest request,
        CancellationToken ct)
    {
        var userId = User.GetUserId();
        if (userId is null)
        {
            return Unauthorized();
        }

        var systemRole = User.GetSystemRole();
        var access = await accessService.GetAccessAsync(projectId, userId.Value, systemRole, ct);
        if (!access.ProjectExists)
        {
            return NotFound();
        }

        if (!access.CanManageProject)
        {
            return Forbid();
        }

        if (!Enum.IsDefined(request.Role))
        {
            return InvalidRequest("Invalid project role", "Specify a valid project role.");
        }

        var member = await db.ProjectMembers
            .Include(pm => pm.User)
            .FirstOrDefaultAsync(pm => pm.ProjectId == projectId && pm.UserId == memberUserId, ct);

        if (member is null)
        {
            return NotFound();
        }

        if (memberUserId == userId.Value &&
            systemRole != SystemRole.Admin &&
            request.Role != ProjectRole.Admin)
        {
            return InvalidRequest(
                "Cannot demote self",
                "You cannot downgrade your own project administrator role.");
        }

        member.Role = request.Role;
        await db.SaveChangesAsync(ct);

        return Ok(new ProjectMemberDto(
            member.UserId,
            member.User.FullName,
            member.User.Username,
            member.User.Email,
            member.User.SystemRole,
            member.User.IsActive,
            member.Role));
    }

    [HttpDelete("members/{memberUserId:int}")]
    public async Task<IActionResult> RemoveMember(
        int projectId,
        int memberUserId,
        CancellationToken ct)
    {
        var userId = User.GetUserId();
        if (userId is null)
        {
            return Unauthorized();
        }

        var systemRole = User.GetSystemRole();
        var access = await accessService.GetAccessAsync(projectId, userId.Value, systemRole, ct);
        if (!access.ProjectExists)
        {
            return NotFound();
        }

        if (!access.CanManageProject)
        {
            return Forbid();
        }

        var member = await db.ProjectMembers
            .FirstOrDefaultAsync(pm => pm.ProjectId == projectId && pm.UserId == memberUserId, ct);

        if (member is null)
        {
            return NotFound();
        }

        if (memberUserId == userId.Value && systemRole != SystemRole.Admin)
        {
            return InvalidRequest(
                "Cannot remove self",
                "You cannot remove your own project membership.");
        }

        db.ProjectMembers.Remove(member);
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
