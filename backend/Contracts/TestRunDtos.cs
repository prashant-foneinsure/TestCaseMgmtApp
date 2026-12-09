using System.ComponentModel.DataAnnotations;
using TestCaseMgmt.Api.Domain;

namespace TestCaseMgmt.Api.Contracts;

public sealed record CreateTestRunRequest(
    [Required, MaxLength(200)] string Name,
    [MaxLength(2000)] string? Description = null,
    [MaxLength(100)] string? Environment = null,
    IReadOnlyList<int>? ModuleIds = null,
    IReadOnlyList<int>? TestCaseIds = null);

public sealed record UpdateTestRunRequest(
    [Required, MaxLength(200)] string Name,
    [MaxLength(2000)] string? Description,
    [MaxLength(100)] string? Environment,
    TestRunStatus Status);

public sealed record UpdateTestRunItemResultRequest(
    TestRunItemStatus Status,
    [MaxLength(4000)] string? Comment = null);

public sealed record TestRunMetricsDto(
    int Total,
    int Passed,
    int Failed,
    int Blocked,
    int Skipped,
    int Untested,
    double PassRate);

public sealed record TestRunSummaryDto(
    int Id,
    int ProjectId,
    string Name,
    string? Description,
    string? Environment,
    TestRunStatus Status,
    int CreatedByUserId,
    string CreatedByName,
    DateTime CreatedAt,
    DateTime? CompletedAt,
    int Total,
    int Passed,
    int Failed,
    int Blocked,
    int Skipped,
    int Untested,
    double PassRate);

public sealed record TestRunStepSnapshotDto(
    int StepNumber,
    string Action,
    string? TestData,
    string ExpectedResult);

public sealed record TestRunAttachmentDto(
    int Id,
    int TestRunItemId,
    string OriginalFileName,
    string ContentType,
    long SizeBytes,
    int UploadedByUserId,
    string UploadedByName,
    DateTime UploadedAt);

public sealed record TestRunLinkedWorkItemDto(
    int Id,
    string WorkItemKey,
    WorkItemType Type,
    string Title,
    WorkItemStatus Status,
    WorkItemPriority Priority);

public sealed record BugSuggestionDto(
    int Id,
    string WorkItemKey,
    string Title,
    WorkItemStatus Status,
    WorkItemPriority Priority,
    int? AssigneeUserId,
    string? AssigneeName,
    int LinkedFailureCount,
    bool IsLinkedToTestCase,
    DateTime CreatedAt,
    DateTime UpdatedAt);

public sealed record CreateBugFromTestRunItemRequest(
    [MaxLength(300)] string? Title = null,
    [MaxLength(20000)] string? Description = null,
    WorkItemPriority? Priority = null,
    int? AssigneeUserId = null,
    int? ParentId = null,
    bool LinkToTestCase = true);

public sealed record LinkTestRunItemBugRequest(
    [Range(1, int.MaxValue)] int WorkItemId);

public sealed record TestRunItemDto(
    int Id,
    int TestRunId,
    int? TestCaseId,
    string ModulePathSnapshot,
    string CaseKeySnapshot,
    string TitleSnapshot,
    string? PreconditionsSnapshot,
    IReadOnlyList<TestRunStepSnapshotDto> Steps,
    string StepsJsonSnapshot,
    TestCasePriority PrioritySnapshot,
    TestRunItemStatus Status,
    string? Comment,
    int? ExecutedByUserId,
    string? ExecutedByName,
    DateTime? ExecutedAt,
    IReadOnlyList<TestRunAttachmentDto> Attachments,
    TestRunLinkedWorkItemDto? LinkedWorkItem);

public sealed record TestRunDetailDto(
    int Id,
    int ProjectId,
    string Name,
    string? Description,
    string? Environment,
    TestRunStatus Status,
    int CreatedByUserId,
    string CreatedByName,
    DateTime CreatedAt,
    DateTime? CompletedAt,
    TestRunMetricsDto Metrics,
    IReadOnlyList<TestRunItemDto> Items);
