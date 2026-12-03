namespace TestCaseMgmt.Api.Domain.Entities;

/// <summary>
/// Associates a user with a project and defines their project-level RBAC role.
/// </summary>
public sealed class ProjectMember
{
    public int ProjectId { get; set; }
    public int UserId { get; set; }
    public ProjectRole Role { get; set; }

    public Project Project { get; set; } = null!;
    public User User { get; set; } = null!;
}
