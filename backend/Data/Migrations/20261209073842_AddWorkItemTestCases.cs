using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace TestCaseMgmt.Api.Data.Migrations;

/// <inheritdoc />
public partial class _20261209073842_AddWorkItemTestCases : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.CreateTable(
            name: "WorkItemTestCases",
            columns: table => new
            {
                WorkItemId = table.Column<int>(type: "int", nullable: false),
                TestCaseId = table.Column<int>(type: "int", nullable: false),
                CreatedByUserId = table.Column<int>(type: "int", nullable: false),
                CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_WorkItemTestCases", x => new { x.WorkItemId, x.TestCaseId });
                table.ForeignKey(
                    name: "FK_WorkItemTestCases_TestCases_TestCaseId",
                    column: x => x.TestCaseId,
                    principalTable: "TestCases",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
                table.ForeignKey(
                    name: "FK_WorkItemTestCases_Users_CreatedByUserId",
                    column: x => x.CreatedByUserId,
                    principalTable: "Users",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
                table.ForeignKey(
                    name: "FK_WorkItemTestCases_WorkItems_WorkItemId",
                    column: x => x.WorkItemId,
                    principalTable: "WorkItems",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
            });

        migrationBuilder.CreateIndex(
            name: "IX_WorkItemTestCases_CreatedByUserId",
            table: "WorkItemTestCases",
            column: "CreatedByUserId");

        migrationBuilder.CreateIndex(
            name: "IX_WorkItemTestCases_TestCaseId",
            table: "WorkItemTestCases",
            column: "TestCaseId");
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropTable(
            name: "WorkItemTestCases");
    }
}
