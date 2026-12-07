using TestCaseMgmt.Api.Domain;

namespace TestCaseMgmt.Api.Contracts;

public sealed record DeletedProjectDto(
    int Id,
    string Code,
    string Name,
    string? Description,
    DateTime DeletedAt,
    DateTime CreatedAt);

public sealed record DeletedModuleDto(
    int Id,
    int ProjectId,
    int? ParentId,
    string? ParentName,
    bool ParentIsDeleted,
    string Name,
    string? Description,
    DateTime DeletedAt,
    int CascadeDescendantCount,
    int CascadeTestCaseCount);

public sealed record DeletedTestCaseDto(
    int Id,
    int ProjectId,
    int ModuleId,
    string ModuleName,
    bool ModuleIsDeleted,
    bool DeletedWithModule,
    int CaseNumber,
    string CaseKey,
    string Title,
    TestCasePriority Priority,
    TestCaseType Type,
    DateTime DeletedAt,
    int UpdatedByUserId,
    string UpdatedByName);

public sealed record DeletedTestRunDto(
    int Id,
    int ProjectId,
    string Name,
    string? Environment,
    TestRunStatus Status,
    int CreatedByUserId,
    string CreatedByName,
    DateTime CreatedAt,
    DateTime DeletedAt,
    int ItemCount);

public sealed record ProjectTrashDto(
    IReadOnlyList<DeletedModuleDto> Modules,
    IReadOnlyList<DeletedTestCaseDto> TestCases,
    IReadOnlyList<DeletedTestRunDto> TestRuns);

public sealed record RestoreModuleRequest(
    int? TargetParentId = null,
    bool MoveToRoot = false);

public sealed record RestoreModuleResponse(
    int RestoredModuleId,
    string RestoredName,
    int? RestoredParentId,
    int RestoredModulesCount,
    int RestoredTestCasesCount);

public sealed record RestoreTestCaseRequest(
    int? TargetModuleId = null);

public sealed record RestoreTestCaseResponse(
    int Id,
    string CaseKey,
    int ModuleId,
    string Title);

public sealed record RestoreTestRunResponse(
    int Id,
    string Name,
    TestRunStatus Status);
