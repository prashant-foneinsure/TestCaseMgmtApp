using System.ComponentModel.DataAnnotations;
using TestCaseMgmt.Api.Domain;

namespace TestCaseMgmt.Api.Contracts;

public sealed record LinkedTestCaseDto(
    int TestCaseId,
    string CaseKey,
    string Title,
    int ModuleId,
    string ModulePath,
    TestCasePriority Priority,
    TestCaseType Type,
    AutomationStatus AutomationStatus,
    TestRunItemStatus LatestRunStatus,
    int? LatestRunId,
    DateTime? LatestExecutedAt);

public sealed record LinkWorkItemTestCasesRequest(
    [Required] IReadOnlyList<int> TestCaseIds);

public sealed record LinkedWorkItemDto(
    int WorkItemId,
    string WorkItemKey,
    WorkItemType Type,
    string Title,
    WorkItemStatus Status,
    WorkItemPriority Priority);

public sealed class RequirementTreeNodeDto
{
    public int Id { get; init; }
    public int? ParentId { get; init; }
    public string WorkItemKey { get; init; } = string.Empty;
    public WorkItemType Type { get; init; }
    public string Title { get; init; } = string.Empty;
    public WorkItemStatus Status { get; init; }
    public WorkItemPriority Priority { get; init; }
    public string? AssigneeName { get; init; }
    public bool HasAcceptanceCriteria { get; init; }
    public int LinkedTestCaseCount { get; set; }
    public int PassedCount { get; set; }
    public int FailedCount { get; set; }
    public int BlockedCount { get; set; }
    public int SkippedCount { get; set; }
    public int UntestedCount { get; set; }
    public CoverageStatus CoverageStatus { get; set; }
    public int ChildCount { get; set; }
    public List<RequirementTreeNodeDto> Children { get; } = [];
}

public sealed record RequirementEpicSummaryDto(
    int Id,
    string WorkItemKey,
    string Title,
    WorkItemStatus Status);

public sealed record RequirementsCoverageSummaryDto(
    int TotalRequirements,
    int CoveredCount,
    int UncoveredCount,
    double CoveragePercent,
    int PassingCount,
    int FailingCount,
    int BlockedCount,
    int PartialCount);

public sealed record RequirementCoverageItemDto(
    int Id,
    string WorkItemKey,
    WorkItemType Type,
    string Title,
    WorkItemStatus Status,
    WorkItemPriority Priority,
    int? AssigneeUserId,
    string? AssigneeName,
    bool HasAcceptanceCriteria,
    int? ParentId,
    RequirementEpicSummaryDto? Epic,
    CoverageStatus CoverageStatus,
    int LinkedTestCaseCount,
    int PassedCount,
    int FailedCount,
    int BlockedCount,
    int SkippedCount,
    int UntestedCount,
    IReadOnlyList<LinkedTestCaseDto> LinkedTestCases);

public sealed record RequirementsCoverageResponseDto(
    RequirementsCoverageSummaryDto Summary,
    IReadOnlyList<RequirementCoverageItemDto> Items);
