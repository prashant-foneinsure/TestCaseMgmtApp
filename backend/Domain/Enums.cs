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
