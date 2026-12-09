using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using TestCaseMgmt.Api.Contracts;
using TestCaseMgmt.Api.Domain;
using TestCaseMgmt.Api.Security;
using TestCaseMgmt.Api.Services;

namespace TestCaseMgmt.Api.Controllers;

/// <summary>
/// Exposes requirement hierarchy trees and test execution coverage reporting for a project.
/// </summary>
[ApiController]
[Authorize]
public sealed class RequirementsController(
    ProjectAccessService accessService,
    TraceabilityCoverageService coverageService) : ControllerBase
{
    [HttpGet("api/projects/{projectId:int}/requirements/tree")]
    public async Task<ActionResult<IReadOnlyList<RequirementTreeNodeDto>>> GetTree(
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

        var tree = await coverageService.BuildRequirementsTreeAsync(projectId, ct);
        return Ok(tree);
    }

    [HttpGet("api/projects/{projectId:int}/requirements/coverage")]
    public async Task<ActionResult<RequirementsCoverageResponseDto>> GetCoverage(
        int projectId,
        [FromQuery] string? search = null,
        [FromQuery] WorkItemType? type = null,
        [FromQuery] WorkItemStatus? status = null,
        [FromQuery] WorkItemPriority? priority = null,
        [FromQuery] CoverageStatus? coverageStatus = null,
        [FromQuery] int? epicId = null,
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

        if (coverageStatus.HasValue && !Enum.IsDefined(coverageStatus.Value))
        {
            return InvalidRequest("Invalid coverage status", "Specify a valid coverage status filter.");
        }

        var response = await coverageService.GetRequirementsCoverageAsync(
            projectId,
            search,
            type,
            status,
            priority,
            coverageStatus,
            epicId,
            ct);

        return Ok(response);
    }

    private static BadRequestObjectResult InvalidRequest(string title, string detail) =>
        new(new ProblemDetails
        {
            Status = StatusCodes.Status400BadRequest,
            Title = title,
            Detail = detail
        });
}
