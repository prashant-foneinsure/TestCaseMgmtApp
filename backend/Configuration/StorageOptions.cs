namespace TestCaseMgmt.Api.Configuration;

/// <summary>
/// File upload storage settings bound from configuration.
/// </summary>
public sealed class StorageOptions
{
    public const string SectionName = "Storage";

    public string UploadsPath { get; set; } = string.Empty;
    public long MaxFileSizeBytes { get; set; } = 10 * 1024 * 1024;
}
