using System.ComponentModel.DataAnnotations;
using TestCaseMgmt.Api.Domain;

namespace TestCaseMgmt.Api.Contracts;

public sealed record ProjectDto(
    int Id,
    string Code,
    string Name,
    string? Description,
    int NextCaseNumber,
    bool IsArchived,
    DateTime CreatedAt,
    ProjectRole EffectiveRole);

public sealed record CreateProjectRequest(
    [Required, MinLength(2), MaxLength(10)] string Code,
    [Required, MaxLength(200)] string Name,
    [MaxLength(1000)] string? Description);

public sealed record UpdateProjectRequest(
    [MinLength(2), MaxLength(10)] string? Code,
    [Required, MaxLength(200)] string Name,
    [MaxLength(1000)] string? Description,
    bool IsArchived);
