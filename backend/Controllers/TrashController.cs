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

[ApiController]
[Authorize]
public sealed class TrashController(
    AppDbContext db,
    ProjectAccessService accessService) : ControllerBase
{
    private const int MaxModuleNameLength = 200;

    [HttpGet("api/trash/projects")]
    public async Task<ActionResult<IReadOnlyList<DeletedProjectDto>>> ListDeletedProjects(CancellationToken ct)
    {
        if (User.GetUserId() is null)
        {
            return Unauthorized();
        }

        if (User.GetSystemRole() != SystemRole.Admin)
        {
            return Forbid();
        }

        var projects = await db.Projects
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Where(p => p.DeletedAt != null)
            .OrderByDescending(p => p.DeletedAt)
            .ThenBy(p => p.Name)
            .Select(p => new DeletedProjectDto(
                p.Id,
                p.Code,
                p.Name,
                p.Description,
                p.DeletedAt!.Value,
                p.CreatedAt))
            .ToListAsync(ct);

        return Ok(projects);
    }

    [HttpPost("api/projects/{id:int}/restore")]
    public async Task<ActionResult<ProjectDto>> RestoreProject(int id, CancellationToken ct)
    {
        if (User.GetUserId() is null)
        {
            return Unauthorized();
        }

        if (User.GetSystemRole() != SystemRole.Admin)
        {
            return Forbid();
        }

        var project = await db.Projects
            .IgnoreQueryFilters()
            .FirstOrDefaultAsync(p => p.Id == id, ct);

        if (project is null)
        {
            return NotFound();
        }

        if (project.DeletedAt is null)
        {
            return BadRequest(new ProblemDetails
            {
                Status = StatusCodes.Status400BadRequest,
                Title = "Project is not in Trash",
                Detail = $"Project '{project.Code}' is already active."
            });
        }

        project.DeletedAt = null;
        await db.SaveChangesAsync(ct);

        return Ok(new ProjectDto(
            project.Id,
            project.Code,
            project.Name,
            project.Description,
            project.NextCaseNumber,
            project.IsArchived,
            project.CreatedAt,
            ProjectRole.Admin));
    }

    [HttpGet("api/projects/{projectId:int}/trash")]
    public async Task<ActionResult<ProjectTrashDto>> GetProjectTrash(int projectId, CancellationToken ct)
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

        if (!access.CanManageTrash)
        {
            return Forbid();
        }

        var allProjectModules = await db.Modules
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Where(m => m.ProjectId == projectId)
            .Select(m => new DeletedModuleInfo(
                m.Id,
                m.ProjectId,
                m.ParentId,
                m.Name,
                m.Description,
                m.DeletedAt))
            .ToListAsync(ct);

        var moduleLookup = allProjectModules.ToDictionary(m => m.Id);
        var deletedModules = allProjectModules
            .Where(m => m.DeletedAt != null)
            .OrderByDescending(m => m.DeletedAt)
            .ThenBy(m => m.Name)
            .ToList();

        var deletedChildrenByParent = deletedModules
            .Where(m => m.ParentId.HasValue)
            .GroupBy(m => m.ParentId!.Value)
            .ToDictionary(g => g.Key, g => g.Select(x => (x.Id, x.DeletedAt!.Value)).ToList());

        var deletedCaseCountsByModuleAndTimestamp = await db.TestCases
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Where(tc => tc.ProjectId == projectId && tc.DeletedAt != null)
            .GroupBy(tc => new { tc.ModuleId, DeletedAt = tc.DeletedAt!.Value })
            .Select(g => new { g.Key.ModuleId, g.Key.DeletedAt, Count = g.Count() })
            .ToListAsync(ct);

        var caseCountsLookup = deletedCaseCountsByModuleAndTimestamp
            .ToDictionary(x => (x.ModuleId, x.DeletedAt), x => x.Count);

        var deletedModuleDtos = deletedModules.Select(m =>
        {
            var deletedAt = m.DeletedAt!.Value;
            var branchIds = CollectMatchingDeletedSubtreeIds(m.Id, deletedAt, deletedChildrenByParent);
            var descendantCount = Math.Max(0, branchIds.Count - 1);
            var cascadeCaseCount = branchIds.Sum(id => caseCountsLookup.GetValueOrDefault((id, deletedAt)));

            string? parentName = null;
            var parentIsDeleted = false;
            if (m.ParentId is int parentId && moduleLookup.TryGetValue(parentId, out var parent))
            {
                parentName = parent.Name;
                parentIsDeleted = parent.DeletedAt != null;
            }

            return new DeletedModuleDto(
                m.Id,
                m.ProjectId,
                m.ParentId,
                parentName,
                parentIsDeleted,
                m.Name,
                m.Description,
                deletedAt,
                descendantCount,
                cascadeCaseCount);
        }).ToList();

        var deletedTestCases = await db.TestCases
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Where(tc => tc.ProjectId == projectId && tc.DeletedAt != null)
            .OrderByDescending(tc => tc.DeletedAt)
            .ThenBy(tc => tc.CaseNumber)
            .Select(tc => new DeletedTestCaseDto(
                tc.Id,
                tc.ProjectId,
                tc.ModuleId,
                tc.Module.Name,
                tc.Module.DeletedAt != null,
                tc.Module.DeletedAt == tc.DeletedAt,
                tc.CaseNumber,
                tc.CaseKey,
                tc.Title,
                tc.Priority,
                tc.Type,
                tc.DeletedAt!.Value,
                tc.UpdatedByUserId,
                tc.UpdatedByUser.FullName))
            .ToListAsync(ct);

        var deletedTestRuns = await db.TestRuns
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Where(r => r.ProjectId == projectId && r.DeletedAt != null)
            .OrderByDescending(r => r.DeletedAt)
            .ThenByDescending(r => r.Id)
            .Select(r => new DeletedTestRunDto(
                r.Id,
                r.ProjectId,
                r.Name,
                r.Environment,
                r.Status,
                r.CreatedByUserId,
                r.CreatedByUser.FullName,
                r.CreatedAt,
                r.DeletedAt!.Value,
                r.Items.Count()))
            .ToListAsync(ct);

        return Ok(new ProjectTrashDto(deletedModuleDtos, deletedTestCases, deletedTestRuns));
    }

    [HttpPost("api/modules/{id:int}/restore")]
    public async Task<ActionResult<RestoreModuleResponse>> RestoreModule(
        int id,
        [FromBody(EmptyBodyBehavior = EmptyBodyBehavior.Allow)] RestoreModuleRequest? request = null,
        CancellationToken ct = default)
    {
        var userId = User.GetUserId();
        if (userId is null)
        {
            return Unauthorized();
        }

        var module = await db.Modules
            .IgnoreQueryFilters()
            .Include(m => m.Project)
            .FirstOrDefaultAsync(m => m.Id == id, ct);

        if (module is null || module.Project.DeletedAt != null)
        {
            return NotFound();
        }

        var access = await accessService.GetAccessAsync(module.ProjectId, userId.Value, User.GetSystemRole(), ct);
        if (!access.CanManageTrash)
        {
            return Forbid();
        }

        if (module.DeletedAt is null)
        {
            return BadRequest(new ProblemDetails
            {
                Status = StatusCodes.Status400BadRequest,
                Title = "Module is not in Trash",
                Detail = $"Module '{module.Name}' is already active."
            });
        }

        var originalDeletedAt = module.DeletedAt.Value;

        int? targetParentId;
        if (request?.MoveToRoot == true)
        {
            targetParentId = null;
        }
        else if (request?.TargetParentId is int explicitParentId)
        {
            if (explicitParentId == module.Id)
            {
                return BadRequest(new ProblemDetails
                {
                    Status = StatusCodes.Status400BadRequest,
                    Title = "Invalid target parent",
                    Detail = "A module cannot be restored under itself."
                });
            }

            var targetParent = await db.Modules
                .IgnoreQueryFilters()
                .AsNoTracking()
                .Where(m => m.Id == explicitParentId)
                .Select(m => new { m.Id, m.ProjectId, m.DeletedAt })
                .FirstOrDefaultAsync(ct);

            if (targetParent is null || targetParent.DeletedAt != null)
            {
                return NotFound(new ProblemDetails
                {
                    Status = StatusCodes.Status404NotFound,
                    Title = "Target parent module not found",
                    Detail = $"Active target parent module {explicitParentId} was not found."
                });
            }

            if (targetParent.ProjectId != module.ProjectId)
            {
                return BadRequest(new ProblemDetails
                {
                    Status = StatusCodes.Status400BadRequest,
                    Title = "Cross-project parent mismatch",
                    Detail = "Target parent module belongs to a different project."
                });
            }

            targetParentId = explicitParentId;
        }
        else if (module.ParentId is int originalParentId)
        {
            var parentIsActive = await db.Modules
                .IgnoreQueryFilters()
                .AsNoTracking()
                .AnyAsync(m => m.Id == originalParentId && m.DeletedAt == null, ct);

            // Promote to project root if the original parent is still in Trash so the branch remains reachable.
            targetParentId = parentIsActive ? originalParentId : null;
        }
        else
        {
            targetParentId = null;
        }

        await using var transaction = await db.Database.BeginTransactionAsync(ct);

        var activeSiblingNames = await db.Modules
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Where(m =>
                m.ProjectId == module.ProjectId &&
                m.ParentId == targetParentId &&
                m.DeletedAt == null &&
                m.Id != module.Id)
            .Select(m => m.Name)
            .ToListAsync(ct);

        var resolvedName = ResolveUniqueRestoredName(module.Name, activeSiblingNames);

        var projectDeletedModules = await db.Modules
            .IgnoreQueryFilters()
            .Where(m => m.ProjectId == module.ProjectId && m.DeletedAt != null)
            .ToListAsync(ct);

        var deletedChildrenByParent = projectDeletedModules
            .Where(m => m.ParentId.HasValue)
            .GroupBy(m => m.ParentId!.Value)
            .ToDictionary(g => g.Key, g => g.Select(x => (x.Id, x.DeletedAt!.Value)).ToList());

        var restoreModuleIds = CollectMatchingDeletedSubtreeIds(module.Id, originalDeletedAt, deletedChildrenByParent);

        module.ParentId = targetParentId;
        module.Name = resolvedName;
        module.DeletedAt = null;

        var restoredModulesCount = 1;
        foreach (var candidate in projectDeletedModules)
        {
            if (candidate.Id != module.Id && restoreModuleIds.Contains(candidate.Id))
            {
                candidate.DeletedAt = null;
                restoredModulesCount++;
            }
        }

        var casesToRestore = await db.TestCases
            .IgnoreQueryFilters()
            .Where(tc =>
                tc.ProjectId == module.ProjectId &&
                restoreModuleIds.Contains(tc.ModuleId) &&
                tc.DeletedAt == originalDeletedAt)
            .ToListAsync(ct);

        foreach (var tc in casesToRestore)
        {
            tc.DeletedAt = null;
        }

        try
        {
            await db.SaveChangesAsync(ct);
            await transaction.CommitAsync(ct);
        }
        catch (DbUpdateException ex) when (SqlExceptionHelper.IsUniqueViolation(ex))
        {
            return Conflict(new ProblemDetails
            {
                Status = StatusCodes.Status409Conflict,
                Title = "Sibling name conflict during restore",
                Detail = "Another active module with the same name was created concurrently. Retry restoring the module."
            });
        }

        return Ok(new RestoreModuleResponse(
            module.Id,
            module.Name,
            module.ParentId,
            restoredModulesCount,
            casesToRestore.Count));
    }

    [HttpPost("api/test-cases/{id:int}/restore")]
    public async Task<ActionResult<RestoreTestCaseResponse>> RestoreTestCase(
        int id,
        [FromBody(EmptyBodyBehavior = EmptyBodyBehavior.Allow)] RestoreTestCaseRequest? request = null,
        CancellationToken ct = default)
    {
        var userId = User.GetUserId();
        if (userId is null)
        {
            return Unauthorized();
        }

        var testCase = await db.TestCases
            .IgnoreQueryFilters()
            .Include(tc => tc.Project)
            .Include(tc => tc.Module)
            .FirstOrDefaultAsync(tc => tc.Id == id, ct);

        if (testCase is null || testCase.Project.DeletedAt != null)
        {
            return NotFound();
        }

        var access = await accessService.GetAccessAsync(testCase.ProjectId, userId.Value, User.GetSystemRole(), ct);
        if (!access.CanManageTrash)
        {
            return Forbid();
        }

        if (testCase.DeletedAt is null)
        {
            return BadRequest(new ProblemDetails
            {
                Status = StatusCodes.Status400BadRequest,
                Title = "Test case is not in Trash",
                Detail = $"Test case '{testCase.CaseKey}' is already active."
            });
        }

        var targetModuleId = request?.TargetModuleId ?? testCase.ModuleId;
        if (request?.TargetModuleId is int explicitModuleId && explicitModuleId != testCase.ModuleId)
        {
            var targetModule = await db.Modules
                .IgnoreQueryFilters()
                .AsNoTracking()
                .Where(m => m.Id == explicitModuleId)
                .Select(m => new { m.Id, m.ProjectId, m.DeletedAt })
                .FirstOrDefaultAsync(ct);

            if (targetModule is null || targetModule.DeletedAt != null)
            {
                return NotFound(new ProblemDetails
                {
                    Status = StatusCodes.Status404NotFound,
                    Title = "Target module not found",
                    Detail = $"Active target module {explicitModuleId} was not found."
                });
            }

            if (targetModule.ProjectId != testCase.ProjectId)
            {
                return BadRequest(new ProblemDetails
                {
                    Status = StatusCodes.Status400BadRequest,
                    Title = "Cross-project module mismatch",
                    Detail = "Target module belongs to a different project."
                });
            }
        }
        else if (testCase.Module.DeletedAt != null)
        {
            var problem = new ProblemDetails
            {
                Status = StatusCodes.Status409Conflict,
                Title = "Module is in Trash",
                Detail = $"Cannot restore {testCase.CaseKey} because its module '{testCase.Module.Name}' is deleted. Restore the module first or pass an active targetModuleId."
            };
            problem.Extensions["code"] = "MODULE_IN_TRASH";
            return Conflict(problem);
        }

        testCase.ModuleId = targetModuleId;
        testCase.DeletedAt = null;
        testCase.UpdatedByUserId = userId.Value;
        testCase.UpdatedAt = DateTime.UtcNow;

        await db.SaveChangesAsync(ct);

        return Ok(new RestoreTestCaseResponse(
            testCase.Id,
            testCase.CaseKey,
            testCase.ModuleId,
            testCase.Title));
    }

    [HttpPost("api/test-runs/{runId:int}/restore")]
    public async Task<ActionResult<RestoreTestRunResponse>> RestoreTestRun(int runId, CancellationToken ct)
    {
        var userId = User.GetUserId();
        if (userId is null)
        {
            return Unauthorized();
        }

        var run = await db.TestRuns
            .IgnoreQueryFilters()
            .Include(r => r.Project)
            .FirstOrDefaultAsync(r => r.Id == runId, ct);

        if (run is null || run.Project.DeletedAt != null)
        {
            return NotFound();
        }

        var access = await accessService.GetAccessAsync(run.ProjectId, userId.Value, User.GetSystemRole(), ct);
        if (!access.CanManageTrash)
        {
            return Forbid();
        }

        if (run.DeletedAt is null)
        {
            return BadRequest(new ProblemDetails
            {
                Status = StatusCodes.Status400BadRequest,
                Title = "Test run is not in Trash",
                Detail = $"Test run '{run.Name}' is already active."
            });
        }

        run.DeletedAt = null;
        await db.SaveChangesAsync(ct);

        return Ok(new RestoreTestRunResponse(run.Id, run.Name, run.Status));
    }

    private sealed record DeletedModuleInfo(
        int Id,
        int ProjectId,
        int? ParentId,
        string Name,
        string? Description,
        DateTime? DeletedAt);

    private static HashSet<int> CollectMatchingDeletedSubtreeIds(
        int rootId,
        DateTime targetDeletedAt,
        Dictionary<int, List<(int Id, DateTime DeletedAt)>> childrenByParent)
    {
        var result = new HashSet<int> { rootId };
        var stack = new Stack<int>();
        stack.Push(rootId);

        while (stack.Count > 0)
        {
            var currentId = stack.Pop();
            if (!childrenByParent.TryGetValue(currentId, out var children))
            {
                continue;
            }

            foreach (var (childId, childDeletedAt) in children)
            {
                if (childDeletedAt == targetDeletedAt && result.Add(childId))
                {
                    stack.Push(childId);
                }
            }
        }

        return result;
    }

    private static string ResolveUniqueRestoredName(string originalName, IReadOnlyList<string> activeSiblingNames)
    {
        var existing = new HashSet<string>(activeSiblingNames, StringComparer.OrdinalIgnoreCase);
        if (!existing.Contains(originalName))
        {
            return originalName;
        }

        const string baseSuffix = " (Restored)";
        var firstCandidate = BuildTruncatedName(originalName, baseSuffix);
        if (!existing.Contains(firstCandidate))
        {
            return firstCandidate;
        }

        for (var i = 2; i < 1000; i++)
        {
            var candidate = BuildTruncatedName(originalName, $" (Restored {i})");
            if (!existing.Contains(candidate))
            {
                return candidate;
            }
        }

        return BuildTruncatedName(originalName, $" (Restored {Guid.NewGuid().ToString("N")[..6]})");
    }

    private static string BuildTruncatedName(string baseName, string suffix)
    {
        var maxBaseLen = MaxModuleNameLength - suffix.Length;
        var trimmed = baseName.Length <= maxBaseLen ? baseName : baseName[..maxBaseLen].TrimEnd();
        return trimmed + suffix;
    }
}
