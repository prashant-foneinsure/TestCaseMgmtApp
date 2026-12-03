namespace TestCaseMgmt.Api.Domain.Entities;

/// <summary>
/// Self-referencing hierarchical module folder within a project supporting infinite nesting.
/// </summary>
public sealed class Module
{
    public int Id { get; set; }
    public int ProjectId { get; set; }
    public int? ParentId { get; set; }
    public string Name { get; set; } = string.Empty;
    public string? Description { get; set; }
    public int SortOrder { get; set; }
    public DateTime? DeletedAt { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public Project Project { get; set; } = null!;
    public Module? Parent { get; set; }
    public ICollection<Module> Children { get; set; } = [];
    public ICollection<TestCase> TestCases { get; set; } = [];
}
