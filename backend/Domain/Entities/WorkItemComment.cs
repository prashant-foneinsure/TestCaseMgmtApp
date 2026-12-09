namespace TestCaseMgmt.Api.Domain.Entities;

/// <summary>
/// Discussion comment attached to a work item with soft-delete support.
/// </summary>
public sealed class WorkItemComment
{
    public int Id { get; set; }
    public int WorkItemId { get; set; }
    public int AuthorUserId { get; set; }
    public string Body { get; set; } = string.Empty;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? DeletedAt { get; set; }

    public WorkItem WorkItem { get; set; } = null!;
    public User AuthorUser { get; set; } = null!;
}
