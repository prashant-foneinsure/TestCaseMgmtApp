namespace TestCaseMgmt.Api.Domain.Entities;

/// <summary>
/// Isolated test case management project with sequential case numbering and soft-delete support.
/// </summary>
public sealed class Project
{
    public int Id { get; set; }
    public string Code { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string? Description { get; set; }
    public int NextCaseNumber { get; set; } = 1;
    public int NextWorkItemNumber { get; set; } = 1;
    public bool IsArchived { get; set; }
    public DateTime? DeletedAt { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public ICollection<ProjectMember> Members { get; set; } = [];
    public ICollection<Module> Modules { get; set; } = [];
    public ICollection<TestCase> TestCases { get; set; } = [];
    public ICollection<TestRun> TestRuns { get; set; } = [];
    public ICollection<WorkItem> WorkItems { get; set; } = [];
}
