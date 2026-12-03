using Microsoft.EntityFrameworkCore;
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

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        modelBuilder.Entity<User>(entity =>
        {
            entity.ToTable("Users");
            entity.HasKey(u => u.Id);

            entity.Property(u => u.FullName).IsRequired().HasMaxLength(150);
            entity.Property(u => u.Email).IsRequired().HasMaxLength(256);
            entity.Property(u => u.PasswordHash).IsRequired().HasMaxLength(512);
            entity.Property(u => u.SystemRole)
                .IsRequired()
                .HasConversion<string>()
                .HasMaxLength(32);
            entity.Property(u => u.MustChangePassword).HasDefaultValue(false);
            entity.Property(u => u.IsActive).HasDefaultValue(true);
            entity.Property(u => u.CreatedAt).IsRequired();

            entity.HasIndex(u => u.Email).IsUnique();
        });

        modelBuilder.Entity<Project>(entity =>
        {
            entity.ToTable("Projects");
            entity.HasKey(p => p.Id);

            entity.Property(p => p.Code).IsRequired().HasMaxLength(10);
            entity.Property(p => p.Name).IsRequired().HasMaxLength(200);
            entity.Property(p => p.Description).HasMaxLength(1000);
            entity.Property(p => p.NextCaseNumber).HasDefaultValue(1);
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
    }
}
