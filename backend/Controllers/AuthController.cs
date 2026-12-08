using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using TestCaseMgmt.Api.Contracts;
using TestCaseMgmt.Api.Data;
using TestCaseMgmt.Api.Domain.Entities;
using TestCaseMgmt.Api.Filters;
using TestCaseMgmt.Api.Security;
using TestCaseMgmt.Api.Services;

namespace TestCaseMgmt.Api.Controllers;

[ApiController]
[Route("api/auth")]
public sealed class AuthController(
    AppDbContext db,
    IPasswordHasher<User> passwordHasher,
    JwtTokenService tokenService) : ControllerBase
{
    [HttpPost("login")]
    [AllowAnonymous]
    public async Task<ActionResult<AuthResponse>> Login([FromBody] LoginRequest request, CancellationToken ct)
    {
        var normalizedUsername = request.Username.Trim();

        var user = await db.Users
            .FirstOrDefaultAsync(u => u.Username.ToLower() == normalizedUsername.ToLower(), ct);

        if (user is null || !user.IsActive)
        {
            return Unauthorized(new ProblemDetails
            {
                Status = StatusCodes.Status401Unauthorized,
                Title = "Invalid credentials",
                Detail = "Invalid username or password."
            });
        }

        var verification = passwordHasher.VerifyHashedPassword(user, user.PasswordHash, request.Password);
        if (verification == PasswordVerificationResult.Failed)
        {
            return Unauthorized(new ProblemDetails
            {
                Status = StatusCodes.Status401Unauthorized,
                Title = "Invalid credentials",
                Detail = "Invalid username or password."
            });
        }

        if (verification == PasswordVerificationResult.SuccessRehashNeeded)
        {
            user.PasswordHash = passwordHasher.HashPassword(user, request.Password);
            await db.SaveChangesAsync(ct);
        }

        return Ok(BuildAuthResponse(user));
    }

    [HttpPost("change-password")]
    [Authorize]
    [AllowWhenPasswordChangeRequired]
    public async Task<ActionResult<AuthResponse>> ChangePassword(
        [FromBody] ChangePasswordRequest request,
        CancellationToken ct)
    {
        var userId = User.GetUserId();
        if (userId is null)
        {
            return Unauthorized();
        }

        var user = await db.Users.FirstOrDefaultAsync(u => u.Id == userId.Value, ct);
        if (user is null || !user.IsActive)
        {
            return Unauthorized();
        }

        var currentCheck = passwordHasher.VerifyHashedPassword(user, user.PasswordHash, request.CurrentPassword);
        if (currentCheck == PasswordVerificationResult.Failed)
        {
            return BadRequest(new ProblemDetails
            {
                Status = StatusCodes.Status400BadRequest,
                Title = "Invalid current password",
                Detail = "The current password provided is incorrect."
            });
        }

        if (string.Equals(request.CurrentPassword, request.NewPassword, StringComparison.Ordinal))
        {
            return BadRequest(new ProblemDetails
            {
                Status = StatusCodes.Status400BadRequest,
                Title = "Invalid new password",
                Detail = "New password must be different from the current password."
            });
        }

        user.PasswordHash = passwordHasher.HashPassword(user, request.NewPassword);
        user.MustChangePassword = false;
        await db.SaveChangesAsync(ct);

        return Ok(BuildAuthResponse(user));
    }

    [HttpGet("me")]
    [Authorize]
    [AllowWhenPasswordChangeRequired]
    public async Task<ActionResult<UserSummaryDto>> Me(CancellationToken ct)
    {
        var userId = User.GetUserId();
        if (userId is null)
        {
            return Unauthorized();
        }

        var user = await db.Users
            .AsNoTracking()
            .Where(u => u.Id == userId.Value && u.IsActive)
            .Select(u => new UserSummaryDto(
                u.Id,
                u.FullName,
                u.Username,
                u.Email,
                u.SystemRole,
                u.MustChangePassword,
                u.IsActive))
            .FirstOrDefaultAsync(ct);

        return user is null ? Unauthorized() : Ok(user);
    }

    private AuthResponse BuildAuthResponse(User user)
    {
        var (token, expiresAt) = tokenService.CreateToken(user);
        return new AuthResponse(
            token,
            expiresAt,
            user.MustChangePassword,
            new UserSummaryDto(
                user.Id,
                user.FullName,
                user.Username,
                user.Email,
                user.SystemRole,
                user.MustChangePassword,
                user.IsActive));
    }
}
