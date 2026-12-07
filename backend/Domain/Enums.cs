namespace TestCaseMgmt.Api.Domain;

/// <summary>
/// Global system-level roles across the application.
/// </summary>
public enum SystemRole
{
    Admin = 1,
    User = 2
}

/// <summary>
/// Project-scoped RBAC roles for team members.
/// </summary>
public enum ProjectRole
{
    Admin = 1,
    QALead = 2,
    Tester = 3,
    Viewer = 4
}

/// <summary>
/// Execution urgency / business priority of a test case.
/// </summary>
public enum TestCasePriority
{
    Low = 1,
    Medium = 2,
    High = 3,
    Critical = 4
}

/// <summary>
/// Classification of testing focus for a test case.
/// </summary>
public enum TestCaseType
{
    Functional = 1,
    Regression = 2,
    Smoke = 3,
    Security = 4,
    Performance = 5,
    Usability = 6
}

/// <summary>
/// Current automation state of a test case.
/// </summary>
public enum AutomationStatus
{
    Manual = 1,
    Automated = 2,
    ToBeAutomated = 3
}

/// <summary>
/// Lifecycle status of a test execution run.
/// </summary>
public enum TestRunStatus
{
    InProgress = 1,
    Completed = 2,
    Archived = 3
}

/// <summary>
/// Execution outcome for an individual test run item.
/// </summary>
public enum TestRunItemStatus
{
    Untested = 1,
    Passed = 2,
    Failed = 3,
    Blocked = 4,
    Skipped = 5
}
