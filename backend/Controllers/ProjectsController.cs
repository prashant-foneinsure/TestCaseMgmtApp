using System.Text.RegularExpressions;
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
[Route("api/projects")]
public sealed partial class ProjectsController(
    AppDbContext db,
    ProjectAccessService accessService) : ControllerBase
{
    [GeneratedRegex("^[A-Z0-9]{2,10}$", RegexOptions.Compiled)]
    private static partial Regex ProjectCodeRegex();

    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<ProjectDto>>> GetAll(
        [FromQuery] bool includeArchived = false,
        CancellationToken ct = default)
    {
        var userId = User.GetUserId();
        if (userId is null)
        {
            return Unauthorized();
        }

        var systemRole = User.GetSystemRole();
        var query = db.Projects.AsNoTracking();
        if (!includeArchived)
        {
            query = query.Where(p => !p.IsArchived);
        }

        if (systemRole == SystemRole.Admin)
        {
            var adminProjects = await query
                .OrderBy(p => p.Name)
                .Select(p => new ProjectDto(
                    p.Id,
                    p.Code,
                    p.Name,
                    p.Description,
                    p.NextCaseNumber,
                    p.IsArchived,
                    p.CreatedAt,
                    ProjectRole.Admin))
                .ToListAsync(ct);

            return Ok(adminProjects);
        }

        var memberProjects = await query
            .Where(p => p.Members.Any(m => m.UserId == userId.Value))
            .OrderBy(p => p.Name)
            .Select(p => new ProjectDto(
                p.Id,
                p.Code,
                p.Name,
                p.Description,
                p.NextCaseNumber,
                p.IsArchived,
                p.CreatedAt,
                p.Members.Where(m => m.UserId == userId.Value).Select(m => m.Role).First()))
            .ToListAsync(ct);

        return Ok(memberProjects);
    }

    [HttpGet("{id:int}")]
    public async Task<ActionResult<ProjectDto>> GetById(int id, CancellationToken ct)
    {
        var userId = User.GetUserId();
        if (userId is null)
        {
            return Unauthorized();
        }

        var access = await accessService.GetAccessAsync(id, userId.Value, User.GetSystemRole(), ct);
        if (!access.ProjectExists)
        {
            return NotFound();
        }

        if (!access.HasReadAccess || access.EffectiveRole is null)
        {
            return Forbid();
        }

        var project = await db.Projects
            .AsNoTracking()
            .Where(p => p.Id == id)
            .Select(p => new ProjectDto(
                p.Id,
                p.Code,
                p.Name,
                p.Description,
                p.NextCaseNumber,
                p.IsArchived,
                p.CreatedAt,
                access.EffectiveRole.Value))
            .FirstOrDefaultAsync(ct);

        return project is null ? NotFound() : Ok(project);
    }

    [HttpPost]
    public async Task<ActionResult<ProjectDto>> Create([FromBody] CreateProjectRequest request, CancellationToken ct)
    {
        var userId = User.GetUserId();
        if (userId is null)
        {
            return Unauthorized();
        }

        if (User.GetSystemRole() != SystemRole.Admin)
        {
            return Forbid();
        }

        var normalizedCode = request.Code.Trim().ToUpperInvariant();
        if (!ProjectCodeRegex().IsMatch(normalizedCode))
        {
            return BadRequest(new ProblemDetails
            {
                Status = StatusCodes.Status400BadRequest,
                Title = "Invalid project code",
                Detail = "Project code must be 2 to 10 uppercase alphanumeric characters."
            });
        }

        var trimmedName = request.Name.Trim();
        if (string.IsNullOrWhiteSpace(trimmedName))
        {
            return BadRequest(new ProblemDetails
            {
                Status = StatusCodes.Status400BadRequest,
                Title = "Invalid project name",
                Detail = "Project name is required."
            });
        }

        var codeExists = await db.Projects
            .IgnoreQueryFilters()
            .AnyAsync(p => p.Code == normalizedCode, ct);

        if (codeExists)
        {
            return Conflict(new ProblemDetails
            {
                Status = StatusCodes.Status409Conflict,
                Title = "Duplicate project code",
                Detail = $"A project with code '{normalizedCode}' already exists."
            });
        }

        var project = new Project
        {
            Code = normalizedCode,
            Name = trimmedName,
            Description = string.IsNullOrWhiteSpace(request.Description) ? null : request.Description.Trim(),
            NextCaseNumber = 1,
            NextWorkItemNumber = 1,
            IsArchived = false,
            CreatedAt = DateTime.UtcNow
        };

        db.Projects.Add(project);
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException ex) when (SqlExceptionHelper.IsUniqueViolation(ex))
        {
            return Conflict(new ProblemDetails
            {
                Status = StatusCodes.Status409Conflict,
                Title = "Duplicate project code",
                Detail = $"A project with code '{normalizedCode}' already exists."
            });
        }

        db.ProjectMembers.Add(new ProjectMember
        {
            ProjectId = project.Id,
            UserId = userId.Value,
            Role = ProjectRole.Admin
        });
        await db.SaveChangesAsync(ct);

        var dto = new ProjectDto(
            project.Id,
            project.Code,
            project.Name,
            project.Description,
            project.NextCaseNumber,
            project.IsArchived,
            project.CreatedAt,
            ProjectRole.Admin);

        return CreatedAtAction(nameof(GetById), new { id = project.Id }, dto);
    }

    [HttpPut("{id:int}")]
    public async Task<ActionResult<ProjectDto>> Update(
        int id,
        [FromBody] UpdateProjectRequest request,
        CancellationToken ct)
    {
        var userId = User.GetUserId();
        if (userId is null)
        {
            return Unauthorized();
        }

        var access = await accessService.GetAccessAsync(id, userId.Value, User.GetSystemRole(), ct);
        if (!access.ProjectExists)
        {
            return NotFound();
        }

        if (!access.CanManageProject)
        {
            return Forbid();
        }

        var project = await db.Projects.FirstOrDefaultAsync(p => p.Id == id, ct);
        if (project is null)
        {
            return NotFound();
        }

        if (!string.IsNullOrWhiteSpace(request.Code))
        {
            var normalizedCode = request.Code.Trim().ToUpperInvariant();
            if (!ProjectCodeRegex().IsMatch(normalizedCode))
            {
                return BadRequest(new ProblemDetails
                {
                    Status = StatusCodes.Status400BadRequest,
                    Title = "Invalid project code",
                    Detail = "Project code must be 2 to 10 uppercase alphanumeric characters."
                });
            }

            if (!string.Equals(project.Code, normalizedCode, StringComparison.Ordinal))
            {
                var duplicate = await db.Projects
                    .IgnoreQueryFilters()
                    .AnyAsync(p => p.Id != id && p.Code == normalizedCode, ct);

                if (duplicate)
                {
                    return Conflict(new ProblemDetails
                    {
                        Status = StatusCodes.Status409Conflict,
                        Title = "Duplicate project code",
                        Detail = $"A project with code '{normalizedCode}' already exists."
                    });
                }

                project.Code = normalizedCode;
            }
        }

        var trimmedName = request.Name.Trim();
        if (string.IsNullOrWhiteSpace(trimmedName))
        {
            return BadRequest(new ProblemDetails
            {
                Status = StatusCodes.Status400BadRequest,
                Title = "Invalid project name",
                Detail = "Project name is required."
            });
        }

        project.Name = trimmedName;
        project.Description = string.IsNullOrWhiteSpace(request.Description) ? null : request.Description.Trim();
        project.IsArchived = request.IsArchived;

        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException ex) when (SqlExceptionHelper.IsUniqueViolation(ex))
        {
            return Conflict(new ProblemDetails
            {
                Status = StatusCodes.Status409Conflict,
                Title = "Duplicate project code",
                Detail = $"A project with code '{project.Code}' already exists."
            });
        }

        return Ok(new ProjectDto(
            project.Id,
            project.Code,
            project.Name,
            project.Description,
            project.NextCaseNumber,
            project.IsArchived,
            project.CreatedAt,
            access.EffectiveRole!.Value));
    }

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id, CancellationToken ct)
    {
        var userId = User.GetUserId();
        if (userId is null)
        {
            return Unauthorized();
        }

        var access = await accessService.GetAccessAsync(id, userId.Value, User.GetSystemRole(), ct);
        if (!access.ProjectExists)
        {
            return NotFound();
        }

        if (!access.CanManageProject)
        {
            return Forbid();
        }

        var project = await db.Projects.FirstOrDefaultAsync(p => p.Id == id, ct);
        if (project is null)
        {
            return NotFound();
        }

        project.DeletedAt = DateTime.UtcNow;
        await db.SaveChangesAsync(ct);

        return NoContent();
    }
}
