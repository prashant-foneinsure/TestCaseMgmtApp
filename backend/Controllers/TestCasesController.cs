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
public sealed class TestCasesController(
    AppDbContext db,
    ProjectAccessService accessService,
    CaseNumberService caseNumberService,
    TestCaseBulkImportService bulkImportService,
    TestCaseSpreadsheetService spreadsheetService) : ControllerBase
{
    [HttpGet("api/projects/{projectId:int}/test-cases")]
    public async Task<ActionResult<IReadOnlyList<TestCaseSummaryDto>>> List(
        int projectId,
        [FromQuery] int? moduleId = null,
        [FromQuery] bool includeDescendants = true,
        [FromQuery] string? search = null,
        [FromQuery] TestCasePriority? priority = null,
        [FromQuery] TestCaseType? type = null,
        [FromQuery] AutomationStatus? automationStatus = null,
        [FromQuery] string? tag = null,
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

        var (query, moduleNames, modulePaths, filterError) = await BuildFilteredTestCaseQueryAsync(
            projectId,
            moduleId,
            includeDescendants,
            search,
            priority,
            type,
            automationStatus,
            tag,
            ct);

        if (filterError is not null)
        {
            return filterError;
        }

        var rows = await query
            .OrderBy(tc => tc.CaseNumber)
            .Select(tc => new
            {
                tc.Id,
                tc.ProjectId,
                tc.ModuleId,
                tc.CaseNumber,
                tc.CaseKey,
                tc.Title,
                tc.Priority,
                tc.Type,
                tc.AutomationStatus,
                tc.Tags,
                StepCount = tc.Steps.Count(),
                tc.Version,
                tc.RowVersion,
                tc.CreatedByUserId,
                tc.UpdatedByUserId,
                tc.CreatedAt,
                tc.UpdatedAt
            })
            .ToListAsync(ct);

        var result = rows.Select(r => new TestCaseSummaryDto(
            r.Id,
            r.ProjectId,
            r.ModuleId,
            moduleNames.GetValueOrDefault(r.ModuleId, string.Empty),
            modulePaths.GetValueOrDefault(r.ModuleId, string.Empty),
            r.CaseNumber,
            r.CaseKey,
            r.Title,
            r.Priority,
            r.Type,
            r.AutomationStatus,
            TestCaseHelper.ParseTags(r.Tags),
            r.StepCount,
            r.Version,
            Convert.ToBase64String(r.RowVersion),
            r.CreatedByUserId,
            r.UpdatedByUserId,
            r.CreatedAt,
            r.UpdatedAt)).ToList();

        return Ok(result);
    }

    [HttpGet("api/test-cases/{id:int}")]
    public async Task<ActionResult<TestCaseDetailDto>> GetById(int id, CancellationToken ct)
    {
        var userId = User.GetUserId();
        if (userId is null)
        {
            return Unauthorized();
        }

        var testCase = await db.TestCases
            .AsNoTracking()
            .Include(tc => tc.Steps.OrderBy(s => s.StepNumber))
            .Include(tc => tc.CreatedByUser)
            .Include(tc => tc.UpdatedByUser)
            .FirstOrDefaultAsync(tc => tc.Id == id, ct);

        if (testCase is null)
        {
            return NotFound();
        }

        var access = await accessService.GetAccessAsync(testCase.ProjectId, userId.Value, User.GetSystemRole(), ct);
        if (!access.HasReadAccess)
        {
            return Forbid();
        }

        var (moduleName, modulePath) = await ResolveModuleNameAndPathAsync(testCase.ProjectId, testCase.ModuleId, ct);
        var orderedSteps = testCase.Steps.OrderBy(s => s.StepNumber).ToList();

        return Ok(TestCaseHelper.ToDetailDto(
            testCase,
            moduleName,
            modulePath,
            testCase.CreatedByUser.FullName,
            testCase.UpdatedByUser.FullName,
            orderedSteps));
    }

    [HttpPost("api/projects/{projectId:int}/test-cases")]
    public async Task<ActionResult<TestCaseDetailDto>> Create(
        int projectId,
        [FromBody] CreateTestCaseRequest request,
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

        if (!access.CanEditTestCases)
        {
            return Forbid();
        }

        var trimmedTitle = request.Title.Trim();
        if (string.IsNullOrWhiteSpace(trimmedTitle))
        {
            return InvalidRequest("Invalid test case title", "Test case title is required.");
        }

        var moduleError = await ValidateModuleInProjectAsync(projectId, request.ModuleId, ct);
        if (moduleError is not null)
        {
            return moduleError;
        }

        var (storedTags, tagError) = NormalizeAndValidateTags(request.Tags);
        if (tagError is not null)
        {
            return tagError;
        }

        var (normalizedSteps, stepError) = NormalizeAndValidateSteps(request.Steps);
        if (stepError is not null)
        {
            return stepError;
        }

        var projectCode = await db.Projects
            .AsNoTracking()
            .Where(p => p.Id == projectId)
            .Select(p => p.Code)
            .FirstAsync(ct);

        var now = DateTime.UtcNow;

        await using var transaction = await db.Database.BeginTransactionAsync(ct);

        var (caseNumber, caseKey) = await caseNumberService.AllocateNextCaseKeyAsync(projectId, projectCode, ct);

        var testCase = new TestCase
        {
            ProjectId = projectId,
            ModuleId = request.ModuleId,
            CaseNumber = caseNumber,
            CaseKey = caseKey,
            Title = trimmedTitle,
            Preconditions = string.IsNullOrWhiteSpace(request.Preconditions) ? null : request.Preconditions.Trim(),
            Priority = request.Priority ?? TestCasePriority.Medium,
            Type = request.Type ?? TestCaseType.Functional,
            AutomationStatus = request.AutomationStatus ?? AutomationStatus.Manual,
            Tags = storedTags,
            Version = 1,
            CreatedByUserId = userId.Value,
            UpdatedByUserId = userId.Value,
            CreatedAt = now,
            UpdatedAt = now
        };

        for (var i = 0; i < normalizedSteps.Count; i++)
        {
            var step = normalizedSteps[i];
            testCase.Steps.Add(new TestStep
            {
                StepNumber = i + 1,
                Action = step.Action,
                TestData = step.TestData,
                ExpectedResult = step.ExpectedResult
            });
        }

        db.TestCases.Add(testCase);
        await db.SaveChangesAsync(ct);

        var orderedSteps = testCase.Steps.OrderBy(s => s.StepNumber).ToList();
        var summary = orderedSteps.Count > 0
            ? $"Created test case with {orderedSteps.Count} {(orderedSteps.Count == 1 ? "step" : "steps")}"
            : "Created test case";

        db.TestCaseHistory.Add(new TestCaseHistory
        {
            TestCaseId = testCase.Id,
            Version = 1,
            ChangedByUserId = userId.Value,
            ChangedAt = now,
            Summary = summary,
            SnapshotJson = TestCaseHelper.BuildSnapshotJson(testCase, orderedSteps)
        });

        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);

        var userName = await db.Users
            .AsNoTracking()
            .Where(u => u.Id == userId.Value)
            .Select(u => u.FullName)
            .FirstAsync(ct);

        var (moduleName, modulePath) = await ResolveModuleNameAndPathAsync(projectId, testCase.ModuleId, ct);

        return Created(
            $"/api/test-cases/{testCase.Id}",
            TestCaseHelper.ToDetailDto(testCase, moduleName, modulePath, userName, userName, orderedSteps));
    }

    [HttpPut("api/test-cases/{id:int}")]
    public async Task<ActionResult<TestCaseDetailDto>> Update(
        int id,
        [FromBody] UpdateTestCaseRequest request,
        CancellationToken ct)
    {
        var userId = User.GetUserId();
        if (userId is null)
        {
            return Unauthorized();
        }

        byte[] expectedRowVersion;
        try
        {
            expectedRowVersion = Convert.FromBase64String(request.RowVersion.Trim());
        }
        catch (FormatException)
        {
            return InvalidRequest("Invalid rowVersion", "rowVersion must be a valid Base64 string.");
        }

        if (expectedRowVersion.Length == 0)
        {
            return InvalidRequest("Invalid rowVersion", "rowVersion is required.");
        }

        var testCase = await db.TestCases
            .Include(tc => tc.Steps.OrderBy(s => s.StepNumber))
            .Include(tc => tc.CreatedByUser)
            .FirstOrDefaultAsync(tc => tc.Id == id, ct);

        if (testCase is null)
        {
            return NotFound();
        }

        var access = await accessService.GetAccessAsync(testCase.ProjectId, userId.Value, User.GetSystemRole(), ct);
        if (!access.CanEditTestCases)
        {
            return Forbid();
        }

        if (!expectedRowVersion.SequenceEqual(testCase.RowVersion))
        {
            return Conflict(ConcurrencyConflictProblem());
        }

        var trimmedTitle = request.Title.Trim();
        if (string.IsNullOrWhiteSpace(trimmedTitle))
        {
            return InvalidRequest("Invalid test case title", "Test case title is required.");
        }

        if (request.ModuleId != testCase.ModuleId)
        {
            var moduleError = await ValidateModuleInProjectAsync(testCase.ProjectId, request.ModuleId, ct);
            if (moduleError is not null)
            {
                return moduleError;
            }
        }

        var (storedTags, tagError) = NormalizeAndValidateTags(request.Tags);
        if (tagError is not null)
        {
            return tagError;
        }

        var (normalizedSteps, stepError) = NormalizeAndValidateSteps(request.Steps);
        if (stepError is not null)
        {
            return stepError;
        }

        var oldStepsSnapshot = testCase.Steps
            .OrderBy(s => s.StepNumber)
            .Select(s => (s.Action, s.TestData, s.ExpectedResult))
            .ToList();

        var newPreconditions = string.IsNullOrWhiteSpace(request.Preconditions) ? null : request.Preconditions.Trim();

        var summary = TestCaseHelper.BuildUpdateSummary(
            testCase.ModuleId,
            request.ModuleId,
            testCase.Title,
            trimmedTitle,
            testCase.Preconditions,
            newPreconditions,
            testCase.Priority,
            request.Priority,
            testCase.Type,
            request.Type,
            testCase.AutomationStatus,
            request.AutomationStatus,
            testCase.Tags,
            storedTags,
            oldStepsSnapshot,
            normalizedSteps);

        // Bind client rowVersion to EF Core's concurrency token for SQL Server's atomic UPDATE check.
        db.Entry(testCase).Property(x => x.RowVersion).OriginalValue = expectedRowVersion;

        var now = DateTime.UtcNow;
        testCase.ModuleId = request.ModuleId;
        testCase.Title = trimmedTitle;
        testCase.Preconditions = newPreconditions;
        testCase.Priority = request.Priority;
        testCase.Type = request.Type;
        testCase.AutomationStatus = request.AutomationStatus;
        testCase.Tags = storedTags;
        testCase.Version += 1;
        testCase.UpdatedByUserId = userId.Value;
        testCase.UpdatedAt = now;

        var existingSteps = testCase.Steps.OrderBy(s => s.StepNumber).ToList();
        var sharedCount = Math.Min(existingSteps.Count, normalizedSteps.Count);

        for (var i = 0; i < sharedCount; i++)
        {
            existingSteps[i].StepNumber = i + 1;
            existingSteps[i].Action = normalizedSteps[i].Action;
            existingSteps[i].TestData = normalizedSteps[i].TestData;
            existingSteps[i].ExpectedResult = normalizedSteps[i].ExpectedResult;
        }

        for (var i = sharedCount; i < existingSteps.Count; i++)
        {
            db.TestSteps.Remove(existingSteps[i]);
        }

        for (var i = sharedCount; i < normalizedSteps.Count; i++)
        {
            testCase.Steps.Add(new TestStep
            {
                StepNumber = i + 1,
                Action = normalizedSteps[i].Action,
                TestData = normalizedSteps[i].TestData,
                ExpectedResult = normalizedSteps[i].ExpectedResult
            });
        }

        var updatedSteps = existingSteps
            .Take(sharedCount)
            .Concat(testCase.Steps.Where(s => s.Id == 0))
            .OrderBy(s => s.StepNumber)
            .ToList();

        db.TestCaseHistory.Add(new TestCaseHistory
        {
            TestCaseId = testCase.Id,
            Version = testCase.Version,
            ChangedByUserId = userId.Value,
            ChangedAt = now,
            Summary = summary,
            SnapshotJson = TestCaseHelper.BuildSnapshotJson(testCase, updatedSteps)
        });

        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateConcurrencyException)
        {
            return Conflict(ConcurrencyConflictProblem());
        }

        var updatedByName = await db.Users
            .AsNoTracking()
            .Where(u => u.Id == userId.Value)
            .Select(u => u.FullName)
            .FirstAsync(ct);

        var (moduleName, modulePath) = await ResolveModuleNameAndPathAsync(testCase.ProjectId, testCase.ModuleId, ct);

        return Ok(TestCaseHelper.ToDetailDto(
            testCase,
            moduleName,
            modulePath,
            testCase.CreatedByUser.FullName,
            updatedByName,
            updatedSteps));
    }

    [HttpPost("api/test-cases/{id:int}/clone")]
    public async Task<ActionResult<TestCaseDetailDto>> Clone(
        int id,
        [FromBody(EmptyBodyBehavior = EmptyBodyBehavior.Allow)] CloneTestCaseRequest? request = null,
        CancellationToken ct = default)
    {
        var userId = User.GetUserId();
        if (userId is null)
        {
            return Unauthorized();
        }

        var source = await db.TestCases
            .AsNoTracking()
            .Include(tc => tc.Steps.OrderBy(s => s.StepNumber))
            .Include(tc => tc.Project)
            .FirstOrDefaultAsync(tc => tc.Id == id, ct);

        if (source is null)
        {
            return NotFound();
        }

        var access = await accessService.GetAccessAsync(source.ProjectId, userId.Value, User.GetSystemRole(), ct);
        if (!access.CanEditTestCases)
        {
            return Forbid();
        }

        var targetModuleId = request?.TargetModuleId ?? source.ModuleId;
        if (targetModuleId != source.ModuleId)
        {
            var moduleError = await ValidateModuleInProjectAsync(source.ProjectId, targetModuleId, ct);
            if (moduleError is not null)
            {
                return moduleError;
            }
        }

        string clonedTitle;
        if (request?.Title is not null)
        {
            clonedTitle = request.Title.Trim();
            if (string.IsNullOrWhiteSpace(clonedTitle))
            {
                return InvalidRequest("Invalid test case title", "Test case title cannot be empty.");
            }
        }
        else
        {
            const string suffix = " (Copy)";
            clonedTitle = source.Title.Length + suffix.Length <= 300
                ? source.Title + suffix
                : source.Title[..(300 - suffix.Length)] + suffix;
        }

        var now = DateTime.UtcNow;

        await using var transaction = await db.Database.BeginTransactionAsync(ct);

        var (caseNumber, caseKey) = await caseNumberService.AllocateNextCaseKeyAsync(
            source.ProjectId,
            source.Project.Code,
            ct);

        var cloned = new TestCase
        {
            ProjectId = source.ProjectId,
            ModuleId = targetModuleId,
            CaseNumber = caseNumber,
            CaseKey = caseKey,
            Title = clonedTitle,
            Preconditions = source.Preconditions,
            Priority = source.Priority,
            Type = source.Type,
            AutomationStatus = source.AutomationStatus,
            Tags = source.Tags,
            Version = 1,
            CreatedByUserId = userId.Value,
            UpdatedByUserId = userId.Value,
            CreatedAt = now,
            UpdatedAt = now
        };

        foreach (var step in source.Steps.OrderBy(s => s.StepNumber))
        {
            cloned.Steps.Add(new TestStep
            {
                StepNumber = step.StepNumber,
                Action = step.Action,
                TestData = step.TestData,
                ExpectedResult = step.ExpectedResult
            });
        }

        db.TestCases.Add(cloned);
        await db.SaveChangesAsync(ct);

        var orderedSteps = cloned.Steps.OrderBy(s => s.StepNumber).ToList();
        db.TestCaseHistory.Add(new TestCaseHistory
        {
            TestCaseId = cloned.Id,
            Version = 1,
            ChangedByUserId = userId.Value,
            ChangedAt = now,
            Summary = $"Cloned from {source.CaseKey}",
            SnapshotJson = TestCaseHelper.BuildSnapshotJson(cloned, orderedSteps)
        });

        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);

        var userName = await db.Users
            .AsNoTracking()
            .Where(u => u.Id == userId.Value)
            .Select(u => u.FullName)
            .FirstAsync(ct);

        var (moduleName, modulePath) = await ResolveModuleNameAndPathAsync(cloned.ProjectId, cloned.ModuleId, ct);

        return Created(
            $"/api/test-cases/{cloned.Id}",
            TestCaseHelper.ToDetailDto(cloned, moduleName, modulePath, userName, userName, orderedSteps));
    }

    [HttpPut("api/test-cases/bulk-move")]
    public async Task<ActionResult<BulkMoveTestCasesResponse>> BulkMove(
        [FromBody] BulkMoveTestCasesRequest request,
        CancellationToken ct)
    {
        var userId = User.GetUserId();
        if (userId is null)
        {
            return Unauthorized();
        }

        var distinctIds = request.TestCaseIds.Distinct().ToList();
        if (distinctIds.Count == 0)
        {
            return InvalidRequest("No test cases specified", "At least one testCaseId must be provided.");
        }

        var targetModule = await db.Modules
            .AsNoTracking()
            .Where(m => m.Id == request.TargetModuleId)
            .Select(m => new { m.Id, m.ProjectId, m.Name })
            .FirstOrDefaultAsync(ct);

        if (targetModule is null)
        {
            return NotFound(new ProblemDetails
            {
                Status = StatusCodes.Status404NotFound,
                Title = "Target module not found",
                Detail = $"Target module {request.TargetModuleId} was not found."
            });
        }

        var access = await accessService.GetAccessAsync(targetModule.ProjectId, userId.Value, User.GetSystemRole(), ct);
        if (!access.CanEditTestCases)
        {
            return Forbid();
        }

        var cases = await db.TestCases
            .Include(tc => tc.Steps.OrderBy(s => s.StepNumber))
            .Where(tc => distinctIds.Contains(tc.Id))
            .ToListAsync(ct);

        if (cases.Count != distinctIds.Count || cases.Any(tc => tc.ProjectId != targetModule.ProjectId))
        {
            return InvalidRequest(
                "Invalid test case selection",
                "All testCaseIds must exist and belong to the same project as the target module.");
        }

        var moduleNames = await db.Modules
            .AsNoTracking()
            .Where(m => m.ProjectId == targetModule.ProjectId)
            .ToDictionaryAsync(m => m.Id, m => m.Name, ct);

        var now = DateTime.UtcNow;
        var movedCount = 0;

        await using var transaction = await db.Database.BeginTransactionAsync(ct);

        foreach (var testCase in cases)
        {
            if (testCase.ModuleId == targetModule.Id)
            {
                continue;
            }

            var oldModuleName = moduleNames.GetValueOrDefault(testCase.ModuleId, $"Module {testCase.ModuleId}");
            testCase.ModuleId = targetModule.Id;
            testCase.Version += 1;
            testCase.UpdatedByUserId = userId.Value;
            testCase.UpdatedAt = now;

            var orderedSteps = testCase.Steps.OrderBy(s => s.StepNumber).ToList();
            db.TestCaseHistory.Add(new TestCaseHistory
            {
                TestCaseId = testCase.Id,
                Version = testCase.Version,
                ChangedByUserId = userId.Value,
                ChangedAt = now,
                Summary = $"Moved from '{oldModuleName}' to '{targetModule.Name}'",
                SnapshotJson = TestCaseHelper.BuildSnapshotJson(testCase, orderedSteps)
            });

            movedCount++;
        }

        if (movedCount > 0)
        {
            await db.SaveChangesAsync(ct);
        }

        await transaction.CommitAsync(ct);

        return Ok(new BulkMoveTestCasesResponse(movedCount, targetModule.Id));
    }

    [HttpDelete("api/test-cases/{id:int}")]
    public async Task<IActionResult> Delete(int id, CancellationToken ct)
    {
        var userId = User.GetUserId();
        if (userId is null)
        {
            return Unauthorized();
        }

        var testCase = await db.TestCases.FirstOrDefaultAsync(tc => tc.Id == id, ct);
        if (testCase is null)
        {
            return NotFound();
        }

        var access = await accessService.GetAccessAsync(testCase.ProjectId, userId.Value, User.GetSystemRole(), ct);
        if (!access.CanDeleteTestCases)
        {
            return Forbid();
        }

        var now = DateTime.UtcNow;
        testCase.DeletedAt = now;
        testCase.UpdatedByUserId = userId.Value;
        testCase.UpdatedAt = now;
        await db.SaveChangesAsync(ct);

        return NoContent();
    }

    [HttpGet("api/test-cases/{id:int}/history")]
    public async Task<ActionResult<IReadOnlyList<TestCaseHistoryDto>>> GetHistory(int id, CancellationToken ct)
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

        var history = await db.TestCaseHistory
            .AsNoTracking()
            .Where(h => h.TestCaseId == id)
            .OrderByDescending(h => h.Version)
            .Select(h => new TestCaseHistoryDto(
                h.Id,
                h.Version,
                h.ChangedByUserId,
                h.ChangedByUser.FullName,
                h.ChangedAt,
                h.Summary,
                h.SnapshotJson))
            .ToListAsync(ct);

        return Ok(history);
    }

    [HttpPost("api/projects/{projectId:int}/test-cases/bulk")]
    public async Task<ActionResult<BulkCreateTestCasesResponse>> BulkCreate(
        int projectId,
        [FromBody] BulkCreateTestCasesRequest request,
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

        if (!access.CanEditTestCases)
        {
            return Forbid();
        }

        if (request.Items is null || request.Items.Count == 0)
        {
            return InvalidRequest("No test cases provided", "Provide at least one test case item.");
        }

        if (request.Items.Count > TestCaseBulkImportService.MaxBatchSize)
        {
            return InvalidRequest(
                "Batch size exceeded",
                $"A single bulk request cannot exceed {TestCaseBulkImportService.MaxBatchSize} test cases.");
        }

        var projectCode = await db.Projects
            .AsNoTracking()
            .Where(p => p.Id == projectId)
            .Select(p => p.Code)
            .FirstAsync(ct);

        var rows = request.Items
            .Select((item, index) => new TestCaseBulkImportService.BulkImportRowInput(index + 1, item))
            .ToList();

        var result = await bulkImportService.ExecuteAsync(
            projectId,
            projectCode,
            userId.Value,
            access.CanManageModules,
            rows,
            request.DefaultModuleId,
            request.CreateMissingModules,
            request.DryRun,
            ct: ct);

        if (request.DryRun)
        {
            return Ok(result);
        }

        if (!result.IsValid)
        {
            return BulkValidationFailed(result);
        }

        return Created($"/api/projects/{projectId}/test-cases", result);
    }

    [HttpGet("api/projects/{projectId:int}/test-cases/export")]
    public async Task<IActionResult> Export(
        int projectId,
        [FromQuery] string format = "xlsx",
        [FromQuery] int? moduleId = null,
        [FromQuery] bool includeDescendants = true,
        [FromQuery] string? search = null,
        [FromQuery] TestCasePriority? priority = null,
        [FromQuery] TestCaseType? type = null,
        [FromQuery] AutomationStatus? automationStatus = null,
        [FromQuery] string? tag = null,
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

        var normalizedFormat = format.Trim().ToLowerInvariant();
        if (normalizedFormat is not ("xlsx" or "csv"))
        {
            return InvalidRequest("Unsupported export format", "Supported formats are 'xlsx' and 'csv'.");
        }

        var (query, _, modulePaths, filterError) = await BuildFilteredTestCaseQueryAsync(
            projectId,
            moduleId,
            includeDescendants,
            search,
            priority,
            type,
            automationStatus,
            tag,
            ct);

        if (filterError is not null)
        {
            return filterError;
        }

        var projectCode = await db.Projects
            .AsNoTracking()
            .Where(p => p.Id == projectId)
            .Select(p => p.Code)
            .FirstAsync(ct);

        var testCases = await query
            .Include(tc => tc.Steps.OrderBy(s => s.StepNumber))
            .OrderBy(tc => tc.CaseNumber)
            .ToListAsync(ct);

        var exportRows = spreadsheetService.BuildExportRows(testCases, modulePaths);
        var timestamp = DateTime.UtcNow.ToString("yyyyMMdd_HHmm");

        if (normalizedFormat == "csv")
        {
            var csvBytes = spreadsheetService.ExportCsv(exportRows);
            return File(csvBytes, "text/csv; charset=utf-8", $"{projectCode}_test_cases_{timestamp}.csv");
        }

        var xlsxBytes = spreadsheetService.ExportXlsx(exportRows, $"{projectCode} Test Cases");
        return File(
            xlsxBytes,
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            $"{projectCode}_test_cases_{timestamp}.xlsx");
    }

    [HttpGet("api/projects/{projectId:int}/test-cases/import-template")]
    public async Task<IActionResult> DownloadImportTemplate(
        int projectId,
        [FromQuery] string format = "xlsx",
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

        var normalizedFormat = format.Trim().ToLowerInvariant();
        if (normalizedFormat is not ("xlsx" or "csv"))
        {
            return InvalidRequest("Unsupported template format", "Supported formats are 'xlsx' and 'csv'.");
        }

        var templateRows = spreadsheetService.BuildTemplateRows();
        if (normalizedFormat == "csv")
        {
            var csvBytes = spreadsheetService.ExportCsv(templateRows);
            return File(csvBytes, "text/csv; charset=utf-8", "test_cases_import_template.csv");
        }

        var xlsxBytes = spreadsheetService.ExportXlsx(templateRows, "TestCases");
        return File(
            xlsxBytes,
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            "test_cases_import_template.xlsx");
    }

    [HttpPost("api/projects/{projectId:int}/test-cases/import")]
    [RequestSizeLimit(10 * 1024 * 1024)]
    public async Task<ActionResult<BulkCreateTestCasesResponse>> ImportSpreadsheet(
        int projectId,
        IFormFile? file,
        [FromQuery] int? defaultModuleId = null,
        [FromQuery] bool createMissingModules = true,
        [FromQuery] bool dryRun = false,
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

        if (!access.CanEditTestCases)
        {
            return Forbid();
        }

        if (file is null || file.Length == 0)
        {
            return InvalidRequest("Spreadsheet file required", "Upload a non-empty .xlsx or .csv file.");
        }

        if (file.Length > 10 * 1024 * 1024)
        {
            return InvalidRequest("File too large", "Uploaded spreadsheet cannot exceed 10 MB.");
        }

        var extension = Path.GetExtension(file.FileName).ToLowerInvariant();
        if (extension is not (".xlsx" or ".csv"))
        {
            return InvalidRequest("Unsupported file type", "Only .xlsx and .csv files are supported.");
        }

        TestCaseSpreadsheetService.SpreadsheetParseResult parsed;
        try
        {
            await using var stream = file.OpenReadStream();
            parsed = extension == ".xlsx"
                ? spreadsheetService.ParseXlsx(stream)
                : spreadsheetService.ParseCsv(stream);
        }
        catch (Exception ex) when (ex is InvalidDataException or FormatException or IOException)
        {
            return InvalidRequest("Invalid spreadsheet file", $"Could not parse uploaded {extension} file: {ex.Message}");
        }

        if (parsed.Cases.Count > TestCaseBulkImportService.MaxBatchSize)
        {
            return InvalidRequest(
                "Batch size exceeded",
                $"A single spreadsheet import cannot exceed {TestCaseBulkImportService.MaxBatchSize} test cases.");
        }

        var projectCode = await db.Projects
            .AsNoTracking()
            .Where(p => p.Id == projectId)
            .Select(p => p.Code)
            .FirstAsync(ct);

        var result = await bulkImportService.ExecuteAsync(
            projectId,
            projectCode,
            userId.Value,
            access.CanManageModules,
            parsed.Cases,
            defaultModuleId,
            createMissingModules,
            dryRun,
            parsed.Errors,
            parsed.TotalDataRows,
            ct);

        if (dryRun)
        {
            return Ok(result);
        }

        if (!result.IsValid)
        {
            return BulkValidationFailed(result);
        }

        return Created($"/api/projects/{projectId}/test-cases", result);
    }

    private async Task<(
        IQueryable<TestCase> Query,
        Dictionary<int, string> ModuleNames,
        Dictionary<int, string> ModulePaths,
        ActionResult? Error)> BuildFilteredTestCaseQueryAsync(
        int projectId,
        int? moduleId,
        bool includeDescendants,
        string? search,
        TestCasePriority? priority,
        TestCaseType? type,
        AutomationStatus? automationStatus,
        string? tag,
        CancellationToken ct)
    {
        var modules = await db.Modules
            .AsNoTracking()
            .Where(m => m.ProjectId == projectId)
            .Select(m => new TestCaseHelper.ModuleNodeInfo(m.Id, m.ParentId, m.Name))
            .ToListAsync(ct);

        var moduleNames = modules.ToDictionary(m => m.Id, m => m.Name);
        var modulePaths = TestCaseHelper.BuildModulePaths(modules);

        var query = db.TestCases
            .AsNoTracking()
            .Where(tc => tc.ProjectId == projectId);

        if (moduleId.HasValue)
        {
            if (!moduleNames.ContainsKey(moduleId.Value))
            {
                return (
                    query,
                    moduleNames,
                    modulePaths,
                    NotFound(new ProblemDetails
                    {
                        Status = StatusCodes.Status404NotFound,
                        Title = "Module not found",
                        Detail = $"Module {moduleId.Value} was not found in project {projectId}."
                    }));
            }

            if (includeDescendants)
            {
                var targetModuleIds = TestCaseHelper.CollectDescendantIds(moduleId.Value, modules);
                query = query.Where(tc => targetModuleIds.Contains(tc.ModuleId));
            }
            else
            {
                query = query.Where(tc => tc.ModuleId == moduleId.Value);
            }
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLowerInvariant();
            query = query.Where(tc =>
                tc.Title.ToLower().Contains(term) ||
                tc.CaseKey.ToLower().Contains(term));
        }

        if (priority.HasValue)
        {
            query = query.Where(tc => tc.Priority == priority.Value);
        }

        if (type.HasValue)
        {
            query = query.Where(tc => tc.Type == type.Value);
        }

        if (automationStatus.HasValue)
        {
            query = query.Where(tc => tc.AutomationStatus == automationStatus.Value);
        }

        if (!string.IsNullOrWhiteSpace(tag))
        {
            var normalizedTag = tag.Trim().ToLowerInvariant();
            query = query.Where(tc =>
                tc.Tags != null &&
                ("," + tc.Tags.ToLower() + ",").Contains("," + normalizedTag + ","));
        }

        return (query, moduleNames, modulePaths, null);
    }

    private static BadRequestObjectResult BulkValidationFailed(BulkCreateTestCasesResponse result)
    {
        var problem = new ProblemDetails
        {
            Status = StatusCodes.Status400BadRequest,
            Title = "Bulk import validation failed",
            Detail = $"{result.Errors.Count} validation error(s) found. Fix the reported rows and retry."
        };
        problem.Extensions["errors"] = result.Errors;
        return new BadRequestObjectResult(problem);
    }

    private async Task<ActionResult?> ValidateModuleInProjectAsync(int projectId, int moduleId, CancellationToken ct)
    {
        var moduleProjectId = await db.Modules
            .AsNoTracking()
            .Where(m => m.Id == moduleId)
            .Select(m => (int?)m.ProjectId)
            .FirstOrDefaultAsync(ct);

        if (moduleProjectId is null)
        {
            return NotFound(new ProblemDetails
            {
                Status = StatusCodes.Status404NotFound,
                Title = "Module not found",
                Detail = $"Module {moduleId} does not exist."
            });
        }

        if (moduleProjectId.Value != projectId)
        {
            return InvalidRequest(
                "Cross-project module mismatch",
                "Target module belongs to a different project.");
        }

        return null;
    }

    private async Task<(string Name, string Path)> ResolveModuleNameAndPathAsync(
        int projectId,
        int moduleId,
        CancellationToken ct)
    {
        var modules = await db.Modules
            .AsNoTracking()
            .Where(m => m.ProjectId == projectId)
            .Select(m => new TestCaseHelper.ModuleNodeInfo(m.Id, m.ParentId, m.Name))
            .ToListAsync(ct);

        var name = modules.FirstOrDefault(m => m.Id == moduleId)?.Name ?? string.Empty;
        var paths = TestCaseHelper.BuildModulePaths(modules);
        return (name, paths.GetValueOrDefault(moduleId, name));
    }

    private static (string? StoredTags, ActionResult? Error) NormalizeAndValidateTags(IReadOnlyList<string>? rawTags)
    {
        var (stored, _) = TestCaseHelper.NormalizeTags(rawTags);
        if (stored is not null && stored.Length > 1000)
        {
            return (null, InvalidRequest("Tags too long", "Combined tags cannot exceed 1000 characters."));
        }

        return (stored, null);
    }

    private static (List<(string Action, string? TestData, string ExpectedResult)> Steps, ActionResult? Error) NormalizeAndValidateSteps(
        IReadOnlyList<TestStepRequest>? rawSteps)
    {
        var steps = new List<(string Action, string? TestData, string ExpectedResult)>();
        if (rawSteps is null || rawSteps.Count == 0)
        {
            return (steps, null);
        }

        for (var i = 0; i < rawSteps.Count; i++)
        {
            var raw = rawSteps[i];
            var action = raw.Action.Trim();
            var expected = raw.ExpectedResult.Trim();

            if (string.IsNullOrWhiteSpace(action))
            {
                return (steps, InvalidRequest("Invalid test step", $"Step {i + 1} action is required."));
            }

            if (string.IsNullOrWhiteSpace(expected))
            {
                return (steps, InvalidRequest("Invalid test step", $"Step {i + 1} expected result is required."));
            }

            var testData = string.IsNullOrWhiteSpace(raw.TestData) ? null : raw.TestData.Trim();
            steps.Add((action, testData, expected));
        }

        return (steps, null);
    }

    private static BadRequestObjectResult InvalidRequest(string title, string detail) =>
        new(new ProblemDetails
        {
            Status = StatusCodes.Status400BadRequest,
            Title = title,
            Detail = detail
        });

    private static ProblemDetails ConcurrencyConflictProblem()
    {
        var problem = new ProblemDetails
        {
            Status = StatusCodes.Status409Conflict,
            Title = "Test case concurrency conflict",
            Detail = "This test case was modified by another user. Reload the latest version and retry."
        };
        problem.Extensions["code"] = "CONCURRENCY_CONFLICT";
        return problem;
    }
}
