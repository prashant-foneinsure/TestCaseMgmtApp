using System.ComponentModel.DataAnnotations;

namespace TestCaseMgmt.Api.Contracts;

public sealed class ModuleTreeNodeDto
{
    public int Id { get; init; }
    public int ProjectId { get; init; }
    public int? ParentId { get; init; }
    public string Name { get; init; } = string.Empty;
    public string? Description { get; init; }
    public int SortOrder { get; init; }
    public int DirectCaseCount { get; set; }
    public int CaseCount { get; set; }
    public DateTime CreatedAt { get; init; }
    public List<ModuleTreeNodeDto> Children { get; } = [];
}

public sealed record ModuleDto(
    int Id,
    int ProjectId,
    int? ParentId,
    string Name,
    string? Description,
    int SortOrder,
    int DirectCaseCount,
    int CaseCount,
    DateTime CreatedAt);

public sealed record CreateModuleRequest(
    int? ParentId,
    [Required, MaxLength(200)] string Name,
    [MaxLength(1000)] string? Description,
    int? SortOrder);

public sealed record UpdateModuleRequest(
    [Required, MaxLength(200)] string Name,
    [MaxLength(1000)] string? Description,
    int SortOrder);

public sealed record MoveModuleRequest(
    int? NewParentId,
    int? SortOrder);

public sealed record DeleteModuleResponse(
    int DeletedCount,
    DateTime DeletedAt,
    int DeletedCasesCount = 0);
