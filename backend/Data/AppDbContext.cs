using Microsoft.EntityFrameworkCore;
using TestCaseMgmt.Api.Domain;
using TestCaseMgmt.Api.Domain.Entities;

namespace TestCaseMgmt.Api.Data;

/// <summary>
/// Primary EF Core database context for TestCaseMgmtApp.
/// </summary>
public sealed class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options)
{
    public DbSet<User> Users => Set<User>();
    public DbSet<Project> Projects => Set<Project>();
    public DbSet<ProjectMember> ProjectMembers => Set<ProjectMember>();
    public DbSet<Module> Modules => Set<Module>();
    public DbSet<TestCase> TestCases => Set<TestCase>();
    public DbSet<TestStep> TestSteps => Set<TestStep>();
    public DbSet<TestCaseHistory> TestCaseHistory => Set<TestCaseHistory>();
    public DbSet<TestRun> TestRuns => Set<TestRun>();
    public DbSet<TestRunItem> TestRunItems => Set<TestRunItem>();
    public DbSet<TestRunAttachment> TestRunAttachments => Set<TestRunAttachment>();
    public DbSet<WorkItem> WorkItems => Set<WorkItem>();
    public DbSet<WorkItemHistory> WorkItemHistory => Set<WorkItemHistory>();
    public DbSet<WorkItemComment> WorkItemComments => Set<WorkItemComment>();
    public DbSet<WorkItemTestCase> WorkItemTestCases => Set<WorkItemTestCase>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        modelBuilder.Entity<User>(entity =>
        {
            entity.ToTable("Users");
            entity.HasKey(u => u.Id);

            entity.Property(u => u.Username).IsRequired().HasMaxLength(100);
            entity.Property(u => u.FullName).IsRequired().HasMaxLength(150);
            entity.Property(u => u.Email).HasMaxLength(256);
            entity.Property(u => u.PasswordHash).IsRequired().HasMaxLength(512);
            entity.Property(u => u.SystemRole)
                .IsRequired()
                .HasConversion<string>()
                .HasMaxLength(32);
            entity.Property(u => u.MustChangePassword).HasDefaultValue(false);
            entity.Property(u => u.IsActive).HasDefaultValue(true);
            entity.Property(u => u.CreatedAt).IsRequired();

            entity.HasIndex(u => u.Username).IsUnique();
            entity.HasIndex(u => u.Email).IsUnique().HasFilter("[Email] IS NOT NULL");
        });

        modelBuilder.Entity<Project>(entity =>
        {
            entity.ToTable("Projects");
            entity.HasKey(p => p.Id);

            entity.Property(p => p.Code).IsRequired().HasMaxLength(10);
            entity.Property(p => p.Name).IsRequired().HasMaxLength(200);
            entity.Property(p => p.Description).HasMaxLength(1000);
            entity.Property(p => p.NextCaseNumber).HasDefaultValue(1);
            entity.Property(p => p.NextWorkItemNumber).HasDefaultValue(1);
            entity.Property(p => p.IsArchived).HasDefaultValue(false);
            entity.Property(p => p.CreatedAt).IsRequired();

            entity.HasIndex(p => p.Code).IsUnique();
            entity.HasQueryFilter(p => p.DeletedAt == null);
        });

