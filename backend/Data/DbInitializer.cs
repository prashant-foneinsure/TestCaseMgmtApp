using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using TestCaseMgmt.Api.Domain;
using TestCaseMgmt.Api.Domain.Entities;

namespace TestCaseMgmt.Api.Data;

/// <summary>
/// Idempotent startup seeder creating the initial admin user, sample projects, and 4-level CORE module tree.
/// </summary>
public static class DbInitializer
{
    public static async Task SeedAsync(IServiceProvider services, CancellationToken ct = default)
    {
        using var scope = services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var passwordHasher = scope.ServiceProvider.GetRequiredService<IPasswordHasher<User>>();

        await db.Database.MigrateAsync(ct);

        // Idempotent guard: run only on an empty Users table.
        if (await db.Users.IgnoreQueryFilters().AnyAsync(ct))
        {
            return;
        }

        var now = DateTime.UtcNow;

        var admin = new User
        {
            FullName = "System Administrator",
            Email = "admin@local.dev",
            SystemRole = SystemRole.Admin,
            MustChangePassword = true,
            IsActive = true,
            CreatedAt = now
        };
        admin.PasswordHash = passwordHasher.HashPassword(admin, "Admin@123");

        var coreProject = new Project
        {
            Code = "CORE",
            Name = "Core Platform",
            Description = "Core insurance & platform test suite",
            NextCaseNumber = 1,
            IsArchived = false,
            CreatedAt = now
        };

        var portalProject = new Project
        {
            Code = "PORTAL",
            Name = "Customer Portal",
            Description = "Self-service customer portal test suite",
            NextCaseNumber = 1,
            IsArchived = false,
            CreatedAt = now
        };

        db.Users.Add(admin);
        db.Projects.AddRange(coreProject, portalProject);
        await db.SaveChangesAsync(ct);

        db.ProjectMembers.AddRange(
            new ProjectMember { ProjectId = coreProject.Id, UserId = admin.Id, Role = ProjectRole.Admin },
            new ProjectMember { ProjectId = portalProject.Id, UserId = admin.Id, Role = ProjectRole.Admin }
        );

        // 4-level deep CORE module tree + siblings for tree assembly, move, and soft-delete verification.
        var policyMgmt = new Module
        {
            ProjectId = coreProject.Id,
            Name = "Policy Management",
            Description = "End-to-end policy lifecycle test cases",
            SortOrder = 1,
            CreatedAt = now
        };
        var claims = new Module
        {
            ProjectId = coreProject.Id,
            Name = "Claims Processing",
            Description = "Claims intake and adjudication",
            SortOrder = 2,
            CreatedAt = now
        };
        var billing = new Module
        {
            ProjectId = coreProject.Id,
            Name = "Billing & Payments",
            Description = "Invoicing, collections, and payment gateways",
            SortOrder = 3,
            CreatedAt = now
        };

        db.Modules.AddRange(policyMgmt, claims, billing);
        await db.SaveChangesAsync(ct);

        var underwriting = new Module
        {
            ProjectId = coreProject.Id,
            ParentId = policyMgmt.Id,
            Name = "Underwriting",
            Description = "Risk evaluation and underwriting rules",
            SortOrder = 1,
            CreatedAt = now
        };
        var policyIssuance = new Module
        {
            ProjectId = coreProject.Id,
            ParentId = policyMgmt.Id,
            Name = "Policy Issuance",
            Description = "Schedule generation and policy binding",
            SortOrder = 2,
            CreatedAt = now
        };
        var fnolIntake = new Module
        {
            ProjectId = coreProject.Id,
            ParentId = claims.Id,
            Name = "FNOL Intake",
            Description = "First notice of loss submission flows",
            SortOrder = 1,
            CreatedAt = now
        };

        db.Modules.AddRange(underwriting, policyIssuance, fnolIntake);
        await db.SaveChangesAsync(ct);

        var medical = new Module
        {
            ProjectId = coreProject.Id,
            ParentId = underwriting.Id,
            Name = "Medical",
            Description = "Medical underwriting assessments",
            SortOrder = 1,
            CreatedAt = now
        };
        var financial = new Module
        {
            ProjectId = coreProject.Id,
            ParentId = underwriting.Id,
            Name = "Financial",
            Description = "Income and financial eligibility checks",
            SortOrder = 2,
            CreatedAt = now
        };

        db.Modules.AddRange(medical, financial);
        await db.SaveChangesAsync(ct);

        var docVerification = new Module
        {
            ProjectId = coreProject.Id,
            ParentId = medical.Id,
            Name = "Document Verification",
            Description = "Lab report and medical certificate verification",
            SortOrder = 1,
            CreatedAt = now
        };

        db.Modules.Add(docVerification);
        await db.SaveChangesAsync(ct);
    }
}
