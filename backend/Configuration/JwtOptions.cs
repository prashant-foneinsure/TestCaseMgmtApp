namespace TestCaseMgmt.Api.Configuration;

/// <summary>
/// JWT Bearer token signing and validation settings bound from configuration.
/// </summary>
public sealed class JwtOptions
{
    public const string SectionName = "Jwt";

    public string Issuer { get; set; } = "TestCaseMgmt.Api";
    public string Audience { get; set; } = "TestCaseMgmt.Client";
    public string SecretKey { get; set; } = string.Empty;
    public int ExpiryMinutes { get; set; } = 480;
}
