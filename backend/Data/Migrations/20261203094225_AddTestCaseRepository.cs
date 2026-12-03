using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace TestCaseMgmt.Api.Data.Migrations;

/// <inheritdoc />
public partial class _20261203094225_AddTestCaseRepository : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.CreateTable(
            name: "TestCases",
            columns: table => new
            {
                Id = table.Column<int>(type: "int", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                ProjectId = table.Column<int>(type: "int", nullable: false),
                ModuleId = table.Column<int>(type: "int", nullable: false),
                CaseNumber = table.Column<int>(type: "int", nullable: false),
                CaseKey = table.Column<string>(type: "nvarchar(32)", maxLength: 32, nullable: false),
                Title = table.Column<string>(type: "nvarchar(300)", maxLength: 300, nullable: false),
                Preconditions = table.Column<string>(type: "nvarchar(4000)", maxLength: 4000, nullable: true),
                Priority = table.Column<string>(type: "nvarchar(32)", maxLength: 32, nullable: false),
                Type = table.Column<string>(type: "nvarchar(32)", maxLength: 32, nullable: false),
                AutomationStatus = table.Column<string>(type: "nvarchar(32)", maxLength: 32, nullable: false),
                Tags = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: true),
                Version = table.Column<int>(type: "int", nullable: false, defaultValue: 1),
                RowVersion = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false),
                CreatedByUserId = table.Column<int>(type: "int", nullable: false),
                UpdatedByUserId = table.Column<int>(type: "int", nullable: false),
                CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                DeletedAt = table.Column<DateTime>(type: "datetime2", nullable: true)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_TestCases", x => x.Id);
                table.ForeignKey(
                    name: "FK_TestCases_Modules_ModuleId",
                    column: x => x.ModuleId,
                    principalTable: "Modules",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
                table.ForeignKey(
                    name: "FK_TestCases_Projects_ProjectId",
                    column: x => x.ProjectId,
                    principalTable: "Projects",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
                table.ForeignKey(
                    name: "FK_TestCases_Users_CreatedByUserId",
                    column: x => x.CreatedByUserId,
                    principalTable: "Users",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
                table.ForeignKey(
                    name: "FK_TestCases_Users_UpdatedByUserId",
                    column: x => x.UpdatedByUserId,
                    principalTable: "Users",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
            });

        migrationBuilder.CreateTable(
            name: "TestCaseHistory",
            columns: table => new
            {
                Id = table.Column<int>(type: "int", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                TestCaseId = table.Column<int>(type: "int", nullable: false),
                Version = table.Column<int>(type: "int", nullable: false),
                ChangedByUserId = table.Column<int>(type: "int", nullable: false),
                ChangedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                Summary = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: false),
                SnapshotJson = table.Column<string>(type: "nvarchar(max)", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_TestCaseHistory", x => x.Id);
                table.ForeignKey(
                    name: "FK_TestCaseHistory_TestCases_TestCaseId",
                    column: x => x.TestCaseId,
                    principalTable: "TestCases",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
                table.ForeignKey(
                    name: "FK_TestCaseHistory_Users_ChangedByUserId",
                    column: x => x.ChangedByUserId,
                    principalTable: "Users",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
            });

        migrationBuilder.CreateTable(
            name: "TestSteps",
            columns: table => new
            {
                Id = table.Column<int>(type: "int", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                TestCaseId = table.Column<int>(type: "int", nullable: false),
                StepNumber = table.Column<int>(type: "int", nullable: false),
                Action = table.Column<string>(type: "nvarchar(2000)", maxLength: 2000, nullable: false),
                TestData = table.Column<string>(type: "nvarchar(2000)", maxLength: 2000, nullable: true),
                ExpectedResult = table.Column<string>(type: "nvarchar(2000)", maxLength: 2000, nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_TestSteps", x => x.Id);
                table.ForeignKey(
                    name: "FK_TestSteps_TestCases_TestCaseId",
                    column: x => x.TestCaseId,
                    principalTable: "TestCases",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
            });

        migrationBuilder.CreateIndex(
            name: "IX_TestCaseHistory_ChangedByUserId",
            table: "TestCaseHistory",
            column: "ChangedByUserId");

        migrationBuilder.CreateIndex(
            name: "IX_TestCaseHistory_TestCaseId_Version",
            table: "TestCaseHistory",
            columns: new[] { "TestCaseId", "Version" });

        migrationBuilder.CreateIndex(
            name: "IX_TestCases_CreatedByUserId",
            table: "TestCases",
            column: "CreatedByUserId");

        migrationBuilder.CreateIndex(
            name: "IX_TestCases_ModuleId",
            table: "TestCases",
            column: "ModuleId");

        migrationBuilder.CreateIndex(
            name: "IX_TestCases_ProjectId_CaseKey",
            table: "TestCases",
            columns: new[] { "ProjectId", "CaseKey" });

        migrationBuilder.CreateIndex(
            name: "IX_TestCases_ProjectId_CaseNumber",
            table: "TestCases",
            columns: new[] { "ProjectId", "CaseNumber" },
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_TestCases_ProjectId_ModuleId",
            table: "TestCases",
            columns: new[] { "ProjectId", "ModuleId" });

        migrationBuilder.CreateIndex(
            name: "IX_TestCases_UpdatedByUserId",
            table: "TestCases",
            column: "UpdatedByUserId");

        migrationBuilder.CreateIndex(
            name: "IX_TestSteps_TestCaseId_StepNumber",
            table: "TestSteps",
            columns: new[] { "TestCaseId", "StepNumber" });
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropTable(
            name: "TestCaseHistory");

        migrationBuilder.DropTable(
            name: "TestSteps");

        migrationBuilder.DropTable(
            name: "TestCases");
    }
}
