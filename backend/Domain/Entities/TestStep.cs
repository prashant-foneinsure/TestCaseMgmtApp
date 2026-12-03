namespace TestCaseMgmt.Api.Domain.Entities;

/// <summary>
/// Ordered action/data/expected-result step belonging to a test case.
/// </summary>
public sealed class TestStep
{
    public int Id { get; set; }
    public int TestCaseId { get; set; }
    public int StepNumber { get; set; }
    public string Action { get; set; } = string.Empty;
    public string? TestData { get; set; }
    public string ExpectedResult { get; set; } = string.Empty;

    public TestCase TestCase { get; set; } = null!;
}
