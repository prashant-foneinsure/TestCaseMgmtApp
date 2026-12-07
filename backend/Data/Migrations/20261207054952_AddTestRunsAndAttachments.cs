using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace TestCaseMgmt.Api.Data.Migrations;

/// <inheritdoc />
public partial class _20261207054952_AddTestRunsAndAttachments : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.CreateTable(
            name: "TestRuns",
            columns: table => new
            {
                Id = table.Column<int>(type: "int", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                ProjectId = table.Column<int>(type: "int", nullable: false),
                Name = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                Description = table.Column<string>(type: "nvarchar(2000)", maxLength: 2000, nullable: true),
                Environment = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: true),
                Status = table.Column<string>(type: "nvarchar(32)", maxLength: 32, nullable: false),
                CreatedByUserId = table.Column<int>(type: "int", nullable: false),
                CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                CompletedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                DeletedAt = table.Column<DateTime>(type: "datetime2", nullable: true)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_TestRuns", x => x.Id);
                table.ForeignKey(
                    name: "FK_TestRuns_Projects_ProjectId",
                    column: x => x.ProjectId,
                    principalTable: "Projects",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
                table.ForeignKey(
                    name: "FK_TestRuns_Users_CreatedByUserId",
                    column: x => x.CreatedByUserId,
                    principalTable: "Users",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
            });

        migrationBuilder.CreateTable(
            name: "TestRunItems",
            columns: table => new
            {
                Id = table.Column<int>(type: "int", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                TestRunId = table.Column<int>(type: "int", nullable: false),
                TestCaseId = table.Column<int>(type: "int", nullable: true),
                ModulePathSnapshot = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: false),
                CaseKeySnapshot = table.Column<string>(type: "nvarchar(32)", maxLength: 32, nullable: false),
                TitleSnapshot = table.Column<string>(type: "nvarchar(300)", maxLength: 300, nullable: false),
                PreconditionsSnapshot = table.Column<string>(type: "nvarchar(4000)", maxLength: 4000, nullable: true),
                StepsJsonSnapshot = table.Column<string>(type: "nvarchar(max)", nullable: false),
                PrioritySnapshot = table.Column<string>(type: "nvarchar(32)", maxLength: 32, nullable: false),
                Status = table.Column<string>(type: "nvarchar(32)", maxLength: 32, nullable: false),
                Comment = table.Column<string>(type: "nvarchar(4000)", maxLength: 4000, nullable: true),
                ExecutedByUserId = table.Column<int>(type: "int", nullable: true),
                ExecutedAt = table.Column<DateTime>(type: "datetime2", nullable: true)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_TestRunItems", x => x.Id);
                table.ForeignKey(
                    name: "FK_TestRunItems_TestCases_TestCaseId",
                    column: x => x.TestCaseId,
                    principalTable: "TestCases",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
                table.ForeignKey(
                    name: "FK_TestRunItems_TestRuns_TestRunId",
                    column: x => x.TestRunId,
                    principalTable: "TestRuns",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
                table.ForeignKey(
                    name: "FK_TestRunItems_Users_ExecutedByUserId",
                    column: x => x.ExecutedByUserId,
                    principalTable: "Users",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
            });

        migrationBuilder.CreateTable(
            name: "TestRunAttachments",
            columns: table => new
            {
                Id = table.Column<int>(type: "int", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                TestRunItemId = table.Column<int>(type: "int", nullable: false),
                OriginalFileName = table.Column<string>(type: "nvarchar(260)", maxLength: 260, nullable: false),
                StoredFileName = table.Column<string>(type: "nvarchar(128)", maxLength: 128, nullable: false),
                ContentType = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                SizeBytes = table.Column<long>(type: "bigint", nullable: false),
                UploadedByUserId = table.Column<int>(type: "int", nullable: false),
                UploadedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_TestRunAttachments", x => x.Id);
                table.ForeignKey(
                    name: "FK_TestRunAttachments_TestRunItems_TestRunItemId",
                    column: x => x.TestRunItemId,
                    principalTable: "TestRunItems",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
                table.ForeignKey(
                    name: "FK_TestRunAttachments_Users_UploadedByUserId",
                    column: x => x.UploadedByUserId,
                    principalTable: "Users",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
            });

        migrationBuilder.CreateIndex(
            name: "IX_TestRunAttachments_TestRunItemId",
            table: "TestRunAttachments",
            column: "TestRunItemId");

        migrationBuilder.CreateIndex(
            name: "IX_TestRunAttachments_UploadedByUserId",
            table: "TestRunAttachments",
            column: "UploadedByUserId");

        migrationBuilder.CreateIndex(
            name: "IX_TestRunItems_ExecutedByUserId",
            table: "TestRunItems",
            column: "ExecutedByUserId");

        migrationBuilder.CreateIndex(
            name: "IX_TestRunItems_TestCaseId",
            table: "TestRunItems",
            column: "TestCaseId");

        migrationBuilder.CreateIndex(
            name: "IX_TestRunItems_TestRunId_Status",
            table: "TestRunItems",
            columns: new[] { "TestRunId", "Status" });

        migrationBuilder.CreateIndex(
            name: "IX_TestRuns_CreatedByUserId",
            table: "TestRuns",
            column: "CreatedByUserId");

        migrationBuilder.CreateIndex(
            name: "IX_TestRuns_ProjectId_CreatedAt",
            table: "TestRuns",
            columns: new[] { "ProjectId", "CreatedAt" });

        migrationBuilder.CreateIndex(
            name: "IX_TestRuns_ProjectId_Status",
            table: "TestRuns",
            columns: new[] { "ProjectId", "Status" });
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropTable(
            name: "TestRunAttachments");

        migrationBuilder.DropTable(
            name: "TestRunItems");

        migrationBuilder.DropTable(
            name: "TestRuns");
    }
}
