using System.ComponentModel.DataAnnotations;
using TestCaseMgmt.Api.Domain;

namespace TestCaseMgmt.Api.Contracts;

public sealed record UserDetailDto(
    int Id,
    string FullName,
    string Username,
    string? Email,
    SystemRole SystemRole,
    bool MustChangePassword,
    bool IsActive,
    DateTime CreatedAt,
    int ProjectCount);

public sealed record CreateUserRequest(
    [Required, MaxLength(150)] string FullName,
    [Required, MaxLength(100)] string Username,
    [MaxLength(256)] string? Email,
    [Required, MinLength(8), MaxLength(128)] string TemporaryPassword,
    SystemRole SystemRole = SystemRole.User,
    bool MustChangePassword = true,
    bool IsActive = true);

public sealed record UpdateUserRequest(
    [Required, MaxLength(150)] string FullName,
    [Required, MaxLength(100)] string Username,
    [MaxLength(256)] string? Email,
    SystemRole SystemRole,
    bool IsActive,
    bool? MustChangePassword = null);

public sealed record ResetUserPasswordRequest(
    [Required, MinLength(8), MaxLength(128)] string NewTemporaryPassword,
    bool MustChangePassword = true);

public sealed record ProjectMemberDto(
    int UserId,
    string FullName,
    string Username,
    string? Email,
    SystemRole SystemRole,
    bool IsActive,
    ProjectRole Role);

public sealed record UserLookupDto(
    int Id,
    string FullName,
    string Username,
    string? Email);

public sealed record AddProjectMemberRequest(
    int? UserId = null,
    [MaxLength(100)] string? Username = null,
    [MaxLength(256)] string? Email = null,
    ProjectRole Role = ProjectRole.Tester);

public sealed record UpdateProjectMemberRoleRequest(
    ProjectRole Role);
