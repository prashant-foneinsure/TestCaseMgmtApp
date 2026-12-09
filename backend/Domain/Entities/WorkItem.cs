using System.ComponentModel.DataAnnotations;

namespace TestCaseMgmt.Api.Domain.Entities;

/// <summary>
/// Unified work item entity (Epic, Requirement, Story, Task, Bug) with hierarchical nesting and optimistic concurrency.
/// </summary>
public sealed class WorkItem
{
    public int Id { get; set; }
    public int ProjectId { get; set; }
    public int WorkItemNumber { get; set; }
    public string WorkItemKey { get; set; } = string.Empty;
    public WorkItemType Type { get; set; }
    public int? ParentId { get; set; }
    public string Title { get; set; } = string.Empty;
    public string? Description { get; set; }
    public string? AcceptanceCriteria { get; set; }
    public WorkItemStatus Status { get; set; } = WorkItemStatus.Backlog;
    public WorkItemPriority Priority { get; set; } = WorkItemPriority.Medium;
    public int? AssigneeUserId { get; set; }
    public int CreatedByUserId { get; set; }
    public int UpdatedByUserId { get; set; }

    [Timestamp]
    public byte[] RowVersion { get; set; } = [];

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? DeletedAt { get; set; }

    public Project Project { get; set; } = null!;
    public WorkItem? Parent { get; set; }
    public ICollection<WorkItem> Children { get; set; } = [];
    public User? AssigneeUser { get; set; }
    public User CreatedByUser { get; set; } = null!;
    public User UpdatedByUser { get; set; } = null!;
    public ICollection<WorkItemHistory> History { get; set; } = [];
    public ICollection<WorkItemComment> Comments { get; set; } = [];
    public ICollection<WorkItemTestCase> TestCaseLinks { get; set; } = [];
    public ICollection<TestRunItem> LinkedRunItems { get; set; } = [];
}
