namespace TestCaseMgmt.Api.Domain.Entities;

/// <summary>
/// Test execution run scoped to a project with soft-delete support.
/// </summary>
public sealed class TestRun
{
    public int Id { get; set; }
    public int ProjectId { get; set; }
    public string Name { get; set; } = string.Empty;
    public string? Description { get; set; }
    public string? Environment { get; set; }
    public TestRunStatus Status { get; set; } = TestRunStatus.InProgress;
    public int CreatedByUserId { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? CompletedAt { get; set; }
    public DateTime? DeletedAt { get; set; }

    public Project Project { get; set; } = null!;
    public User CreatedByUser { get; set; } = null!;
    public ICollection<TestRunItem> Items { get; set; } = [];
}
