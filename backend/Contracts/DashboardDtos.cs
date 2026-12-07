namespace TestCaseMgmt.Api.Contracts;

public sealed record EnumCountDto(
    string Key,
    int Count);

public sealed record DashboardRunSummaryStatsDto(
    int TotalRuns,
    int InProgressRuns,
    int CompletedRuns,
    int ArchivedRuns,
    int TotalRunItems,
    int PassedItems,
    int FailedItems,
    int BlockedItems,
    int SkippedItems,
    int UntestedItems,
    double OverallPassRate);

public sealed record DashboardActivityItemDto(
    string Kind,
    DateTime Timestamp,
    int ActorUserId,
    string ActorName,
    int EntityId,
    int? ItemId,
    string ReferenceKey,
    string Title,
    string Summary,
    string? Status);

public sealed record ProjectDashboardDto(
    int ProjectId,
    string ProjectCode,
    string ProjectName,
    int TotalModules,
    int TotalTestCases,
    IReadOnlyList<EnumCountDto> CasesByPriority,
    IReadOnlyList<EnumCountDto> CasesByType,
    IReadOnlyList<EnumCountDto> CasesByAutomationStatus,
    DashboardRunSummaryStatsDto RunStats,
    IReadOnlyList<TestRunSummaryDto> RecentRuns,
    IReadOnlyList<DashboardActivityItemDto> RecentActivity);
