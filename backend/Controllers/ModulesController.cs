using System.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using TestCaseMgmt.Api.Contracts;
using TestCaseMgmt.Api.Data;
using TestCaseMgmt.Api.Domain.Entities;
using TestCaseMgmt.Api.Security;
using TestCaseMgmt.Api.Services;

namespace TestCaseMgmt.Api.Controllers;

[ApiController]
[Authorize]
public sealed class ModulesController(
    AppDbContext db,
    ProjectAccessService accessService) : ControllerBase
{
    /// <summary>
    /// Loads all active modules for a project in a single query and assembles the nested tree in memory.
    /// </summary>
    [HttpGet("api/projects/{projectId:int}/modules/tree")]
    public async Task<ActionResult<IReadOnlyList<ModuleTreeNodeDto>>> GetTree(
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

        var flatModules = await db.Modules
            .AsNoTracking()
            .Where(m => m.ProjectId == projectId)
            .OrderBy(m => m.SortOrder)
            .ThenBy(m => m.Name)
            .Select(m => new ModuleTreeNodeDto
            {
                Id = m.Id,
                ProjectId = m.ProjectId,
                ParentId = m.ParentId,
                Name = m.Name,
                Description = m.Description,
                SortOrder = m.SortOrder,
                DirectCaseCount = 0,
                CaseCount = 0,
                CreatedAt = m.CreatedAt
            })
            .ToListAsync(ct);

        var directCounts = await db.TestCases
            .AsNoTracking()
            .Where(tc => tc.ProjectId == projectId)
            .GroupBy(tc => tc.ModuleId)
            .Select(g => new { ModuleId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.ModuleId, x => x.Count, ct);

        foreach (var node in flatModules)
        {
            node.DirectCaseCount = directCounts.GetValueOrDefault(node.Id);
        }

        var lookup = flatModules.ToDictionary(n => n.Id);
        var roots = new List<ModuleTreeNodeDto>();

        foreach (var node in flatModules)
        {
            if (node.ParentId is int parentId && lookup.TryGetValue(parentId, out var parent))
            {
                parent.Children.Add(node);
            }
            else if (node.ParentId is null)
            {
                roots.Add(node);
            }
        }

        foreach (var root in roots)
        {
            PopulateRecursiveCaseCounts(root);
        }

        return Ok(roots);
    }

    [HttpPost("api/projects/{projectId:int}/modules")]
    public async Task<ActionResult<ModuleDto>> Create(
        int projectId,
        [FromBody] CreateModuleRequest request,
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

        if (!access.CanManageModules)
        {
            return Forbid();
        }

        var trimmedName = request.Name.Trim();
        if (string.IsNullOrWhiteSpace(trimmedName))
        {
            return BadRequest(new ProblemDetails
            {
                Status = StatusCodes.Status400BadRequest,
                Title = "Invalid module name",
                Detail = "Module name is required."
            });
        }

        if (request.ParentId is int parentId)
        {
            var parentProjectId = await db.Modules
                .AsNoTracking()
                .Where(m => m.Id == parentId)
                .Select(m => (int?)m.ProjectId)
                .FirstOrDefaultAsync(ct);

            if (parentProjectId is null)
            {
                return NotFound(new ProblemDetails
                {
                    Status = StatusCodes.Status404NotFound,
                    Title = "Parent module not found",
                    Detail = $"Parent module {parentId} does not exist."
                });
            }

            if (parentProjectId.Value != projectId)
            {
                return BadRequest(new ProblemDetails
                {
                    Status = StatusCodes.Status400BadRequest,
                    Title = "Cross-project parent mismatch",
                    Detail = "Parent module belongs to a different project."
                });
            }
        }

        var siblingExists = await SiblingNameExistsAsync(projectId, request.ParentId, trimmedName, excludeId: null, ct);
        if (siblingExists)
        {
            return Conflict(DuplicateSiblingProblem(trimmedName));
        }

        var sortOrder = request.SortOrder ?? await GetNextSiblingSortOrderAsync(projectId, request.ParentId, ct);

        var module = new Module
        {
            ProjectId = projectId,
            ParentId = request.ParentId,
            Name = trimmedName,
            Description = string.IsNullOrWhiteSpace(request.Description) ? null : request.Description.Trim(),
            SortOrder = sortOrder,
            CreatedAt = DateTime.UtcNow
        };

        db.Modules.Add(module);
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException ex) when (SqlExceptionHelper.IsUniqueViolation(ex))
        {
            return Conflict(DuplicateSiblingProblem(trimmedName));
        }

        return Created(
            $"/api/modules/{module.Id}",
            new ModuleDto(
                module.Id,
                module.ProjectId,
                module.ParentId,
                module.Name,
                module.Description,
                module.SortOrder,
                0,
                0,
                module.CreatedAt));
    }

    [HttpPut("api/modules/{id:int}")]
    public async Task<ActionResult<ModuleDto>> Update(
        int id,
        [FromBody] UpdateModuleRequest request,
        CancellationToken ct)
    {
        var userId = User.GetUserId();
        if (userId is null)
        {
            return Unauthorized();
        }

        var module = await db.Modules.FirstOrDefaultAsync(m => m.Id == id, ct);
        if (module is null)
        {
            return NotFound();
        }

        var access = await accessService.GetAccessAsync(module.ProjectId, userId.Value, User.GetSystemRole(), ct);
        if (!access.CanManageModules)
        {
            return Forbid();
        }

        var trimmedName = request.Name.Trim();
        if (string.IsNullOrWhiteSpace(trimmedName))
        {
            return BadRequest(new ProblemDetails
            {
                Status = StatusCodes.Status400BadRequest,
                Title = "Invalid module name",
                Detail = "Module name is required."
            });
        }

        var siblingExists = await SiblingNameExistsAsync(
            module.ProjectId,
            module.ParentId,
            trimmedName,
            excludeId: module.Id,
            ct);

        if (siblingExists)
        {
            return Conflict(DuplicateSiblingProblem(trimmedName));
        }

        module.Name = trimmedName;
        module.Description = string.IsNullOrWhiteSpace(request.Description) ? null : request.Description.Trim();
        module.SortOrder = request.SortOrder;

        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException ex) when (SqlExceptionHelper.IsUniqueViolation(ex))
        {
            return Conflict(DuplicateSiblingProblem(trimmedName));
        }

        var (directCount, recursiveCount) = await GetModuleCountsAsync(module.ProjectId, module.Id, ct);

        return Ok(new ModuleDto(
            module.Id,
            module.ProjectId,
            module.ParentId,
            module.Name,
            module.Description,
            module.SortOrder,
            directCount,
            recursiveCount,
            module.CreatedAt));
    }

    [HttpPut("api/modules/{id:int}/move")]
    public async Task<ActionResult<ModuleDto>> Move(
        int id,
        [FromBody] MoveModuleRequest request,
        CancellationToken ct)
    {
        var userId = User.GetUserId();
        if (userId is null)
        {
            return Unauthorized();
        }

        var module = await db.Modules.FirstOrDefaultAsync(m => m.Id == id, ct);
        if (module is null)
        {
            return NotFound();
        }

        var access = await accessService.GetAccessAsync(module.ProjectId, userId.Value, User.GetSystemRole(), ct);
        if (!access.CanManageModules)
        {
            return Forbid();
        }

        if (request.NewParentId == id)
        {
            return BadRequest(CycleDetectedProblem());
        }

        if (request.NewParentId is int newParentId)
        {
            var targetProjectId = await db.Modules
                .AsNoTracking()
                .Where(m => m.Id == newParentId)
                .Select(m => (int?)m.ProjectId)
                .FirstOrDefaultAsync(ct);

            if (targetProjectId is null)
            {
                return NotFound(new ProblemDetails
                {
                    Status = StatusCodes.Status404NotFound,
                    Title = "Target parent module not found",
                    Detail = $"Target parent module {newParentId} does not exist."
                });
            }

            if (targetProjectId.Value != module.ProjectId)
            {
                return BadRequest(new ProblemDetails
                {
                    Status = StatusCodes.Status400BadRequest,
                    Title = "Cross-project move forbidden",
                    Detail = "Cannot move a module to a parent in a different project."
                });
            }

            if (await IsDescendantAsync(module.Id, newParentId, ct))
            {
                return BadRequest(CycleDetectedProblem());
            }
        }

        if (module.ParentId != request.NewParentId)
        {
            var duplicateAtDestination = await SiblingNameExistsAsync(
                module.ProjectId,
                request.NewParentId,
                module.Name,
                excludeId: module.Id,
                ct);

            if (duplicateAtDestination)
            {
                return Conflict(DuplicateSiblingProblem(module.Name));
            }

            module.ParentId = request.NewParentId;
            module.SortOrder = request.SortOrder ?? await GetNextSiblingSortOrderAsync(module.ProjectId, request.NewParentId, ct);
        }
        else if (request.SortOrder.HasValue)
        {
            module.SortOrder = request.SortOrder.Value;
        }

        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException ex) when (SqlExceptionHelper.IsUniqueViolation(ex))
        {
            return Conflict(DuplicateSiblingProblem(module.Name));
        }

        var (directCount, recursiveCount) = await GetModuleCountsAsync(module.ProjectId, module.Id, ct);

        return Ok(new ModuleDto(
            module.Id,
            module.ProjectId,
            module.ParentId,
            module.Name,
            module.Description,
            module.SortOrder,
            directCount,
            recursiveCount,
            module.CreatedAt));
    }

    [HttpDelete("api/modules/{id:int}")]
    public async Task<ActionResult<DeleteModuleResponse>> Delete(int id, CancellationToken ct)
    {
        var userId = User.GetUserId();
        if (userId is null)
        {
            return Unauthorized();
        }

        var moduleInfo = await db.Modules
            .AsNoTracking()
            .Where(m => m.Id == id)
            .Select(m => new { m.Id, m.ProjectId })
            .FirstOrDefaultAsync(ct);

        if (moduleInfo is null)
        {
            return NotFound();
        }

        var access = await accessService.GetAccessAsync(moduleInfo.ProjectId, userId.Value, User.GetSystemRole(), ct);
        if (!access.CanManageModules)
        {
            return Forbid();
        }

        var deletedAt = DateTime.UtcNow;
        var deletedModulesCount = 0;
        var deletedCasesCount = 0;

        await using var transaction = await db.Database.BeginTransactionAsync(ct);

        var connection = db.Database.GetDbConnection();
        var shouldClose = connection.State != ConnectionState.Open;
        if (shouldClose)
        {
            await connection.OpenAsync(ct);
        }

        try
        {
            await using var command = connection.CreateCommand();
            command.Transaction = transaction.GetDbTransaction();
            command.CommandText = """
                DECLARE @DeletedModuleIds TABLE (Id INT PRIMARY KEY);

                WITH Descendants AS (
                    SELECT Id
                    FROM Modules
                    WHERE Id = @id AND DeletedAt IS NULL
                    UNION ALL
                    SELECT m.Id
                    FROM Modules m
                    INNER JOIN Descendants d ON m.ParentId = d.Id
                    WHERE m.DeletedAt IS NULL
                )
                UPDATE m
                SET m.DeletedAt = @deletedAt
                OUTPUT INSERTED.Id INTO @DeletedModuleIds(Id)
                FROM Modules m
                INNER JOIN Descendants d ON m.Id = d.Id
                OPTION (MAXRECURSION 0);

                UPDATE tc
                SET tc.DeletedAt = @deletedAt
                FROM TestCases tc
                INNER JOIN @DeletedModuleIds d ON tc.ModuleId = d.Id
                WHERE tc.DeletedAt IS NULL;

                SELECT
                    (SELECT COUNT(*) FROM @DeletedModuleIds) AS DeletedModulesCount,
                    @@ROWCOUNT AS DeletedCasesCount;
                """;

            command.Parameters.Add(new SqlParameter("@id", SqlDbType.Int) { Value = id });
            command.Parameters.Add(new SqlParameter("@deletedAt", SqlDbType.DateTime2) { Value = deletedAt });

            await using var reader = await command.ExecuteReaderAsync(ct);
            if (await reader.ReadAsync(ct))
            {
                deletedModulesCount = reader.GetInt32(0);
                deletedCasesCount = reader.GetInt32(1);
            }
        }
        finally
        {
            if (shouldClose)
            {
                await connection.CloseAsync();
            }
        }

        await transaction.CommitAsync(ct);

        return Ok(new DeleteModuleResponse(deletedModulesCount, deletedAt, deletedCasesCount));
    }

    private static int PopulateRecursiveCaseCounts(ModuleTreeNodeDto node)
    {
        var total = node.DirectCaseCount;
        foreach (var child in node.Children)
        {
            total += PopulateRecursiveCaseCounts(child);
        }

        node.CaseCount = total;
        return total;
    }

    private async Task<(int DirectCount, int RecursiveCount)> GetModuleCountsAsync(
        int projectId,
        int moduleId,
        CancellationToken ct)
    {
        var modules = await db.Modules
            .AsNoTracking()
            .Where(m => m.ProjectId == projectId)
            .Select(m => new { m.Id, m.ParentId })
            .ToListAsync(ct);

        var childrenByParent = modules
            .Where(m => m.ParentId.HasValue)
            .GroupBy(m => m.ParentId!.Value)
            .ToDictionary(g => g.Key, g => g.Select(x => x.Id).ToList());

        var subtreeIds = new HashSet<int> { moduleId };
        var stack = new Stack<int>();
        stack.Push(moduleId);

        while (stack.Count > 0)
        {
            var current = stack.Pop();
            if (!childrenByParent.TryGetValue(current, out var children))
            {
                continue;
            }

            foreach (var childId in children)
            {
                if (subtreeIds.Add(childId))
                {
                    stack.Push(childId);
                }
            }
        }

        var directCounts = await db.TestCases
            .AsNoTracking()
            .Where(tc => tc.ProjectId == projectId && subtreeIds.Contains(tc.ModuleId))
            .GroupBy(tc => tc.ModuleId)
            .Select(g => new { ModuleId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.ModuleId, x => x.Count, ct);

        var direct = directCounts.GetValueOrDefault(moduleId);
        var recursive = directCounts.Values.Sum();
        return (direct, recursive);
    }

    private async Task<bool> SiblingNameExistsAsync(
        int projectId,
        int? parentId,
        string name,
        int? excludeId,
        CancellationToken ct)
    {
        var lowerName = name.ToLowerInvariant();
        return await db.Modules
            .AsNoTracking()
            .AnyAsync(m =>
                m.ProjectId == projectId &&
                m.ParentId == parentId &&
                (excludeId == null || m.Id != excludeId.Value) &&
                m.Name.ToLower() == lowerName, ct);
    }

    private async Task<int> GetNextSiblingSortOrderAsync(int projectId, int? parentId, CancellationToken ct)
    {
        var maxSort = await db.Modules
            .AsNoTracking()
            .Where(m => m.ProjectId == projectId && m.ParentId == parentId)
            .Select(m => (int?)m.SortOrder)
            .MaxAsync(ct);

        return (maxSort ?? 0) + 1;
    }

    /// <summary>
    /// Parameterized SQL Server Recursive CTE checking whether candidateId is inside rootModuleId's subtree.
    /// </summary>
    private async Task<bool> IsDescendantAsync(int rootModuleId, int candidateId, CancellationToken ct)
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
                    FROM Modules
                    WHERE Id = @rootModuleId AND DeletedAt IS NULL
                    UNION ALL
                    SELECT m.Id
                    FROM Modules m
                    INNER JOIN Descendants d ON m.ParentId = d.Id
                    WHERE m.DeletedAt IS NULL
                )
                SELECT CASE WHEN EXISTS (SELECT 1 FROM Descendants WHERE Id = @candidateId) THEN 1 ELSE 0 END
                OPTION (MAXRECURSION 0);
                """;

            command.Parameters.Add(new SqlParameter("@rootModuleId", SqlDbType.Int) { Value = rootModuleId });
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

    private static ProblemDetails DuplicateSiblingProblem(string name) => new()
    {
        Status = StatusCodes.Status409Conflict,
        Title = "Duplicate sibling module",
        Detail = $"An active sibling module named '{name}' already exists under the same parent."
    };

    private static ProblemDetails CycleDetectedProblem()
    {
        var problem = new ProblemDetails
        {
            Status = StatusCodes.Status400BadRequest,
            Title = "Module hierarchy cycle detected",
            Detail = "Cannot move a module into itself or one of its descendants."
        };
        problem.Extensions["code"] = "MODULE_CYCLE_DETECTED";
        return problem;
    }
}
