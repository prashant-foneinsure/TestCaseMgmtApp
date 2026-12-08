namespace TestCaseMgmt.Api.Domain.Entities;

/// <summary>
/// Application user account with authentication and system-level role metadata.
/// </summary>
public sealed class User
{
    public int Id { get; set; }
    public string FullName { get; set; } = string.Empty;
    public string Username { get; set; } = string.Empty;
    public string? Email { get; set; }
    public string PasswordHash { get; set; } = string.Empty;
    public SystemRole SystemRole { get; set; } = SystemRole.User;
    public bool MustChangePassword { get; set; }
    public bool IsActive { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public ICollection<ProjectMember> ProjectMemberships { get; set; } = [];
}
