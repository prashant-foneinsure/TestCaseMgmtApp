namespace TestCaseMgmt.Api.Domain.Entities;

/// <summary>
/// Screenshot evidence attachment uploaded for a test run item.
/// </summary>
public sealed class TestRunAttachment
{
    public int Id { get; set; }
    public int TestRunItemId { get; set; }
    public string OriginalFileName { get; set; } = string.Empty;
    public string StoredFileName { get; set; } = string.Empty;
    public string ContentType { get; set; } = string.Empty;
    public long SizeBytes { get; set; }
    public int UploadedByUserId { get; set; }
    public DateTime UploadedAt { get; set; } = DateTime.UtcNow;

    public TestRunItem TestRunItem { get; set; } = null!;
    public User UploadedByUser { get; set; } = null!;
}
