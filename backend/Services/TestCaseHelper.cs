using System.Text.Json;
using System.Text.Json.Serialization;
using TestCaseMgmt.Api.Contracts;
using TestCaseMgmt.Api.Domain;
using TestCaseMgmt.Api.Domain.Entities;

namespace TestCaseMgmt.Api.Services;

/// <summary>
/// Shared normalization, module-path resolution, snapshot serialization, and diff-summary helpers for test cases.
/// </summary>
public static class TestCaseHelper
{
    private static readonly JsonSerializerOptions SnapshotJsonOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        Converters = { new JsonStringEnumConverter() }
    };

    public sealed record ModuleNodeInfo(int Id, int? ParentId, string Name);

    public static (string? StoredTags, IReadOnlyList<string> NormalizedList) NormalizeTags(IReadOnlyList<string>? rawTags)
    {
        if (rawTags is null || rawTags.Count == 0)
        {
            return (null, []);
        }

        var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var normalized = new List<string>();

        foreach (var raw in rawTags)
        {
            if (string.IsNullOrWhiteSpace(raw))
            {
                continue;
            }

            // Split in case a caller passes comma-delimited entries inside an element.
            foreach (var part in raw.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
            {
                var cleaned = part.ToLowerInvariant();
                if (cleaned.Length > 0 && seen.Add(cleaned))
                {
                    normalized.Add(cleaned);
                }
            }
        }

        if (normalized.Count == 0)
        {
            return (null, []);
        }

        return (string.Join(',', normalized), normalized);
    }

    public static IReadOnlyList<string> ParseTags(string? storedTags)
    {
        if (string.IsNullOrWhiteSpace(storedTags))
        {
            return [];
        }

        return storedTags.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
    }

    public static Dictionary<int, string> BuildModulePaths(IReadOnlyList<ModuleNodeInfo> modules)
    {
        var byId = modules.ToDictionary(m => m.Id);
        var cache = new Dictionary<int, string>(modules.Count);

        foreach (var module in modules)
        {
            ResolvePath(module.Id, byId, cache);
        }

        return cache;
    }

    private static string ResolvePath(
        int moduleId,
        Dictionary<int, ModuleNodeInfo> byId,
        Dictionary<int, string> cache)
    {
        if (cache.TryGetValue(moduleId, out var existing))
        {
            return existing;
        }

        var parts = new List<string>();
        var visited = new HashSet<int>();
        var currentId = (int?)moduleId;

        while (currentId is int id && visited.Add(id) && byId.TryGetValue(id, out var node))
        {
            parts.Add(node.Name);
            currentId = node.ParentId;
        }

        parts.Reverse();
        var fullPath = string.Join(" / ", parts);
        cache[moduleId] = fullPath;
        return fullPath;
    }

    public static HashSet<int> CollectDescendantIds(int rootModuleId, IReadOnlyList<ModuleNodeInfo> modules)
    {
        var childrenByParent = modules
            .Where(m => m.ParentId.HasValue)
            .GroupBy(m => m.ParentId!.Value)
            .ToDictionary(g => g.Key, g => g.Select(x => x.Id).ToList());

        var result = new HashSet<int> { rootModuleId };
        var stack = new Stack<int>();
        stack.Push(rootModuleId);

        while (stack.Count > 0)
        {
            var current = stack.Pop();
            if (!childrenByParent.TryGetValue(current, out var children))
            {
                continue;
            }

            foreach (var childId in children)
            {
                if (result.Add(childId))
                {
                    stack.Push(childId);
                }
            }
        }

        return result;
    }

    public static string BuildSnapshotJson(TestCase testCase, IReadOnlyList<TestStep> orderedSteps)
    {
        var snapshot = new
        {
            testCase.CaseKey,
            testCase.ModuleId,
            testCase.Title,
            testCase.Preconditions,
            testCase.Priority,
            testCase.Type,
            testCase.AutomationStatus,
            Tags = ParseTags(testCase.Tags),
            testCase.Version,
            Steps = orderedSteps.Select(s => new
            {
                s.StepNumber,
                s.Action,
                s.TestData,
                s.ExpectedResult
            })
        };

        return JsonSerializer.Serialize(snapshot, SnapshotJsonOptions);
    }

    public static string BuildStepsSnapshotJson(IReadOnlyList<TestStep> orderedSteps)
    {
        var steps = orderedSteps.Select(s => new TestRunStepSnapshotDto(
            s.StepNumber,
            s.Action,
            s.TestData,
            s.ExpectedResult));

        return JsonSerializer.Serialize(steps, SnapshotJsonOptions);
    }

    public static IReadOnlyList<TestRunStepSnapshotDto> ParseStepsSnapshotJson(string? stepsJson)
    {
        if (string.IsNullOrWhiteSpace(stepsJson))
        {
            return [];
        }

        return JsonSerializer.Deserialize<List<TestRunStepSnapshotDto>>(stepsJson, SnapshotJsonOptions) ?? [];
    }

    public static string BuildUpdateSummary(
        int oldModuleId,
        int newModuleId,
        string oldTitle,
        string newTitle,
        string? oldPreconditions,
        string? newPreconditions,
        TestCasePriority oldPriority,
        TestCasePriority newPriority,
        TestCaseType oldType,
        TestCaseType newType,
        AutomationStatus oldAutomation,
        AutomationStatus newAutomation,
        string? oldTags,
        string? newTags,
        IReadOnlyList<(string Action, string? TestData, string ExpectedResult)> oldSteps,
        IReadOnlyList<(string Action, string? TestData, string ExpectedResult)> newSteps)
    {
        var changes = new List<string>();

        if (oldModuleId != newModuleId)
        {
            changes.Add("module");
        }

        if (!string.Equals(oldTitle, newTitle, StringComparison.Ordinal))
        {
            changes.Add("title");
        }

        if (!string.Equals(oldPreconditions, newPreconditions, StringComparison.Ordinal))
        {
            changes.Add("preconditions");
        }

        if (oldPriority != newPriority)
        {
            changes.Add("priority");
        }

        if (oldType != newType)
        {
            changes.Add("type");
        }

        if (oldAutomation != newAutomation)
        {
            changes.Add("automation status");
        }

        if (!string.Equals(oldTags, newTags, StringComparison.Ordinal))
        {
            changes.Add("tags");
        }

        var stepSummary = DescribeStepChanges(oldSteps, newSteps);
        if (stepSummary is not null)
        {
            changes.Add(stepSummary);
        }

        if (changes.Count == 0)
        {
            return "Saved test case (no field changes)";
        }

        if (changes.Count == 1)
        {
            return $"Updated {changes[0]}";
        }

        return $"Updated {string.Join(", ", changes.Take(changes.Count - 1))}, and {changes[^1]}";
    }

    private static string? DescribeStepChanges(
        IReadOnlyList<(string Action, string? TestData, string ExpectedResult)> oldSteps,
        IReadOnlyList<(string Action, string? TestData, string ExpectedResult)> newSteps)
    {
        if (oldSteps.Count == newSteps.Count)
        {
            var modified = 0;
            for (var i = 0; i < oldSteps.Count; i++)
            {
                if (oldSteps[i] != newSteps[i])
                {
                    modified++;
                }
            }

            return modified == 0
                ? null
                : modified == 1 ? "1 step" : $"{modified} steps";
        }

        return $"steps ({oldSteps.Count} -> {newSteps.Count})";
    }

    public static TestCaseDetailDto ToDetailDto(
        TestCase testCase,
        string moduleName,
        string modulePath,
        string createdByName,
        string updatedByName,
        IReadOnlyList<TestStep> orderedSteps)
    {
        return new TestCaseDetailDto(
            testCase.Id,
            testCase.ProjectId,
            testCase.ModuleId,
            moduleName,
            modulePath,
            testCase.CaseNumber,
            testCase.CaseKey,
            testCase.Title,
            testCase.Preconditions,
            testCase.Priority,
            testCase.Type,
            testCase.AutomationStatus,
            ParseTags(testCase.Tags),
            testCase.Version,
            Convert.ToBase64String(testCase.RowVersion),
            testCase.CreatedByUserId,
            createdByName,
            testCase.UpdatedByUserId,
            updatedByName,
            testCase.CreatedAt,
            testCase.UpdatedAt,
            orderedSteps.Select(s => new TestStepDto(
                s.Id,
                s.StepNumber,
                s.Action,
                s.TestData,
                s.ExpectedResult)).ToList());
    }

    public static TestRunLinkedWorkItemDto? ToTestRunLinkedWorkItemDto(WorkItem? linkedWorkItem)
    {
        if (linkedWorkItem is null || linkedWorkItem.DeletedAt != null)
        {
            return null;
        }

        return new TestRunLinkedWorkItemDto(
            linkedWorkItem.Id,
            linkedWorkItem.WorkItemKey,
            linkedWorkItem.Type,
            linkedWorkItem.Title,
            linkedWorkItem.Status,
            linkedWorkItem.Priority);
    }

    public static TestRunItemDto ToTestRunItemDto(
        TestRunItem item,
        string? executedByName,
        TestRunLinkedWorkItemDto? linkedWorkItemOverride = null)
    {
        var attachments = item.Attachments
            .OrderBy(a => a.UploadedAt)
            .ThenBy(a => a.Id)
            .Select(a => new TestRunAttachmentDto(
                a.Id,
                a.TestRunItemId,
                a.OriginalFileName,
                a.ContentType,
                a.SizeBytes,
                a.UploadedByUserId,
                a.UploadedByUser.FullName,
                a.UploadedAt))
            .ToList();

        return new TestRunItemDto(
            item.Id,
            item.TestRunId,
            item.TestCaseId,
            item.ModulePathSnapshot,
            item.CaseKeySnapshot,
            item.TitleSnapshot,
            item.PreconditionsSnapshot,
            ParseStepsSnapshotJson(item.StepsJsonSnapshot),
            item.StepsJsonSnapshot,
            item.PrioritySnapshot,
            item.Status,
            item.Comment,
            item.ExecutedByUserId,
            executedByName,
            item.ExecutedAt,
            attachments,
            linkedWorkItemOverride ?? ToTestRunLinkedWorkItemDto(item.LinkedWorkItem));
    }
}
