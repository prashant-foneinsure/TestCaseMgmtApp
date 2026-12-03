using System.Security.Claims;
using System.IdentityModel.Tokens.Jwt;
using TestCaseMgmt.Api.Domain;

namespace TestCaseMgmt.Api.Security;

/// <summary>
/// Helpers for reading authenticated user claims consistently.
/// </summary>
public static class ClaimsPrincipalExtensions
{
    public static int? GetUserId(this ClaimsPrincipal principal)
    {
        var raw = principal.FindFirstValue(JwtRegisteredClaimNames.Sub)
            ?? principal.FindFirstValue(ClaimTypes.NameIdentifier);

        return int.TryParse(raw, out var id) ? id : null;
    }

    public static SystemRole GetSystemRole(this ClaimsPrincipal principal)
    {
        var raw = principal.FindFirstValue(ClaimTypes.Role)
            ?? principal.FindFirstValue("role");

        return Enum.TryParse<SystemRole>(raw, ignoreCase: true, out var role)
            ? role
            : SystemRole.User;
    }
}
