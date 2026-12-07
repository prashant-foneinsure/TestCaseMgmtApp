using Microsoft.EntityFrameworkCore;
using TestCaseMgmt.Api.Contracts;
using TestCaseMgmt.Api.Data;
using TestCaseMgmt.Api.Domain;
using TestCaseMgmt.Api.Domain.Entities;

namespace TestCaseMgmt.Api.Services;

/// <summary>
/// Validates and transactionally imports bulk test case payloads and parsed spreadsheet rows.
/// </summary>
public sealed class TestCaseBulkImportService(
    AppDbContext db,
    CaseNumberService caseNumberService)
{
    public const int MaxBatchSize = 1000;
    private const int MaxModuleNameLength = 200;

    public sealed record BulkImportRowInput(int RowNumber, BulkTestCaseItemRequest Item);

    private sealed record ExistingModuleRecord(int Id, int? ParentId, string Name, int SortOrder);

    private sealed class PlannedModule(
        int tempId,
        int? existingParentId,
        int? plannedParentTempId,
        string name,
        string fullPath,
        int sortOrder,
        int depth)
    {
        public int TempId { get; } = tempId;
        public int? ExistingParentId { get; } = existingParentId;
        public int? PlannedParentTempId { get; } = plannedParentTempId;
        public string Name { get; } = name;
        public string FullPath { get; } = fullPath;
        public int SortOrder { get; } = sortOrder;
        public int Depth { get; } = depth;
    }

    private sealed record ValidatedCasePlan(
        int RowNumber,
        int TargetModuleKey,
        string Title,
        string? Preconditions,
        TestCasePriority Priority,
        TestCaseType Type,
        AutomationStatus AutomationStatus,
        string? StoredTags,
        IReadOnlyList<string> TagList,
        List<(string Action, string? TestData, string ExpectedResult)> Steps);

    public async Task<BulkCreateTestCasesResponse> ExecuteAsync(
        int projectId,
        string projectCode,
        int userId,
        bool canManageModules,
        IReadOnlyList<BulkImportRowInput> rows,
        int? defaultModuleId,
        bool createMissingModules,
        bool dryRun,
        IReadOnlyList<BulkImportRowErrorDto>? preParseErrors = null,
        int? totalInputRows = null,
        CancellationToken ct = default)
    {
        var errors = new List<BulkImportRowErrorDto>(preParseErrors ?? []);

        var existingModules = await db.Modules
            .AsNoTracking()
            .Where(m => m.ProjectId == projectId)
            .Select(m => new ExistingModuleRecord(m.Id, m.ParentId, m.Name, m.SortOrder))
            .ToListAsync(ct);

        var existingById = existingModules.ToDictionary(m => m.Id);
        var existingPaths = TestCaseHelper.BuildModulePaths(
            existingModules.Select(m => new TestCaseHelper.ModuleNodeInfo(m.Id, m.ParentId, m.Name)).ToList());

        if (defaultModuleId.HasValue && !existingById.ContainsKey(defaultModuleId.Value))
        {
            errors.Add(new BulkImportRowErrorDto(
                0,
                "DefaultModuleId",
                $"Default module {defaultModuleId.Value} was not found in project {projectId}."));
        }

        // Lookup key: (parentId ?? 0, moduleName) using negative IDs for planned-but-unpersisted modules.
        var childrenLookup = new Dictionary<(int ParentKey, string Name), int>(ParentNameComparer.Instance);
        var maxSortByParent = new Dictionary<int, int>();

        foreach (var mod in existingModules)
        {
            var parentKey = mod.ParentId ?? 0;
            childrenLookup[(parentKey, mod.Name)] = mod.Id;
            maxSortByParent[parentKey] = Math.Max(maxSortByParent.GetValueOrDefault(parentKey), mod.SortOrder);
        }

        var plannedModules = new List<PlannedModule>();
        var plannedLookup = new Dictionary<int, PlannedModule>();
        var validPlans = new List<ValidatedCasePlan>();

        foreach (var row in rows)
        {
            var item = row.Item;
            var rowHasError = false;

            var trimmedTitle = item.Title?.Trim() ?? string.Empty;
            if (string.IsNullOrWhiteSpace(trimmedTitle))
            {
                errors.Add(new BulkImportRowErrorDto(row.RowNumber, "Title", "Test case title is required."));
                rowHasError = true;
            }
            else if (trimmedTitle.Length > 300)
            {
                errors.Add(new BulkImportRowErrorDto(row.RowNumber, "Title", "Test case title cannot exceed 300 characters."));
                rowHasError = true;
            }

            var preconditions = string.IsNullOrWhiteSpace(item.Preconditions) ? null : item.Preconditions.Trim();
            if (preconditions is not null && preconditions.Length > 4000)
            {
                errors.Add(new BulkImportRowErrorDto(row.RowNumber, "Preconditions", "Preconditions cannot exceed 4000 characters."));
                rowHasError = true;
            }

            var (storedTags, normalizedTagList) = TestCaseHelper.NormalizeTags(item.Tags);
            if (storedTags is not null && storedTags.Length > 1000)
            {
                errors.Add(new BulkImportRowErrorDto(row.RowNumber, "Tags", "Combined tags cannot exceed 1000 characters."));
                rowHasError = true;
            }

            var validatedSteps = new List<(string Action, string? TestData, string ExpectedResult)>();
            if (item.Steps is not null)
            {
                for (var sIdx = 0; sIdx < item.Steps.Count; sIdx++)
                {
                    var step = item.Steps[sIdx];
                    var action = step.Action?.Trim() ?? string.Empty;
                    var expected = step.ExpectedResult?.Trim() ?? string.Empty;
                    var testData = string.IsNullOrWhiteSpace(step.TestData) ? null : step.TestData.Trim();

                    if (string.IsNullOrWhiteSpace(action))
                    {
                        errors.Add(new BulkImportRowErrorDto(
                            row.RowNumber,
                            $"Steps[{sIdx + 1}].Action",
                            $"Step {sIdx + 1} action is required."));
                        rowHasError = true;
                    }
                    else if (action.Length > 2000)
                    {
                        errors.Add(new BulkImportRowErrorDto(
                            row.RowNumber,
                            $"Steps[{sIdx + 1}].Action",
                            $"Step {sIdx + 1} action cannot exceed 2000 characters."));
                        rowHasError = true;
                    }

                    if (string.IsNullOrWhiteSpace(expected))
                    {
                        errors.Add(new BulkImportRowErrorDto(
                            row.RowNumber,
                            $"Steps[{sIdx + 1}].ExpectedResult",
                            $"Step {sIdx + 1} expected result is required."));
                        rowHasError = true;
                    }
                    else if (expected.Length > 2000)
                    {
                        errors.Add(new BulkImportRowErrorDto(
                            row.RowNumber,
                            $"Steps[{sIdx + 1}].ExpectedResult",
                            $"Step {sIdx + 1} expected result cannot exceed 2000 characters."));
                        rowHasError = true;
                    }

                    if (testData is not null && testData.Length > 2000)
                    {
                        errors.Add(new BulkImportRowErrorDto(
                            row.RowNumber,
                            $"Steps[{sIdx + 1}].TestData",
                            $"Step {sIdx + 1} test data cannot exceed 2000 characters."));
                        rowHasError = true;
                    }

                    if (!rowHasError)
                    {
                        validatedSteps.Add((action, testData, expected));
                    }
                }
            }

            var targetModuleKey = ResolveModuleForRow(
                row.RowNumber,
                item,
                defaultModuleId,
                createMissingModules,
                canManageModules,
                existingById,
                childrenLookup,
                maxSortByParent,
                plannedModules,
                plannedLookup,
                errors);

            if (!rowHasError && targetModuleKey != 0)
            {
                validPlans.Add(new ValidatedCasePlan(
                    row.RowNumber,
                    targetModuleKey,
                    trimmedTitle,
                    preconditions,
                    item.Priority ?? TestCasePriority.Medium,
                    item.Type ?? TestCaseType.Functional,
                    item.AutomationStatus ?? AutomationStatus.Manual,
                    storedTags,
                    normalizedTagList,
                    validatedSteps));
            }
        }

        var isValid = errors.Count == 0;
        var reportedTotalRows = totalInputRows ?? rows.Count;

        if (dryRun || !isValid)
        {
            var plannedDtos = plannedModules
                .Select(p => new BulkCreatedModuleDto(p.TempId, p.ExistingParentId ?? p.PlannedParentTempId, p.Name, p.FullPath))
                .ToList();

            return new BulkCreateTestCasesResponse(
                dryRun,
                isValid,
                reportedTotalRows,
                validPlans.Count,
                0,
                plannedModules.Count,
                0,
                plannedDtos,
                [],
                errors);
        }

        var now = DateTime.UtcNow;
        var tempIdToRealId = new Dictionary<int, int>();
        var createdModuleDtos = new List<BulkCreatedModuleDto>();

        await using var transaction = await db.Database.BeginTransactionAsync(ct);

        if (plannedModules.Count > 0)
        {
            foreach (var depthGroup in plannedModules.GroupBy(p => p.Depth).OrderBy(g => g.Key))
            {
                var createdAtDepth = new List<(PlannedModule Plan, Module Entity)>();
                foreach (var plan in depthGroup)
                {
                    var parentId = plan.ExistingParentId
                        ?? (plan.PlannedParentTempId is int plannedParent ? tempIdToRealId[plannedParent] : (int?)null);

                    var entity = new Module
                    {
                        ProjectId = projectId,
                        ParentId = parentId,
                        Name = plan.Name,
                        SortOrder = plan.SortOrder,
                        CreatedAt = now
                    };

                    db.Modules.Add(entity);
                    createdAtDepth.Add((plan, entity));
                }

                await db.SaveChangesAsync(ct);

                foreach (var (plan, entity) in createdAtDepth)
                {
                    tempIdToRealId[plan.TempId] = entity.Id;
                    existingById[entity.Id] = new ExistingModuleRecord(entity.Id, entity.ParentId, entity.Name, entity.SortOrder);
                    existingPaths[entity.Id] = plan.FullPath;
                    createdModuleDtos.Add(new BulkCreatedModuleDto(entity.Id, entity.ParentId, entity.Name, plan.FullPath));
                }
            }
        }

        var startCaseNumber = validPlans.Count > 0
            ? await caseNumberService.AllocateCaseNumberRangeAsync(projectId, validPlans.Count, ct)
            : 0;

        var createdEntities = new List<TestCase>(validPlans.Count);
        for (var i = 0; i < validPlans.Count; i++)
        {
            var plan = validPlans[i];
            var caseNumber = startCaseNumber + i;
            var caseKey = $"{projectCode}-{caseNumber}";
            var resolvedModuleId = plan.TargetModuleKey > 0
                ? plan.TargetModuleKey
                : tempIdToRealId[plan.TargetModuleKey];

            var testCase = new TestCase
            {
                ProjectId = projectId,
                ModuleId = resolvedModuleId,
                CaseNumber = caseNumber,
                CaseKey = caseKey,
                Title = plan.Title,
                Preconditions = plan.Preconditions,
                Priority = plan.Priority,
                Type = plan.Type,
                AutomationStatus = plan.AutomationStatus,
                Tags = plan.StoredTags,
                Version = 1,
                CreatedByUserId = userId,
                UpdatedByUserId = userId,
                CreatedAt = now,
                UpdatedAt = now
            };

            for (var sIdx = 0; sIdx < plan.Steps.Count; sIdx++)
            {
                var step = plan.Steps[sIdx];
                testCase.Steps.Add(new TestStep
                {
                    StepNumber = sIdx + 1,
                    Action = step.Action,
                    TestData = step.TestData,
                    ExpectedResult = step.ExpectedResult
                });
            }

            createdEntities.Add(testCase);
        }

        if (createdEntities.Count > 0)
        {
            db.TestCases.AddRange(createdEntities);
            await db.SaveChangesAsync(ct);

            var historyEntries = new List<TestCaseHistory>(createdEntities.Count);
            foreach (var testCase in createdEntities)
            {
                var orderedSteps = testCase.Steps.OrderBy(s => s.StepNumber).ToList();
                var summary = orderedSteps.Count > 0
                    ? $"Imported test case with {orderedSteps.Count} {(orderedSteps.Count == 1 ? "step" : "steps")}"
                    : "Imported test case";

                historyEntries.Add(new TestCaseHistory
                {
                    TestCaseId = testCase.Id,
                    Version = 1,
                    ChangedByUserId = userId,
                    ChangedAt = now,
                    Summary = summary,
                    SnapshotJson = TestCaseHelper.BuildSnapshotJson(testCase, orderedSteps)
                });
            }

            db.TestCaseHistory.AddRange(historyEntries);
            await db.SaveChangesAsync(ct);
        }

        await transaction.CommitAsync(ct);

        var summaryDtos = createdEntities.Select(tc => new TestCaseSummaryDto(
            tc.Id,
            tc.ProjectId,
            tc.ModuleId,
            existingById.GetValueOrDefault(tc.ModuleId)?.Name ?? string.Empty,
            existingPaths.GetValueOrDefault(tc.ModuleId, string.Empty),
            tc.CaseNumber,
            tc.CaseKey,
            tc.Title,
            tc.Priority,
            tc.Type,
            tc.AutomationStatus,
            TestCaseHelper.ParseTags(tc.Tags),
            tc.Steps.Count,
            tc.Version,
            Convert.ToBase64String(tc.RowVersion),
            tc.CreatedByUserId,
            tc.UpdatedByUserId,
            tc.CreatedAt,
            tc.UpdatedAt)).ToList();

        return new BulkCreateTestCasesResponse(
            false,
            true,
            reportedTotalRows,
            validPlans.Count,
            createdEntities.Count,
            plannedModules.Count,
            createdModuleDtos.Count,
            createdModuleDtos,
            summaryDtos,
            []);
    }

    private static int ResolveModuleForRow(
        int rowNumber,
        BulkTestCaseItemRequest item,
        int? defaultModuleId,
        bool createMissingModules,
        bool canManageModules,
        Dictionary<int, ExistingModuleRecord> existingById,
        Dictionary<(int ParentKey, string Name), int> childrenLookup,
        Dictionary<int, int> maxSortByParent,
        List<PlannedModule> plannedModules,
        Dictionary<int, PlannedModule> plannedLookup,
        List<BulkImportRowErrorDto> errors)
    {
        if (item.ModuleId is int explicitModuleId)
        {
            if (!existingById.ContainsKey(explicitModuleId))
            {
                errors.Add(new BulkImportRowErrorDto(
                    rowNumber,
                    "ModuleId",
                    $"Module {explicitModuleId} does not exist in this project."));
                return 0;
            }

            return explicitModuleId;
        }

        if (!string.IsNullOrWhiteSpace(item.ModulePath))
        {
            var segments = item.ModulePath
                .Split('/', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries);

            if (segments.Length == 0)
            {
                errors.Add(new BulkImportRowErrorDto(
                    rowNumber,
                    "ModulePath",
                    "ModulePath cannot be empty."));
                return 0;
            }

            var currentParentKey = 0;
            var currentDepth = 0;
            var builtSegments = new List<string>(segments.Length);

            foreach (var segment in segments)
            {
                if (segment.Length > MaxModuleNameLength)
                {
                    errors.Add(new BulkImportRowErrorDto(
                        rowNumber,
                        "ModulePath",
                        $"Module name '{segment}' exceeds {MaxModuleNameLength} characters."));
                    return 0;
                }

                builtSegments.Add(segment);

                if (childrenLookup.TryGetValue((currentParentKey, segment), out var foundKey))
                {
                    currentParentKey = foundKey;
                    currentDepth++;
                    continue;
                }

                if (!createMissingModules)
                {
                    errors.Add(new BulkImportRowErrorDto(
                        rowNumber,
                        "ModulePath",
                        $"Module path '{string.Join(" / ", builtSegments)}' does not exist."));
                    return 0;
                }

                if (!canManageModules)
                {
                    errors.Add(new BulkImportRowErrorDto(
                        rowNumber,
                        "ModulePath",
                        $"Module '{segment}' in '{item.ModulePath}' does not exist, and your role cannot create new modules."));
                    return 0;
                }

                var tempId = -(plannedModules.Count + 1);
                var nextSort = maxSortByParent.GetValueOrDefault(currentParentKey) + 1;
                maxSortByParent[currentParentKey] = nextSort;

                var existingParentId = currentParentKey > 0 ? currentParentKey : (int?)null;
                var plannedParentTempId = currentParentKey < 0 ? currentParentKey : (int?)null;

                var planned = new PlannedModule(
                    tempId,
                    existingParentId,
                    plannedParentTempId,
                    segment,
                    string.Join(" / ", builtSegments),
                    nextSort,
                    currentDepth);

                plannedModules.Add(planned);
                plannedLookup[tempId] = planned;
                childrenLookup[(currentParentKey, segment)] = tempId;

                currentParentKey = tempId;
                currentDepth++;
            }

            return currentParentKey;
        }

        if (defaultModuleId is int fallbackModuleId && existingById.ContainsKey(fallbackModuleId))
        {
            return fallbackModuleId;
        }

        errors.Add(new BulkImportRowErrorDto(
            rowNumber,
            "ModulePath",
            "Target module is required (provide moduleId, modulePath, or defaultModuleId)."));
        return 0;
    }

    private sealed class ParentNameComparer : IEqualityComparer<(int ParentKey, string Name)>
    {
        public static readonly ParentNameComparer Instance = new();

        public bool Equals((int ParentKey, string Name) x, (int ParentKey, string Name) y) =>
            x.ParentKey == y.ParentKey && string.Equals(x.Name, y.Name, StringComparison.OrdinalIgnoreCase);

        public int GetHashCode((int ParentKey, string Name) obj) =>
            HashCode.Combine(obj.ParentKey, StringComparer.OrdinalIgnoreCase.GetHashCode(obj.Name));
    }
}
