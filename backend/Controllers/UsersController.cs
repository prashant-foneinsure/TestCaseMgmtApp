using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using TestCaseMgmt.Api.Contracts;
using TestCaseMgmt.Api.Data;
using TestCaseMgmt.Api.Domain;
using TestCaseMgmt.Api.Domain.Entities;
using TestCaseMgmt.Api.Security;

namespace TestCaseMgmt.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/users")]
public sealed class UsersController(
    AppDbContext db,
    IPasswordHasher<User> passwordHasher) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<UserDetailDto>>> List(
        [FromQuery] string? search = null,
        [FromQuery] bool? isActive = null,
        [FromQuery] SystemRole? systemRole = null,
        CancellationToken ct = default)
    {
        if (User.GetUserId() is null)
        {
            return Unauthorized();
        }

        if (User.GetSystemRole() != SystemRole.Admin)
        {
            return Forbid();
        }

        var query = db.Users.AsNoTracking();

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLower();
            query = query.Where(u =>
                u.FullName.ToLower().Contains(term) ||
                u.Username.ToLower().Contains(term) ||
                (u.Email != null && u.Email.ToLower().Contains(term)));
        }

        if (isActive.HasValue)
        {
            query = query.Where(u => u.IsActive == isActive.Value);
        }

        if (systemRole.HasValue)
        {
            query = query.Where(u => u.SystemRole == systemRole.Value);
        }

        var users = await query
            .OrderBy(u => u.FullName)
            .ThenBy(u => u.Id)
            .Select(u => new UserDetailDto(
                u.Id,
                u.FullName,
                u.Username,
                u.Email,
                u.SystemRole,
                u.MustChangePassword,
                u.IsActive,
                u.CreatedAt,
                u.ProjectMemberships.Count()))
            .ToListAsync(ct);

        return Ok(users);
    }

    [HttpGet("{id:int}")]
    public async Task<ActionResult<UserDetailDto>> GetById(int id, CancellationToken ct)
    {
        if (User.GetUserId() is null)
        {
            return Unauthorized();
        }

        if (User.GetSystemRole() != SystemRole.Admin)
        {
            return Forbid();
        }

        var user = await db.Users
            .AsNoTracking()
            .Where(u => u.Id == id)
            .Select(u => new UserDetailDto(
                u.Id,
                u.FullName,
                u.Username,
                u.Email,
                u.SystemRole,
                u.MustChangePassword,
                u.IsActive,
                u.CreatedAt,
                u.ProjectMemberships.Count()))
            .FirstOrDefaultAsync(ct);

        return user is null ? NotFound() : Ok(user);
    }

    [HttpPost]
    public async Task<ActionResult<UserDetailDto>> Create(
        [FromBody] CreateUserRequest request,
        CancellationToken ct)
    {
        if (User.GetUserId() is null)
        {
            return Unauthorized();
        }

        if (User.GetSystemRole() != SystemRole.Admin)
        {
            return Forbid();
        }

        var trimmedName = request.FullName.Trim();
        if (string.IsNullOrWhiteSpace(trimmedName))
        {
            return InvalidRequest("Invalid full name", "Full name is required.");
        }

        var normalizedUsername = NormalizeUsername(request.Username);
        if (normalizedUsername is null)
        {
            return InvalidRequest("Invalid username", "Username is required.");
        }

        var normalizedEmail = NormalizeOptionalEmail(request.Email, out var emailError);
        if (emailError is not null)
        {
            return InvalidRequest("Invalid email", emailError);
        }

        var usernameExists = await db.Users
            .AsNoTracking()
            .AnyAsync(u => u.Username.ToLower() == normalizedUsername.ToLower(), ct);
        if (usernameExists)
        {
            return Conflict(DuplicateUsernameProblem(normalizedUsername));
        }

        if (normalizedEmail is not null)
        {
            var emailExists = await db.Users
                .AsNoTracking()
                .AnyAsync(u => u.Email != null && u.Email.ToLower() == normalizedEmail.ToLower(), ct);
            if (emailExists)
            {
                return Conflict(DuplicateEmailProblem(normalizedEmail));
            }
        }

        var user = new User
        {
            FullName = trimmedName,
            Username = normalizedUsername,
            Email = normalizedEmail,
            SystemRole = request.SystemRole,
            MustChangePassword = request.MustChangePassword,
            IsActive = request.IsActive,
            CreatedAt = DateTime.UtcNow
        };
        user.PasswordHash = passwordHasher.HashPassword(user, request.TemporaryPassword);

        db.Users.Add(user);
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException ex) when (SqlExceptionHelper.IsUniqueViolation(ex))
        {
            return Conflict(await ResolveUniqueConflictAsync(normalizedUsername, normalizedEmail, null, ct));
        }

        var dto = new UserDetailDto(
            user.Id,
            user.FullName,
            user.Username,
            user.Email,
            user.SystemRole,
            user.MustChangePassword,
            user.IsActive,
            user.CreatedAt,
            0);

        return CreatedAtAction(nameof(GetById), new { id = user.Id }, dto);
    }

    [HttpPut("{id:int}")]
    public async Task<ActionResult<UserDetailDto>> Update(
        int id,
        [FromBody] UpdateUserRequest request,
        CancellationToken ct)
    {
        var currentUserId = User.GetUserId();
        if (currentUserId is null)
        {
            return Unauthorized();
        }

        if (User.GetSystemRole() != SystemRole.Admin)
        {
            return Forbid();
        }

        var user = await db.Users.FirstOrDefaultAsync(u => u.Id == id, ct);
        if (user is null)
        {
            return NotFound();
        }

        if (id == currentUserId.Value && !request.IsActive)
        {
            return InvalidRequest("Cannot deactivate self", "You cannot deactivate your own active administrator account.");
        }

        if (user.SystemRole == SystemRole.Admin &&
            user.IsActive &&
            (request.SystemRole != SystemRole.Admin || !request.IsActive))
        {
            var otherActiveAdminsExist = await db.Users
                .AsNoTracking()
                .AnyAsync(u => u.Id != id && u.IsActive && u.SystemRole == SystemRole.Admin, ct);

            if (!otherActiveAdminsExist)
            {
                return InvalidRequest(
                    "Last active administrator",
                    "At least one active system administrator account must remain.");
            }
        }

        var trimmedName = request.FullName.Trim();
        if (string.IsNullOrWhiteSpace(trimmedName))
        {
            return InvalidRequest("Invalid full name", "Full name is required.");
        }

        var normalizedUsername = NormalizeUsername(request.Username);
        if (normalizedUsername is null)
        {
            return InvalidRequest("Invalid username", "Username is required.");
        }

        var normalizedEmail = NormalizeOptionalEmail(request.Email, out var emailError);
        if (emailError is not null)
        {
            return InvalidRequest("Invalid email", emailError);
        }

        if (!string.Equals(user.Username, normalizedUsername, StringComparison.OrdinalIgnoreCase))
        {
            var duplicateUsername = await db.Users
                .AsNoTracking()
                .AnyAsync(u => u.Id != id && u.Username.ToLower() == normalizedUsername.ToLower(), ct);
            if (duplicateUsername)
            {
                return Conflict(DuplicateUsernameProblem(normalizedUsername));
            }
            user.Username = normalizedUsername;
        }

        if (!string.Equals(user.Email, normalizedEmail, StringComparison.OrdinalIgnoreCase))
        {
            if (normalizedEmail is not null)
            {
                var duplicateEmail = await db.Users
                    .AsNoTracking()
                    .AnyAsync(u => u.Id != id && u.Email != null && u.Email.ToLower() == normalizedEmail.ToLower(), ct);
                if (duplicateEmail)
                {
                    return Conflict(DuplicateEmailProblem(normalizedEmail));
                }
            }
            user.Email = normalizedEmail;
        }

        user.FullName = trimmedName;
        user.SystemRole = request.SystemRole;
        user.IsActive = request.IsActive;
        if (request.MustChangePassword.HasValue)
        {
            user.MustChangePassword = request.MustChangePassword.Value;
        }

        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException ex) when (SqlExceptionHelper.IsUniqueViolation(ex))
        {
            return Conflict(await ResolveUniqueConflictAsync(normalizedUsername, normalizedEmail, id, ct));
        }

        var projectCount = await db.ProjectMembers
            .AsNoTracking()
            .CountAsync(pm => pm.UserId == user.Id, ct);

        return Ok(new UserDetailDto(
            user.Id,
            user.FullName,
            user.Username,
            user.Email,
            user.SystemRole,
            user.MustChangePassword,
            user.IsActive,
            user.CreatedAt,
            projectCount));
    }

    [HttpPost("{id:int}/reset-password")]
    public async Task<ActionResult<UserDetailDto>> ResetPassword(
        int id,
        [FromBody] ResetUserPasswordRequest request,
        CancellationToken ct)
    {
        if (User.GetUserId() is null)
        {
            return Unauthorized();
        }

        if (User.GetSystemRole() != SystemRole.Admin)
        {
            return Forbid();
        }

        var user = await db.Users.FirstOrDefaultAsync(u => u.Id == id, ct);
        if (user is null)
        {
            return NotFound();
        }

        user.PasswordHash = passwordHasher.HashPassword(user, request.NewTemporaryPassword);
        user.MustChangePassword = request.MustChangePassword;
        await db.SaveChangesAsync(ct);

        var projectCount = await db.ProjectMembers
            .AsNoTracking()
            .CountAsync(pm => pm.UserId == user.Id, ct);

        return Ok(new UserDetailDto(
            user.Id,
            user.FullName,
            user.Username,
            user.Email,
            user.SystemRole,
            user.MustChangePassword,
            user.IsActive,
            user.CreatedAt,
            projectCount));
    }

    private static string? NormalizeUsername(string? username)
    {
        var trimmed = username?.Trim();
        return string.IsNullOrWhiteSpace(trimmed) ? null : trimmed;
    }

    private static string? NormalizeOptionalEmail(string? email, out string? error)
    {
        error = null;
        var trimmed = email?.Trim();
        if (string.IsNullOrWhiteSpace(trimmed))
        {
            return null;
        }

        if (!new EmailAddressAttribute().IsValid(trimmed))
        {
            error = "Email address format is invalid.";
            return null;
        }

        return trimmed;
    }

    private async Task<ProblemDetails> ResolveUniqueConflictAsync(
        string username,
        string? email,
        int? excludingUserId,
        CancellationToken ct)
    {
        var usernameTaken = await db.Users
            .AsNoTracking()
            .AnyAsync(u => (excludingUserId == null || u.Id != excludingUserId) && u.Username.ToLower() == username.ToLower(), ct);
        if (usernameTaken)
        {
            return DuplicateUsernameProblem(username);
        }

        if (email is not null)
        {
            var emailTaken = await db.Users
                .AsNoTracking()
                .AnyAsync(u => (excludingUserId == null || u.Id != excludingUserId) && u.Email != null && u.Email.ToLower() == email.ToLower(), ct);
            if (emailTaken)
            {
                return DuplicateEmailProblem(email);
            }
        }

        return new ProblemDetails
        {
            Status = StatusCodes.Status409Conflict,
            Title = "Duplicate user",
            Detail = "A user with the same username or email already exists."
        };
    }

    private static BadRequestObjectResult InvalidRequest(string title, string detail) =>
        new(new ProblemDetails
        {
            Status = StatusCodes.Status400BadRequest,
            Title = title,
            Detail = detail
        });

    private static ProblemDetails DuplicateUsernameProblem(string username) => new()
    {
        Status = StatusCodes.Status409Conflict,
        Title = "Duplicate username",
        Detail = $"A user with username '{username}' already exists."
    };

    private static ProblemDetails DuplicateEmailProblem(string email) => new()
    {
        Status = StatusCodes.Status409Conflict,
        Title = "Duplicate email address",
        Detail = $"A user with email '{email}' already exists."
    };
}
