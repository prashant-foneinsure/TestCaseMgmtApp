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
    }
}
