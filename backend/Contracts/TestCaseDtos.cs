using System.ComponentModel.DataAnnotations;
using TestCaseMgmt.Api.Domain;

namespace TestCaseMgmt.Api.Contracts;

public sealed record TestStepRequest(
    [Required, MaxLength(2000)] string Action,
    [MaxLength(2000)] string? TestData,
    [Required, MaxLength(2000)] string ExpectedResult);

public sealed record TestStepDto(
    int Id,
    int StepNumber,
    string Action,
    string? TestData,
    string ExpectedResult);

public sealed record TestCaseSummaryDto(
    int Id,
    int ProjectId,
    int ModuleId,
    string ModuleName,
    string ModulePath,
    int CaseNumber,
    string CaseKey,
    string Title,
    TestCasePriority Priority,
    TestCaseType Type,
    AutomationStatus AutomationStatus,
    IReadOnlyList<string> Tags,
    int StepCount,
    int Version,
    string RowVersion,
    int CreatedByUserId,
    int UpdatedByUserId,
    DateTime CreatedAt,
    DateTime UpdatedAt);

public sealed record TestCaseDetailDto(
    int Id,
    int ProjectId,
    int ModuleId,
    string ModuleName,
    string ModulePath,
    int CaseNumber,
    string CaseKey,
    string Title,
    string? Preconditions,
    TestCasePriority Priority,
    TestCaseType Type,
    AutomationStatus AutomationStatus,
    IReadOnlyList<string> Tags,
    int Version,
    string RowVersion,
    int CreatedByUserId,
    string CreatedByName,
    int UpdatedByUserId,
    string UpdatedByName,
    DateTime CreatedAt,
    DateTime UpdatedAt,
    IReadOnlyList<TestStepDto> Steps);

public sealed record CreateTestCaseRequest(
    int ModuleId,
    [Required, MaxLength(300)] string Title,
    [MaxLength(4000)] string? Preconditions = null,
    TestCasePriority? Priority = null,
    TestCaseType? Type = null,
    AutomationStatus? AutomationStatus = null,
    IReadOnlyList<string>? Tags = null,
    IReadOnlyList<TestStepRequest>? Steps = null);

public sealed record UpdateTestCaseRequest(
    int ModuleId,
    [Required, MaxLength(300)] string Title,
    [MaxLength(4000)] string? Preconditions,
    TestCasePriority Priority,
    TestCaseType Type,
    AutomationStatus AutomationStatus,
    IReadOnlyList<string>? Tags,
    IReadOnlyList<TestStepRequest>? Steps,
    [Required] string RowVersion);

public sealed record CloneTestCaseRequest(
    int? TargetModuleId = null,
    [MaxLength(300)] string? Title = null);

public sealed record BulkMoveTestCasesRequest(
    [Required] IReadOnlyList<int> TestCaseIds,
    int TargetModuleId);

public sealed record BulkMoveTestCasesResponse(
    int MovedCount,
    int TargetModuleId);

public sealed record TestCaseHistoryDto(
    int Id,
    int Version,
    int ChangedByUserId,
    string ChangedByName,
    DateTime ChangedAt,
    string Summary,
    string SnapshotJson);
