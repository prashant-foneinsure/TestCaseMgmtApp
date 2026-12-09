using Microsoft.EntityFrameworkCore;
using TestCaseMgmt.Api.Data;
using TestCaseMgmt.Api.Domain;

namespace TestCaseMgmt.Api.Services;

/// <summary>
/// Evaluates project existence and the caller's effective RBAC permissions for a project.
/// </summary>
public sealed class ProjectAccessService(AppDbContext db)
{
    public sealed record ProjectAccess(bool ProjectExists, ProjectRole? EffectiveRole)
    {
        public bool HasReadAccess => EffectiveRole is not null;
        public bool CanManageProject => EffectiveRole is ProjectRole.Admin;
        public bool CanManageModules => EffectiveRole is ProjectRole.Admin or ProjectRole.QALead;
        public bool CanEditTestCases => EffectiveRole is ProjectRole.Admin or ProjectRole.QALead or ProjectRole.Tester;
        public bool CanDeleteTestCases => EffectiveRole is ProjectRole.Admin or ProjectRole.QALead;
        public bool CanExecuteTestRuns => EffectiveRole is ProjectRole.Admin or ProjectRole.QALead or ProjectRole.Tester;
        public bool CanDeleteTestRuns => EffectiveRole is ProjectRole.Admin or ProjectRole.QALead;
        public bool CanManageTrash => EffectiveRole is ProjectRole.Admin or ProjectRole.QALead;
        public bool CanEditWorkItems => EffectiveRole is ProjectRole.Admin or ProjectRole.QALead or ProjectRole.Tester or ProjectRole.Developer;
        public bool CanDeleteWorkItems => EffectiveRole is ProjectRole.Admin or ProjectRole.QALead;
        public bool CanManageWorkItemTestCases => CanEditWorkItems;
        public bool CanManageTestRunBugs => CanEditWorkItems;
    }

    public async Task<ProjectAccess> GetAccessAsync(
        int projectId,
        int userId,
        SystemRole systemRole,
        CancellationToken ct = default)
    {
        var projectExists = await db.Projects
            .AsNoTracking()
            .AnyAsync(p => p.Id == projectId, ct);

        if (!projectExists)
        {
            return new ProjectAccess(false, null);
        }

        if (systemRole == SystemRole.Admin)
        {
            return new ProjectAccess(true, ProjectRole.Admin);
        }

        var memberRole = await db.ProjectMembers
            .AsNoTracking()
            .Where(pm => pm.ProjectId == projectId && pm.UserId == userId)
            .Select(pm => (ProjectRole?)pm.Role)
            .FirstOrDefaultAsync(ct);

        return new ProjectAccess(true, memberRole);
    }
}
