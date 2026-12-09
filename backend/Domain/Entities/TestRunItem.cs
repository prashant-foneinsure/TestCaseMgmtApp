namespace TestCaseMgmt.Api.Domain.Entities;

/// <summary>
/// Frozen test case snapshot and execution result belonging to a test run.
/// </summary>
public sealed class TestRunItem
{
    public int Id { get; set; }
    public int TestRunId { get; set; }
    public int? TestCaseId { get; set; }
    public string ModulePathSnapshot { get; set; } = string.Empty;
    public string CaseKeySnapshot { get; set; } = string.Empty;
    public string TitleSnapshot { get; set; } = string.Empty;
    public string? PreconditionsSnapshot { get; set; }
    public string StepsJsonSnapshot { get; set; } = "[]";
    public TestCasePriority PrioritySnapshot { get; set; } = TestCasePriority.Medium;
    public TestRunItemStatus Status { get; set; } = TestRunItemStatus.Untested;
    public string? Comment { get; set; }
    public int? ExecutedByUserId { get; set; }
    public DateTime? ExecutedAt { get; set; }
    public int? LinkedWorkItemId { get; set; }

    public TestRun TestRun { get; set; } = null!;
    public TestCase? TestCase { get; set; }
    public User? ExecutedByUser { get; set; }
    public WorkItem? LinkedWorkItem { get; set; }
    public ICollection<TestRunAttachment> Attachments { get; set; } = [];
}
