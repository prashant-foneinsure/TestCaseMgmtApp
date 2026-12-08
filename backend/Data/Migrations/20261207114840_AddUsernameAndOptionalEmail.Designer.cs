using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Metadata;
using Microsoft.EntityFrameworkCore.Migrations;
using Microsoft.EntityFrameworkCore.Storage.ValueConversion;
using TestCaseMgmt.Api.Data;

#nullable disable

namespace TestCaseMgmt.Api.Data.Migrations;

[DbContext(typeof(AppDbContext))]
[Migration("20261207114840_AddUsernameAndOptionalEmail")]
partial class _20261207114840_AddUsernameAndOptionalEmail
{
    /// <inheritdoc />
    protected override void BuildTargetModel(ModelBuilder modelBuilder)
    {
#pragma warning disable 612, 618
        modelBuilder
            .HasAnnotation("ProductVersion", "11.0.0")
            .HasAnnotation("Relational:MaxIdentifierLength", 128);

        SqlServerModelBuilderExtensions.UseIdentityColumns(modelBuilder);

        modelBuilder.Entity("TestCaseMgmt.Api.Domain.Entities.Module", b =>
            {
                var id = b.Property<int>("Id")
                    .ValueGeneratedOnAdd()
                    .HasColumnType("int");

                SqlServerPropertyBuilderExtensions.UseIdentityColumn(id);

                b.Property<DateTime>("CreatedAt")
                    .HasColumnType("datetime2");

                b.Property<DateTime?>("DeletedAt")
                    .HasColumnType("datetime2");

                b.Property<string>("Description")
                    .HasMaxLength(1000)
                    .HasColumnType("nvarchar(1000)");

                b.Property<string>("Name")
                    .IsRequired()
                    .HasMaxLength(200)
                    .HasColumnType("nvarchar(200)");

                b.Property<int?>("ParentId")
                    .HasColumnType("int");

                b.Property<int>("ProjectId")
                    .HasColumnType("int");

                b.Property<int>("SortOrder")
                    .ValueGeneratedOnAdd()
                    .HasColumnType("int")
                    .HasDefaultValue(0);

                b.HasKey("Id");

                b.HasIndex("ParentId");

                b.HasIndex("ProjectId", "ParentId", "Name")
                    .IsUnique()
                    .HasFilter("[DeletedAt] IS NULL");

                b.HasIndex("ProjectId", "SortOrder", "Name");

                b.ToTable("Modules");
            });

        modelBuilder.Entity("TestCaseMgmt.Api.Domain.Entities.Project", b =>
            {
                var id = b.Property<int>("Id")
                    .ValueGeneratedOnAdd()
                    .HasColumnType("int");

                SqlServerPropertyBuilderExtensions.UseIdentityColumn(id);

                b.Property<string>("Code")
                    .IsRequired()
                    .HasMaxLength(10)
                    .HasColumnType("nvarchar(10)");

                b.Property<DateTime>("CreatedAt")
                    .HasColumnType("datetime2");

                b.Property<DateTime?>("DeletedAt")
                    .HasColumnType("datetime2");

                b.Property<string>("Description")
                    .HasMaxLength(1000)
                    .HasColumnType("nvarchar(1000)");

                b.Property<bool>("IsArchived")
                    .ValueGeneratedOnAdd()
                    .HasColumnType("bit")
                    .HasDefaultValue(false);

                b.Property<string>("Name")
                    .IsRequired()
                    .HasMaxLength(200)
                    .HasColumnType("nvarchar(200)");

                b.Property<int>("NextCaseNumber")
                    .ValueGeneratedOnAdd()
                    .HasColumnType("int")
                    .HasDefaultValue(1);

                b.HasKey("Id");

                b.HasIndex("Code")
                    .IsUnique();

                b.ToTable("Projects");
            });

        modelBuilder.Entity("TestCaseMgmt.Api.Domain.Entities.ProjectMember", b =>
            {
                b.Property<int>("ProjectId")
                    .HasColumnType("int");

                b.Property<int>("UserId")
                    .HasColumnType("int");

                b.Property<string>("Role")
                    .IsRequired()
                    .HasMaxLength(32)
                    .HasColumnType("nvarchar(32)");

                b.HasKey("ProjectId", "UserId");

                b.HasIndex("UserId");

                b.ToTable("ProjectMembers");
            });

        modelBuilder.Entity("TestCaseMgmt.Api.Domain.Entities.TestCase", b =>
            {
                var id = b.Property<int>("Id")
                    .ValueGeneratedOnAdd()
                    .HasColumnType("int");

                SqlServerPropertyBuilderExtensions.UseIdentityColumn(id);

                b.Property<string>("AutomationStatus")
                    .IsRequired()
                    .HasMaxLength(32)
                    .HasColumnType("nvarchar(32)");

                b.Property<string>("CaseKey")
                    .IsRequired()
                    .HasMaxLength(32)
                    .HasColumnType("nvarchar(32)");

                b.Property<int>("CaseNumber")
                    .HasColumnType("int");

                b.Property<DateTime>("CreatedAt")
                    .HasColumnType("datetime2");

                b.Property<int>("CreatedByUserId")
                    .HasColumnType("int");

                b.Property<DateTime?>("DeletedAt")
                    .HasColumnType("datetime2");

                b.Property<int>("ModuleId")
                    .HasColumnType("int");

                b.Property<string>("Preconditions")
                    .HasMaxLength(4000)
                    .HasColumnType("nvarchar(4000)");

                b.Property<string>("Priority")
                    .IsRequired()
                    .HasMaxLength(32)
                    .HasColumnType("nvarchar(32)");

                b.Property<int>("ProjectId")
                    .HasColumnType("int");

                b.Property<byte[]>("RowVersion")
                    .IsConcurrencyToken()
                    .IsRequired()
                    .ValueGeneratedOnAddOrUpdate()
                    .HasColumnType("rowversion");

                b.Property<string>("Tags")
                    .HasMaxLength(1000)
                    .HasColumnType("nvarchar(1000)");

                b.Property<string>("Title")
                    .IsRequired()
                    .HasMaxLength(300)
                    .HasColumnType("nvarchar(300)");

                b.Property<string>("Type")
                    .IsRequired()
                    .HasMaxLength(32)
                    .HasColumnType("nvarchar(32)");

                b.Property<DateTime>("UpdatedAt")
                    .HasColumnType("datetime2");

                b.Property<int>("UpdatedByUserId")
                    .HasColumnType("int");

                b.Property<int>("Version")
                    .ValueGeneratedOnAdd()
                    .HasColumnType("int")
                    .HasDefaultValue(1);

                b.HasKey("Id");

                b.HasIndex("CreatedByUserId");

                b.HasIndex("ModuleId");

                b.HasIndex("UpdatedByUserId");

                b.HasIndex("ProjectId", "CaseKey");

                b.HasIndex("ProjectId", "CaseNumber")
                    .IsUnique();

                b.HasIndex("ProjectId", "ModuleId");

                b.ToTable("TestCases");
            });

        modelBuilder.Entity("TestCaseMgmt.Api.Domain.Entities.TestCaseHistory", b =>
            {
                var id = b.Property<int>("Id")
                    .ValueGeneratedOnAdd()
                    .HasColumnType("int");

                SqlServerPropertyBuilderExtensions.UseIdentityColumn(id);

                b.Property<DateTime>("ChangedAt")
                    .HasColumnType("datetime2");

                b.Property<int>("ChangedByUserId")
                    .HasColumnType("int");

                b.Property<string>("SnapshotJson")
                    .IsRequired()
                    .HasColumnType("nvarchar(max)");

                b.Property<string>("Summary")
                    .IsRequired()
                    .HasMaxLength(500)
                    .HasColumnType("nvarchar(500)");

                b.Property<int>("TestCaseId")
                    .HasColumnType("int");

                b.Property<int>("Version")
                    .HasColumnType("int");

                b.HasKey("Id");

                b.HasIndex("ChangedByUserId");

                b.HasIndex("TestCaseId", "Version");

                b.ToTable("TestCaseHistory");
            });

        modelBuilder.Entity("TestCaseMgmt.Api.Domain.Entities.TestRun", b =>
            {
                var id = b.Property<int>("Id")
                    .ValueGeneratedOnAdd()
                    .HasColumnType("int");

                SqlServerPropertyBuilderExtensions.UseIdentityColumn(id);

                b.Property<DateTime?>("CompletedAt")
                    .HasColumnType("datetime2");

                b.Property<DateTime>("CreatedAt")
                    .HasColumnType("datetime2");

                b.Property<int>("CreatedByUserId")
                    .HasColumnType("int");

                b.Property<DateTime?>("DeletedAt")
                    .HasColumnType("datetime2");

                b.Property<string>("Description")
                    .HasMaxLength(2000)
                    .HasColumnType("nvarchar(2000)");

                b.Property<string>("Environment")
                    .HasMaxLength(100)
                    .HasColumnType("nvarchar(100)");

                b.Property<string>("Name")
                    .IsRequired()
                    .HasMaxLength(200)
                    .HasColumnType("nvarchar(200)");

                b.Property<int>("ProjectId")
                    .HasColumnType("int");

                b.Property<string>("Status")
                    .IsRequired()
                    .HasMaxLength(32)
                    .HasColumnType("nvarchar(32)");

                b.HasKey("Id");

                b.HasIndex("CreatedByUserId");

                b.HasIndex("ProjectId", "CreatedAt");

                b.HasIndex("ProjectId", "Status");

                b.ToTable("TestRuns");
            });

        modelBuilder.Entity("TestCaseMgmt.Api.Domain.Entities.TestRunAttachment", b =>
            {
                var id = b.Property<int>("Id")
                    .ValueGeneratedOnAdd()
                    .HasColumnType("int");

                SqlServerPropertyBuilderExtensions.UseIdentityColumn(id);

                b.Property<string>("ContentType")
                    .IsRequired()
                    .HasMaxLength(100)
                    .HasColumnType("nvarchar(100)");

                b.Property<string>("OriginalFileName")
                    .IsRequired()
                    .HasMaxLength(260)
                    .HasColumnType("nvarchar(260)");

                b.Property<long>("SizeBytes")
                    .HasColumnType("bigint");

                b.Property<string>("StoredFileName")
                    .IsRequired()
                    .HasMaxLength(128)
                    .HasColumnType("nvarchar(128)");

                b.Property<int>("TestRunItemId")
                    .HasColumnType("int");

                b.Property<DateTime>("UploadedAt")
                    .HasColumnType("datetime2");

                b.Property<int>("UploadedByUserId")
                    .HasColumnType("int");

                b.HasKey("Id");

                b.HasIndex("TestRunItemId");

                b.HasIndex("UploadedByUserId");

                b.ToTable("TestRunAttachments");
            });

        modelBuilder.Entity("TestCaseMgmt.Api.Domain.Entities.TestRunItem", b =>
            {
                var id = b.Property<int>("Id")
                    .ValueGeneratedOnAdd()
                    .HasColumnType("int");

                SqlServerPropertyBuilderExtensions.UseIdentityColumn(id);

                b.Property<string>("CaseKeySnapshot")
                    .IsRequired()
                    .HasMaxLength(32)
                    .HasColumnType("nvarchar(32)");

                b.Property<string>("Comment")
                    .HasMaxLength(4000)
                    .HasColumnType("nvarchar(4000)");

                b.Property<DateTime?>("ExecutedAt")
                    .HasColumnType("datetime2");

                b.Property<int?>("ExecutedByUserId")
                    .HasColumnType("int");

                b.Property<string>("ModulePathSnapshot")
                    .IsRequired()
                    .HasMaxLength(1000)
                    .HasColumnType("nvarchar(1000)");

                b.Property<string>("PreconditionsSnapshot")
                    .HasMaxLength(4000)
                    .HasColumnType("nvarchar(4000)");

                b.Property<string>("PrioritySnapshot")
                    .IsRequired()
                    .HasMaxLength(32)
                    .HasColumnType("nvarchar(32)");

                b.Property<string>("Status")
                    .IsRequired()
                    .HasMaxLength(32)
                    .HasColumnType("nvarchar(32)");

                b.Property<string>("StepsJsonSnapshot")
                    .IsRequired()
                    .HasColumnType("nvarchar(max)");

                b.Property<int?>("TestCaseId")
                    .HasColumnType("int");

                b.Property<int>("TestRunId")
                    .HasColumnType("int");

                b.Property<string>("TitleSnapshot")
                    .IsRequired()
                    .HasMaxLength(300)
                    .HasColumnType("nvarchar(300)");

                b.HasKey("Id");

                b.HasIndex("ExecutedByUserId");

                b.HasIndex("TestCaseId");

                b.HasIndex("TestRunId", "Status");

                b.ToTable("TestRunItems");
            });

        modelBuilder.Entity("TestCaseMgmt.Api.Domain.Entities.TestStep", b =>
            {
                var id = b.Property<int>("Id")
                    .ValueGeneratedOnAdd()
                    .HasColumnType("int");

                SqlServerPropertyBuilderExtensions.UseIdentityColumn(id);

                b.Property<string>("Action")
                    .IsRequired()
                    .HasMaxLength(2000)
                    .HasColumnType("nvarchar(2000)");

                b.Property<string>("ExpectedResult")
                    .IsRequired()
                    .HasMaxLength(2000)
                    .HasColumnType("nvarchar(2000)");

                b.Property<int>("StepNumber")
                    .HasColumnType("int");

                b.Property<int>("TestCaseId")
                    .HasColumnType("int");

                b.Property<string>("TestData")
                    .HasMaxLength(2000)
                    .HasColumnType("nvarchar(2000)");

                b.HasKey("Id");

                b.HasIndex("TestCaseId", "StepNumber");

                b.ToTable("TestSteps");
            });

        modelBuilder.Entity("TestCaseMgmt.Api.Domain.Entities.User", b =>
            {
                var id = b.Property<int>("Id")
                    .ValueGeneratedOnAdd()
                    .HasColumnType("int");

                SqlServerPropertyBuilderExtensions.UseIdentityColumn(id);

                b.Property<DateTime>("CreatedAt")
                    .HasColumnType("datetime2");

                b.Property<string>("Email")
                    .HasMaxLength(256)
                    .HasColumnType("nvarchar(256)");

                b.Property<string>("FullName")
                    .IsRequired()
                    .HasMaxLength(150)
                    .HasColumnType("nvarchar(150)");

                b.Property<bool>("IsActive")
                    .ValueGeneratedOnAdd()
                    .HasColumnType("bit")
                    .HasDefaultValue(true);

                b.Property<bool>("MustChangePassword")
                    .ValueGeneratedOnAdd()
                    .HasColumnType("bit")
                    .HasDefaultValue(false);

                b.Property<string>("PasswordHash")
                    .IsRequired()
                    .HasMaxLength(512)
                    .HasColumnType("nvarchar(512)");

                b.Property<string>("SystemRole")
                    .IsRequired()
                    .HasMaxLength(32)
                    .HasColumnType("nvarchar(32)");

                b.Property<string>("Username")
                    .IsRequired()
                    .HasMaxLength(100)
                    .HasColumnType("nvarchar(100)");

                b.HasKey("Id");

                b.HasIndex("Email")
                    .IsUnique()
                    .HasFilter("[Email] IS NOT NULL");

                b.HasIndex("Username")
                    .IsUnique();

                b.ToTable("Users");
            });

        modelBuilder.Entity("TestCaseMgmt.Api.Domain.Entities.Module", b =>
            {
                b.HasOne("TestCaseMgmt.Api.Domain.Entities.Module", "Parent")
                    .WithMany("Children")
                    .HasForeignKey("ParentId")
                    .OnDelete(DeleteBehavior.Restrict);

                b.HasOne("TestCaseMgmt.Api.Domain.Entities.Project", "Project")
                    .WithMany("Modules")
                    .HasForeignKey("ProjectId")
                    .OnDelete(DeleteBehavior.Restrict)
                    .IsRequired();

                b.Navigation("Parent");

                b.Navigation("Project");
            });

        modelBuilder.Entity("TestCaseMgmt.Api.Domain.Entities.ProjectMember", b =>
            {
                b.HasOne("TestCaseMgmt.Api.Domain.Entities.Project", "Project")
                    .WithMany("Members")
                    .HasForeignKey("ProjectId")
                    .OnDelete(DeleteBehavior.Restrict)
                    .IsRequired();

                b.HasOne("TestCaseMgmt.Api.Domain.Entities.User", "User")
                    .WithMany("ProjectMemberships")
                    .HasForeignKey("UserId")
                    .OnDelete(DeleteBehavior.Restrict)
                    .IsRequired();

                b.Navigation("Project");

                b.Navigation("User");
            });

        modelBuilder.Entity("TestCaseMgmt.Api.Domain.Entities.TestCase", b =>
            {
                b.HasOne("TestCaseMgmt.Api.Domain.Entities.User", "CreatedByUser")
                    .WithMany()
                    .HasForeignKey("CreatedByUserId")
                    .OnDelete(DeleteBehavior.Restrict)
                    .IsRequired();

                b.HasOne("TestCaseMgmt.Api.Domain.Entities.Module", "Module")
                    .WithMany("TestCases")
                    .HasForeignKey("ModuleId")
                    .OnDelete(DeleteBehavior.Restrict)
                    .IsRequired();

                b.HasOne("TestCaseMgmt.Api.Domain.Entities.Project", "Project")
                    .WithMany("TestCases")
                    .HasForeignKey("ProjectId")
                    .OnDelete(DeleteBehavior.Restrict)
                    .IsRequired();

                b.HasOne("TestCaseMgmt.Api.Domain.Entities.User", "UpdatedByUser")
                    .WithMany()
                    .HasForeignKey("UpdatedByUserId")
                    .OnDelete(DeleteBehavior.Restrict)
                    .IsRequired();

                b.Navigation("CreatedByUser");

                b.Navigation("Module");

                b.Navigation("Project");

                b.Navigation("UpdatedByUser");
            });

        modelBuilder.Entity("TestCaseMgmt.Api.Domain.Entities.TestCaseHistory", b =>
            {
                b.HasOne("TestCaseMgmt.Api.Domain.Entities.User", "ChangedByUser")
                    .WithMany()
                    .HasForeignKey("ChangedByUserId")
                    .OnDelete(DeleteBehavior.Restrict)
                    .IsRequired();

                b.HasOne("TestCaseMgmt.Api.Domain.Entities.TestCase", "TestCase")
                    .WithMany("History")
                    .HasForeignKey("TestCaseId")
                    .OnDelete(DeleteBehavior.Restrict)
                    .IsRequired();

                b.Navigation("ChangedByUser");

                b.Navigation("TestCase");
            });

        modelBuilder.Entity("TestCaseMgmt.Api.Domain.Entities.TestRun", b =>
            {
                b.HasOne("TestCaseMgmt.Api.Domain.Entities.User", "CreatedByUser")
                    .WithMany()
                    .HasForeignKey("CreatedByUserId")
                    .OnDelete(DeleteBehavior.Restrict)
                    .IsRequired();

                b.HasOne("TestCaseMgmt.Api.Domain.Entities.Project", "Project")
                    .WithMany("TestRuns")
                    .HasForeignKey("ProjectId")
                    .OnDelete(DeleteBehavior.Restrict)
                    .IsRequired();

                b.Navigation("CreatedByUser");

                b.Navigation("Project");
            });

        modelBuilder.Entity("TestCaseMgmt.Api.Domain.Entities.TestRunAttachment", b =>
            {
                b.HasOne("TestCaseMgmt.Api.Domain.Entities.TestRunItem", "TestRunItem")
                    .WithMany("Attachments")
                    .HasForeignKey("TestRunItemId")
                    .OnDelete(DeleteBehavior.Restrict)
                    .IsRequired();

                b.HasOne("TestCaseMgmt.Api.Domain.Entities.User", "UploadedByUser")
                    .WithMany()
                    .HasForeignKey("UploadedByUserId")
                    .OnDelete(DeleteBehavior.Restrict)
                    .IsRequired();

                b.Navigation("TestRunItem");

                b.Navigation("UploadedByUser");
            });

        modelBuilder.Entity("TestCaseMgmt.Api.Domain.Entities.TestRunItem", b =>
            {
                b.HasOne("TestCaseMgmt.Api.Domain.Entities.User", "ExecutedByUser")
                    .WithMany()
                    .HasForeignKey("ExecutedByUserId")
                    .OnDelete(DeleteBehavior.Restrict);

                b.HasOne("TestCaseMgmt.Api.Domain.Entities.TestCase", "TestCase")
                    .WithMany()
                    .HasForeignKey("TestCaseId")
                    .OnDelete(DeleteBehavior.Restrict);

                b.HasOne("TestCaseMgmt.Api.Domain.Entities.TestRun", "TestRun")
                    .WithMany("Items")
                    .HasForeignKey("TestRunId")
                    .OnDelete(DeleteBehavior.Restrict)
                    .IsRequired();

                b.Navigation("ExecutedByUser");

                b.Navigation("TestCase");

                b.Navigation("TestRun");
            });

        modelBuilder.Entity("TestCaseMgmt.Api.Domain.Entities.TestStep", b =>
            {
                b.HasOne("TestCaseMgmt.Api.Domain.Entities.TestCase", "TestCase")
                    .WithMany("Steps")
                    .HasForeignKey("TestCaseId")
                    .OnDelete(DeleteBehavior.Restrict)
                    .IsRequired();

                b.Navigation("TestCase");
            });

        modelBuilder.Entity("TestCaseMgmt.Api.Domain.Entities.Module", b =>
            {
                b.Navigation("Children");

                b.Navigation("TestCases");
            });

        modelBuilder.Entity("TestCaseMgmt.Api.Domain.Entities.Project", b =>
            {
                b.Navigation("Members");

                b.Navigation("Modules");

                b.Navigation("TestCases");

                b.Navigation("TestRuns");
            });

        modelBuilder.Entity("TestCaseMgmt.Api.Domain.Entities.TestCase", b =>
            {
                b.Navigation("History");

                b.Navigation("Steps");
            });

        modelBuilder.Entity("TestCaseMgmt.Api.Domain.Entities.TestRun", b =>
            {
                b.Navigation("Items");
            });

        modelBuilder.Entity("TestCaseMgmt.Api.Domain.Entities.TestRunItem", b =>
            {
                b.Navigation("Attachments");
            });

        modelBuilder.Entity("TestCaseMgmt.Api.Domain.Entities.User", b =>
            {
                b.Navigation("ProjectMemberships");
            });
#pragma warning restore 612, 618
    }
}