        modelBuilder.Entity<ProjectMember>(entity =>
        {
            entity.ToTable("ProjectMembers");
            entity.HasKey(pm => new { pm.ProjectId, pm.UserId });

            entity.Property(pm => pm.Role)
                .IsRequired()
                .HasConversion<string>()
                .HasMaxLength(32);

            entity.HasOne(pm => pm.Project)
                .WithMany(p => p.Members)
                .HasForeignKey(pm => pm.ProjectId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(pm => pm.User)
                .WithMany(u => u.ProjectMemberships)
                .HasForeignKey(pm => pm.UserId)
                .OnDelete(DeleteBehavior.Restrict);

            // Matches Project global soft-delete filter to avoid required-navigation filter mismatches.
            entity.HasQueryFilter(pm => pm.Project.DeletedAt == null);
        });

        modelBuilder.Entity<Module>(entity =>
        {
            entity.ToTable("Modules");
            entity.HasKey(m => m.Id);

            entity.Property(m => m.Name).IsRequired().HasMaxLength(200);
            entity.Property(m => m.Description).HasMaxLength(1000);
            entity.Property(m => m.SortOrder).HasDefaultValue(0);
            entity.Property(m => m.CreatedAt).IsRequired();

            entity.HasOne(m => m.Project)
                .WithMany(p => p.Modules)
                .HasForeignKey(m => m.ProjectId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(m => m.Parent)
                .WithMany(m => m.Children)
                .HasForeignKey(m => m.ParentId)
                .OnDelete(DeleteBehavior.Restrict);

            // Filtered unique index guarantees deterministic sibling names among active modules (including ParentId IS NULL roots in SQL Server).
            entity.HasIndex(m => new { m.ProjectId, m.ParentId, m.Name })
                .IsUnique()
                .HasFilter("[DeletedAt] IS NULL");

            entity.HasIndex(m => new { m.ProjectId, m.SortOrder, m.Name });

            entity.HasQueryFilter(m => m.DeletedAt == null && m.Project.DeletedAt == null);
        });

        modelBuilder.Entity<TestCase>(entity =>
        {
            entity.ToTable("TestCases");
            entity.HasKey(tc => tc.Id);

            entity.Property(tc => tc.CaseNumber).IsRequired();
            entity.Property(tc => tc.CaseKey).IsRequired().HasMaxLength(32);
            entity.Property(tc => tc.Title).IsRequired().HasMaxLength(300);
            entity.Property(tc => tc.Preconditions).HasMaxLength(4000);
            entity.Property(tc => tc.Priority)
                .IsRequired()
                .HasConversion<string>()
                .HasMaxLength(32);
            entity.Property(tc => tc.Type)
                .IsRequired()
                .HasConversion<string>()
                .HasMaxLength(32);
            entity.Property(tc => tc.AutomationStatus)
                .IsRequired()
                .HasConversion<string>()
                .HasMaxLength(32);
            entity.Property(tc => tc.Tags).HasMaxLength(1000);
            entity.Property(tc => tc.Version).HasDefaultValue(1);
            entity.Property(tc => tc.RowVersion).IsRowVersion();
            entity.Property(tc => tc.CreatedAt).IsRequired();
            entity.Property(tc => tc.UpdatedAt).IsRequired();

            entity.HasOne(tc => tc.Project)
                .WithMany(p => p.TestCases)
                .HasForeignKey(tc => tc.ProjectId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(tc => tc.Module)
                .WithMany(m => m.TestCases)
                .HasForeignKey(tc => tc.ModuleId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(tc => tc.CreatedByUser)
                .WithMany()
                .HasForeignKey(tc => tc.CreatedByUserId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(tc => tc.UpdatedByUser)
                .WithMany()
                .HasForeignKey(tc => tc.UpdatedByUserId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasIndex(tc => new { tc.ProjectId, tc.CaseNumber }).IsUnique();
            entity.HasIndex(tc => new { tc.ProjectId, tc.ModuleId });
            entity.HasIndex(tc => new { tc.ProjectId, tc.CaseKey });

            entity.HasQueryFilter(tc =>
                tc.DeletedAt == null &&
                tc.Module.DeletedAt == null &&
                tc.Project.DeletedAt == null);
        });

        modelBuilder.Entity<TestStep>(entity =>
        {
            entity.ToTable("TestSteps");
            entity.HasKey(s => s.Id);

            entity.Property(s => s.StepNumber).IsRequired();
            entity.Property(s => s.Action).IsRequired().HasMaxLength(2000);
            entity.Property(s => s.TestData).HasMaxLength(2000);
            entity.Property(s => s.ExpectedResult).IsRequired().HasMaxLength(2000);

            entity.HasOne(s => s.TestCase)
                .WithMany(tc => tc.Steps)
                .HasForeignKey(s => s.TestCaseId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasIndex(s => new { s.TestCaseId, s.StepNumber });

            entity.HasQueryFilter(s =>
                s.TestCase.DeletedAt == null &&
                s.TestCase.Module.DeletedAt == null &&
                s.TestCase.Project.DeletedAt == null);
        });

        modelBuilder.Entity<TestCaseHistory>(entity =>
        {
            entity.ToTable("TestCaseHistory");
            entity.HasKey(h => h.Id);

            entity.Property(h => h.Version).IsRequired();
            entity.Property(h => h.ChangedAt).IsRequired();
            entity.Property(h => h.Summary).IsRequired().HasMaxLength(500);
            entity.Property(h => h.SnapshotJson).IsRequired();

            entity.HasOne(h => h.TestCase)
                .WithMany(tc => tc.History)
                .HasForeignKey(h => h.TestCaseId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(h => h.ChangedByUser)
                .WithMany()
                .HasForeignKey(h => h.ChangedByUserId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasIndex(h => new { h.TestCaseId, h.Version });

            entity.HasQueryFilter(h =>
                h.TestCase.DeletedAt == null &&
                h.TestCase.Module.DeletedAt == null &&
                h.TestCase.Project.DeletedAt == null);
        });

        modelBuilder.Entity<TestRun>(entity =>
        {
            entity.ToTable("TestRuns");
            entity.HasKey(r => r.Id);

            entity.Property(r => r.Name).IsRequired().HasMaxLength(200);
            entity.Property(r => r.Description).HasMaxLength(2000);
            entity.Property(r => r.Environment).HasMaxLength(100);
            entity.Property(r => r.Status)
                .IsRequired()
                .HasConversion<string>()
                .HasMaxLength(32);
            entity.Property(r => r.CreatedAt).IsRequired();

            entity.HasOne(r => r.Project)
                .WithMany(p => p.TestRuns)
                .HasForeignKey(r => r.ProjectId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(r => r.CreatedByUser)
                .WithMany()
                .HasForeignKey(r => r.CreatedByUserId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasIndex(r => new { r.ProjectId, r.CreatedAt });
            entity.HasIndex(r => new { r.ProjectId, r.Status });

            entity.HasQueryFilter(r => r.DeletedAt == null && r.Project.DeletedAt == null);
        });

        modelBuilder.Entity<TestRunItem>(entity =>
        {
            entity.ToTable("TestRunItems");
            entity.HasKey(i => i.Id);

            entity.Property(i => i.ModulePathSnapshot).IsRequired().HasMaxLength(1000);
            entity.Property(i => i.CaseKeySnapshot).IsRequired().HasMaxLength(32);
            entity.Property(i => i.TitleSnapshot).IsRequired().HasMaxLength(300);
            entity.Property(i => i.PreconditionsSnapshot).HasMaxLength(4000);
            entity.Property(i => i.StepsJsonSnapshot).IsRequired();
            entity.Property(i => i.PrioritySnapshot)
                .IsRequired()
                .HasConversion<string>()
                .HasMaxLength(32);
            entity.Property(i => i.Status)
                .IsRequired()
                .HasConversion<string>()
                .HasMaxLength(32);
            entity.Property(i => i.Comment).HasMaxLength(4000);

            entity.HasOne(i => i.TestRun)
                .WithMany(r => r.Items)
                .HasForeignKey(i => i.TestRunId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(i => i.TestCase)
                .WithMany()
                .HasForeignKey(i => i.TestCaseId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(i => i.ExecutedByUser)
                .WithMany()
                .HasForeignKey(i => i.ExecutedByUserId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(i => i.LinkedWorkItem)
                .WithMany(w => w.LinkedRunItems)
                .HasForeignKey(i => i.LinkedWorkItemId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasIndex(i => new { i.TestRunId, i.Status });
            entity.HasIndex(i => i.TestCaseId);
            entity.HasIndex(i => i.LinkedWorkItemId);

            // Only filter by TestRun/Project soft-delete so frozen snapshots remain visible even if the source TestCase is deleted.
            entity.HasQueryFilter(i =>
                i.TestRun.DeletedAt == null &&
                i.TestRun.Project.DeletedAt == null);
        });

        modelBuilder.Entity<TestRunAttachment>(entity =>
        {
            entity.ToTable("TestRunAttachments");
            entity.HasKey(a => a.Id);

            entity.Property(a => a.OriginalFileName).IsRequired().HasMaxLength(260);
            entity.Property(a => a.StoredFileName).IsRequired().HasMaxLength(128);
            entity.Property(a => a.ContentType).IsRequired().HasMaxLength(100);
            entity.Property(a => a.SizeBytes).IsRequired();
            entity.Property(a => a.UploadedAt).IsRequired();

            entity.HasOne(a => a.TestRunItem)
                .WithMany(i => i.Attachments)
                .HasForeignKey(a => a.TestRunItemId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(a => a.UploadedByUser)
                .WithMany()
                .HasForeignKey(a => a.UploadedByUserId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasIndex(a => a.TestRunItemId);

            entity.HasQueryFilter(a =>
                a.TestRunItem.TestRun.DeletedAt == null &&
                a.TestRunItem.TestRun.Project.DeletedAt == null);
        });

        modelBuilder.Entity<WorkItem>(entity =>
        {
            entity.ToTable("WorkItems");
            entity.HasKey(w => w.Id);

            entity.Property(w => w.WorkItemNumber).IsRequired();
            entity.Property(w => w.WorkItemKey).IsRequired().HasMaxLength(32);
            entity.Property(w => w.Type)
                .IsRequired()
                .HasConversion<string>()
                .HasMaxLength(32);
            entity.Property(w => w.Title).IsRequired().HasMaxLength(300);
            entity.Property(w => w.Status)
                .IsRequired()
                .HasConversion<string>()
                .HasMaxLength(32)
                .HasSentinel((WorkItemStatus)0)
                .HasDefaultValue(WorkItemStatus.Backlog);
            entity.Property(w => w.Priority)
                .IsRequired()
                .HasConversion<string>()
                .HasMaxLength(32)
                .HasSentinel((WorkItemPriority)0)
                .HasDefaultValue(WorkItemPriority.Medium);
            entity.Property(w => w.RowVersion).IsRowVersion();
            entity.Property(w => w.CreatedAt).IsRequired();
            entity.Property(w => w.UpdatedAt).IsRequired();

            entity.HasOne(w => w.Project)
                .WithMany(p => p.WorkItems)
                .HasForeignKey(w => w.ProjectId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(w => w.Parent)
                .WithMany(w => w.Children)
                .HasForeignKey(w => w.ParentId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(w => w.AssigneeUser)
                .WithMany()
                .HasForeignKey(w => w.AssigneeUserId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(w => w.CreatedByUser)
                .WithMany()
                .HasForeignKey(w => w.CreatedByUserId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(w => w.UpdatedByUser)
                .WithMany()
                .HasForeignKey(w => w.UpdatedByUserId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasIndex(w => new { w.ProjectId, w.WorkItemNumber }).IsUnique();
            entity.HasIndex(w => new { w.ProjectId, w.WorkItemKey });
            entity.HasIndex(w => new { w.ProjectId, w.Status });
            entity.HasIndex(w => new { w.ProjectId, w.Type });
            entity.HasIndex(w => new { w.ProjectId, w.ParentId });
            entity.HasIndex(w => new { w.ProjectId, w.AssigneeUserId });

            entity.HasQueryFilter(w => w.DeletedAt == null && w.Project.DeletedAt == null);
        });

        modelBuilder.Entity<WorkItemHistory>(entity =>
        {
            entity.ToTable("WorkItemHistory");
            entity.HasKey(h => h.Id);

            entity.Property(h => h.ChangedAt).IsRequired();
            entity.Property(h => h.FieldName).IsRequired().HasMaxLength(64);
            entity.Property(h => h.Summary).IsRequired().HasMaxLength(500);

            entity.HasOne(h => h.WorkItem)
                .WithMany(w => w.History)
                .HasForeignKey(h => h.WorkItemId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(h => h.ChangedByUser)
                .WithMany()
                .HasForeignKey(h => h.ChangedByUserId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasIndex(h => new { h.WorkItemId, h.ChangedAt });

            entity.HasQueryFilter(h =>
                h.WorkItem.DeletedAt == null &&
                h.WorkItem.Project.DeletedAt == null);
        });

        modelBuilder.Entity<WorkItemComment>(entity =>
        {
            entity.ToTable("WorkItemComments");
            entity.HasKey(c => c.Id);

            entity.Property(c => c.Body).IsRequired();
            entity.Property(c => c.CreatedAt).IsRequired();
            entity.Property(c => c.UpdatedAt).IsRequired();

            entity.HasOne(c => c.WorkItem)
                .WithMany(w => w.Comments)
                .HasForeignKey(c => c.WorkItemId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(c => c.AuthorUser)
                .WithMany()
                .HasForeignKey(c => c.AuthorUserId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasIndex(c => new { c.WorkItemId, c.CreatedAt });

            entity.HasQueryFilter(c =>
                c.DeletedAt == null &&
                c.WorkItem.DeletedAt == null &&
                c.WorkItem.Project.DeletedAt == null);
        });

        modelBuilder.Entity<WorkItemTestCase>(entity =>
        {
            entity.ToTable("WorkItemTestCases");
            entity.HasKey(wt => new { wt.WorkItemId, wt.TestCaseId });

            entity.Property(wt => wt.CreatedAt).IsRequired();

            entity.HasOne(wt => wt.WorkItem)
                .WithMany(w => w.TestCaseLinks)
                .HasForeignKey(wt => wt.WorkItemId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(wt => wt.TestCase)
                .WithMany(tc => tc.WorkItemLinks)
                .HasForeignKey(wt => wt.TestCaseId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(wt => wt.CreatedByUser)
                .WithMany()
                .HasForeignKey(wt => wt.CreatedByUserId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasIndex(wt => wt.TestCaseId);

            // Matches both WorkItem and TestCase soft-delete filters to avoid required-navigation warnings.
            entity.HasQueryFilter(wt =>
                wt.WorkItem.DeletedAt == null &&
                wt.WorkItem.Project.DeletedAt == null &&
                wt.TestCase.DeletedAt == null &&
                wt.TestCase.Module.DeletedAt == null &&
                wt.TestCase.Project.DeletedAt == null);
        });
    }
}
