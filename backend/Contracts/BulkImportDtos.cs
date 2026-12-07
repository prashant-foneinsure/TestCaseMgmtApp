using System.ComponentModel.DataAnnotations;
using TestCaseMgmt.Api.Domain;

namespace TestCaseMgmt.Api.Contracts;

public sealed record BulkTestCaseItemRequest(
    int? ModuleId,
    string? ModulePath,
    [Required, MaxLength(300)] string Title,
    [MaxLength(4000)] string? Preconditions = null,
    TestCasePriority? Priority = null,
    TestCaseType? Type = null,
    AutomationStatus? AutomationStatus = null,
    IReadOnlyList<string>? Tags = null,
    IReadOnlyList<TestStepRequest>? Steps = null);

public sealed record BulkCreateTestCasesRequest(
    [Required] IReadOnlyList<BulkTestCaseItemRequest> Items,
    int? DefaultModuleId = null,
    bool CreateMissingModules = true,
    bool DryRun = false);

public sealed record BulkImportRowErrorDto(
    int RowNumber,
    string? Field,
    string Message);

public sealed record BulkCreatedModuleDto(
    int Id,
    int? ParentId,
    string Name,
    string Path);

public sealed record BulkCreateTestCasesResponse(
    bool DryRun,
    bool IsValid,
    int TotalRows,
    int ValidRows,
    int CreatedCount,
    int ModulesToCreateCount,
    int ModulesCreatedCount,
    IReadOnlyList<BulkCreatedModuleDto> Modules,
    IReadOnlyList<TestCaseSummaryDto> CreatedCases,
    IReadOnlyList<BulkImportRowErrorDto> Errors);
