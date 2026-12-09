namespace TestCaseMgmt.Api.Domain.Entities;

/// <summary>
/// Field-level audit trail entry recording who created, updated, or transitioned a work item.
/// </summary>
public sealed class WorkItemHistory
{
    public int Id { get; set; }
    public int WorkItemId { get; set; }
    public int ChangedByUserId { get; set; }
    public DateTime ChangedAt { get; set; } = DateTime.UtcNow;
    public string FieldName { get; set; } = string.Empty;
    public string? OldValue { get; set; }
    public string? NewValue { get; set; }
    public string Summary { get; set; } = string.Empty;

    public WorkItem WorkItem { get; set; } = null!;
    public User ChangedByUser { get; set; } = null!;
}
