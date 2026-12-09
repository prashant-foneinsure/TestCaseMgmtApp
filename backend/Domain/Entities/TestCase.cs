using System.ComponentModel.DataAnnotations;

namespace TestCaseMgmt.Api.Domain.Entities;

/// <summary>
/// Versioned test case specification belonging to a project and module with optimistic concurrency.
/// </summary>
public sealed class TestCase
{
    public int Id { get; set; }
    public int ProjectId { get; set; }
    public int ModuleId { get; set; }
    public int CaseNumber { get; set; }
    public string CaseKey { get; set; } = string.Empty;
    public string Title { get; set; } = string.Empty;
    public string? Preconditions { get; set; }
    public TestCasePriority Priority { get; set; } = TestCasePriority.Medium;
    public TestCaseType Type { get; set; } = TestCaseType.Functional;
    public AutomationStatus AutomationStatus { get; set; } = AutomationStatus.Manual;
    public string? Tags { get; set; }
    public int Version { get; set; } = 1;

    [Timestamp]
    public byte[] RowVersion { get; set; } = [];

    public int CreatedByUserId { get; set; }
    public int UpdatedByUserId { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? DeletedAt { get; set; }

    public Project Project { get; set; } = null!;
    public Module Module { get; set; } = null!;
    public User CreatedByUser { get; set; } = null!;
    public User UpdatedByUser { get; set; } = null!;
    public ICollection<TestStep> Steps { get; set; } = [];
    public ICollection<TestCaseHistory> History { get; set; } = [];
    public ICollection<WorkItemTestCase> WorkItemLinks { get; set; } = [];
}
