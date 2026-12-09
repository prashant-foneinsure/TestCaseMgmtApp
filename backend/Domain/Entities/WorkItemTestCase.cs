namespace TestCaseMgmt.Api.Domain.Entities;

/// <summary>
/// Strict many-to-many traceability link between a work item and a test case.
/// </summary>
public sealed class WorkItemTestCase
{
    public int WorkItemId { get; set; }
    public int TestCaseId { get; set; }
    public int CreatedByUserId { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public WorkItem WorkItem { get; set; } = null!;
    public TestCase TestCase { get; set; } = null!;
    public User CreatedByUser { get; set; } = null!;
}
