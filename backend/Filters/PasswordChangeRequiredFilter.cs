using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.EntityFrameworkCore;
using TestCaseMgmt.Api.Data;
using TestCaseMgmt.Api.Security;

namespace TestCaseMgmt.Api.Filters;

/// <summary>
/// Marks endpoints that remain accessible while MustChangePassword is true (e.g. /api/auth/change-password, /api/auth/me).
/// </summary>
[AttributeUsage(AttributeTargets.Class | AttributeTargets.Method)]
public sealed class AllowWhenPasswordChangeRequiredAttribute : Attribute;

/// <summary>
/// Blocks all authenticated endpoints with 403 Forbidden until the user completes a forced password change.
/// </summary>
public sealed class PasswordChangeRequiredFilter(AppDbContext db) : IAsyncAuthorizationFilter
{
    public async Task OnAuthorizationAsync(AuthorizationFilterContext context)
    {
        var endpoint = context.HttpContext.GetEndpoint();
        if (endpoint?.Metadata.GetMetadata<IAllowAnonymous>() is not null)
        {
            return;
        }

        if (endpoint?.Metadata.GetMetadata<AllowWhenPasswordChangeRequiredAttribute>() is not null)
        {
            return;
        }

        if (context.HttpContext.User.Identity?.IsAuthenticated != true)
        {
            return;
        }

        var userId = context.HttpContext.User.GetUserId();
        if (userId is null)
        {
            context.Result = new UnauthorizedResult();
            return;
        }

        var userState = await db.Users
            .AsNoTracking()
            .Where(u => u.Id == userId.Value)
            .Select(u => new { u.IsActive, u.MustChangePassword })
            .FirstOrDefaultAsync(context.HttpContext.RequestAborted);

        if (userState is null || !userState.IsActive)
        {
            context.Result = new UnauthorizedResult();
            return;
        }

        if (userState.MustChangePassword)
        {
            var problem = new ProblemDetails
            {
                Status = StatusCodes.Status403Forbidden,
                Title = "Password change required",
                Detail = "You must change your password before accessing this resource."
            };
            problem.Extensions["code"] = "PASSWORD_CHANGE_REQUIRED";

            context.Result = new ObjectResult(problem)
            {
                StatusCode = StatusCodes.Status403Forbidden
            };
        }
    }
}
