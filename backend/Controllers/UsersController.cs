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
            var term = search.Trim().ToLowerInvariant();
            query = query.Where(u =>
                u.FullName.ToLower().Contains(term) ||
                u.Email.ToLower().Contains(term));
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

        var normalizedEmail = request.Email.Trim().ToLowerInvariant();
        if (string.IsNullOrWhiteSpace(normalizedEmail))
        {
            return InvalidRequest("Invalid email", "Email address is required.");
        }

        var emailExists = await db.Users
            .AsNoTracking()
            .AnyAsync(u => u.Email.ToLower() == normalizedEmail, ct);

        if (emailExists)
        {
            return Conflict(DuplicateEmailProblem(normalizedEmail));
        }

        var user = new User
        {
            FullName = trimmedName,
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
            return Conflict(DuplicateEmailProblem(normalizedEmail));
        }

        var dto = new UserDetailDto(
            user.Id,
            user.FullName,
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

        var normalizedEmail = request.Email.Trim().ToLowerInvariant();
        if (!string.Equals(user.Email, normalizedEmail, StringComparison.OrdinalIgnoreCase))
        {
            var duplicate = await db.Users
                .AsNoTracking()
                .AnyAsync(u => u.Id != id && u.Email.ToLower() == normalizedEmail, ct);

            if (duplicate)
            {
                return Conflict(DuplicateEmailProblem(normalizedEmail));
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
            return Conflict(DuplicateEmailProblem(normalizedEmail));
        }

        var projectCount = await db.ProjectMembers
            .AsNoTracking()
            .CountAsync(pm => pm.UserId == user.Id, ct);

        return Ok(new UserDetailDto(
            user.Id,
            user.FullName,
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
            user.Email,
            user.SystemRole,
            user.MustChangePassword,
            user.IsActive,
            user.CreatedAt,
            projectCount));
    }

    private static BadRequestObjectResult InvalidRequest(string title, string detail) =>
        new(new ProblemDetails
        {
            Status = StatusCodes.Status400BadRequest,
            Title = title,
            Detail = detail
        });

    private static ProblemDetails DuplicateEmailProblem(string email) => new()
    {
        Status = StatusCodes.Status409Conflict,
        Title = "Duplicate email address",
        Detail = $"A user with email '{email}' already exists."
    };
}
