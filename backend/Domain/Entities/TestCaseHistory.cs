namespace TestCaseMgmt.Api.Domain.Entities;

/// <summary>
/// Immutable audit trail entry recording a version snapshot and human-readable summary of a test case change.
/// </summary>
public sealed class TestCaseHistory
{
    public int Id { get; set; }
    public int TestCaseId { get; set; }
    public int Version { get; set; }
    public int ChangedByUserId { get; set; }
    public DateTime ChangedAt { get; set; } = DateTime.UtcNow;
    public string Summary { get; set; } = string.Empty;
    public string SnapshotJson { get; set; } = string.Empty;

    public TestCase TestCase { get; set; } = null!;
    public User ChangedByUser { get; set; } = null!;
}
