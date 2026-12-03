using System.ComponentModel.DataAnnotations;
using TestCaseMgmt.Api.Domain;

namespace TestCaseMgmt.Api.Contracts;

public sealed record LoginRequest(
    [Required, EmailAddress] string Email,
    [Required] string Password);

public sealed record ChangePasswordRequest(
    [Required] string CurrentPassword,
    [Required, MinLength(8), MaxLength(128)] string NewPassword);

public sealed record UserSummaryDto(
    int Id,
    string FullName,
    string Email,
    SystemRole SystemRole,
    bool MustChangePassword,
    bool IsActive);

public sealed record AuthResponse(
    string Token,
    DateTime ExpiresAt,
    bool MustChangePassword,
    UserSummaryDto User);
