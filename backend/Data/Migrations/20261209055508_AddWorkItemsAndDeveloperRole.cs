using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace TestCaseMgmt.Api.Data.Migrations;

/// <inheritdoc />
public partial class _20261209055508_AddWorkItemsAndDeveloperRole : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.AddColumn<int>(
            name: "NextWorkItemNumber",
            table: "Projects",
            type: "int",
            nullable: false,
            defaultValue: 1);

        migrationBuilder.CreateTable(
            name: "WorkItems",
            columns: table => new
            {
                Id = table.Column<int>(type: "int", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                ProjectId = table.Column<int>(type: "int", nullable: false),
                WorkItemNumber = table.Column<int>(type: "int", nullable: false),
                WorkItemKey = table.Column<string>(type: "nvarchar(32)", maxLength: 32, nullable: false),
                Type = table.Column<string>(type: "nvarchar(32)", maxLength: 32, nullable: false),
                ParentId = table.Column<int>(type: "int", nullable: true),
                Title = table.Column<string>(type: "nvarchar(300)", maxLength: 300, nullable: false),
                Description = table.Column<string>(type: "nvarchar(max)", nullable: true),
                AcceptanceCriteria = table.Column<string>(type: "nvarchar(max)", nullable: true),
                Status = table.Column<string>(type: "nvarchar(32)", maxLength: 32, nullable: false, defaultValue: "Backlog"),
                Priority = table.Column<string>(type: "nvarchar(32)", maxLength: 32, nullable: false, defaultValue: "Medium"),
                AssigneeUserId = table.Column<int>(type: "int", nullable: true),
                CreatedByUserId = table.Column<int>(type: "int", nullable: false),
                UpdatedByUserId = table.Column<int>(type: "int", nullable: false),
                RowVersion = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false),
                CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                DeletedAt = table.Column<DateTime>(type: "datetime2", nullable: true)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_WorkItems", x => x.Id);
                table.ForeignKey(
                    name: "FK_WorkItems_Projects_ProjectId",
                    column: x => x.ProjectId,
                    principalTable: "Projects",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
                table.ForeignKey(
                    name: "FK_WorkItems_Users_AssigneeUserId",
                    column: x => x.AssigneeUserId,
                    principalTable: "Users",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
                table.ForeignKey(
                    name: "FK_WorkItems_Users_CreatedByUserId",
                    column: x => x.CreatedByUserId,
                    principalTable: "Users",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
                table.ForeignKey(
                    name: "FK_WorkItems_Users_UpdatedByUserId",
                    column: x => x.UpdatedByUserId,
                    principalTable: "Users",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
                table.ForeignKey(
                    name: "FK_WorkItems_WorkItems_ParentId",
                    column: x => x.ParentId,
                    principalTable: "WorkItems",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
            });

        migrationBuilder.CreateTable(
            name: "WorkItemComments",
            columns: table => new
            {
                Id = table.Column<int>(type: "int", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                WorkItemId = table.Column<int>(type: "int", nullable: false),
                AuthorUserId = table.Column<int>(type: "int", nullable: false),
                Body = table.Column<string>(type: "nvarchar(max)", nullable: false),
                CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                DeletedAt = table.Column<DateTime>(type: "datetime2", nullable: true)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_WorkItemComments", x => x.Id);
                table.ForeignKey(
                    name: "FK_WorkItemComments_Users_AuthorUserId",
                    column: x => x.AuthorUserId,
                    principalTable: "Users",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
                table.ForeignKey(
                    name: "FK_WorkItemComments_WorkItems_WorkItemId",
                    column: x => x.WorkItemId,
                    principalTable: "WorkItems",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
            });

        migrationBuilder.CreateTable(
            name: "WorkItemHistory",
            columns: table => new
            {
                Id = table.Column<int>(type: "int", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                WorkItemId = table.Column<int>(type: "int", nullable: false),
                ChangedByUserId = table.Column<int>(type: "int", nullable: false),
                ChangedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                FieldName = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                OldValue = table.Column<string>(type: "nvarchar(max)", nullable: true),
                NewValue = table.Column<string>(type: "nvarchar(max)", nullable: true),
                Summary = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_WorkItemHistory", x => x.Id);
                table.ForeignKey(
                    name: "FK_WorkItemHistory_Users_ChangedByUserId",
                    column: x => x.ChangedByUserId,
                    principalTable: "Users",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
                table.ForeignKey(
                    name: "FK_WorkItemHistory_WorkItems_WorkItemId",
                    column: x => x.WorkItemId,
                    principalTable: "WorkItems",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
            });

        migrationBuilder.CreateIndex(
            name: "IX_WorkItemComments_AuthorUserId",
            table: "WorkItemComments",
            column: "AuthorUserId");

        migrationBuilder.CreateIndex(
            name: "IX_WorkItemComments_WorkItemId_CreatedAt",
            table: "WorkItemComments",
            columns: new[] { "WorkItemId", "CreatedAt" });

        migrationBuilder.CreateIndex(
            name: "IX_WorkItemHistory_ChangedByUserId",
            table: "WorkItemHistory",
            column: "ChangedByUserId");

        migrationBuilder.CreateIndex(
            name: "IX_WorkItemHistory_WorkItemId_ChangedAt",
            table: "WorkItemHistory",
            columns: new[] { "WorkItemId", "ChangedAt" });

        migrationBuilder.CreateIndex(
            name: "IX_WorkItems_AssigneeUserId",
            table: "WorkItems",
            column: "AssigneeUserId");

        migrationBuilder.CreateIndex(
            name: "IX_WorkItems_CreatedByUserId",
            table: "WorkItems",
            column: "CreatedByUserId");

        migrationBuilder.CreateIndex(
            name: "IX_WorkItems_ParentId",
            table: "WorkItems",
            column: "ParentId");

        migrationBuilder.CreateIndex(
            name: "IX_WorkItems_ProjectId_AssigneeUserId",
            table: "WorkItems",
            columns: new[] { "ProjectId", "AssigneeUserId" });

        migrationBuilder.CreateIndex(
            name: "IX_WorkItems_ProjectId_ParentId",
            table: "WorkItems",
            columns: new[] { "ProjectId", "ParentId" });

        migrationBuilder.CreateIndex(
            name: "IX_WorkItems_ProjectId_Status",
            table: "WorkItems",
            columns: new[] { "ProjectId", "Status" });

        migrationBuilder.CreateIndex(
            name: "IX_WorkItems_ProjectId_Type",
            table: "WorkItems",
            columns: new[] { "ProjectId", "Type" });

        migrationBuilder.CreateIndex(
            name: "IX_WorkItems_ProjectId_WorkItemKey",
            table: "WorkItems",
            columns: new[] { "ProjectId", "WorkItemKey" });

        migrationBuilder.CreateIndex(
            name: "IX_WorkItems_ProjectId_WorkItemNumber",
            table: "WorkItems",
            columns: new[] { "ProjectId", "WorkItemNumber" },
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_WorkItems_UpdatedByUserId",
            table: "WorkItems",
            column: "UpdatedByUserId");

        migrationBuilder.Sql(@"
UPDATE [TestCases]
SET [CaseKey] = CONCAT(
    LEFT([CaseKey], LEN([CaseKey]) - LEN(CAST([CaseNumber] AS NVARCHAR(20)))),
    'TC',
    CAST([CaseNumber] AS NVARCHAR(20)))
WHERE [CaseKey] LIKE CONCAT('%-', CAST([CaseNumber] AS NVARCHAR(20)))
  AND [CaseKey] NOT LIKE CONCAT('%-TC', CAST([CaseNumber] AS NVARCHAR(20)));
");
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.Sql(@"
UPDATE [TestCases]
SET [CaseKey] = CONCAT(
    LEFT([CaseKey], LEN([CaseKey]) - LEN(CONCAT('TC', CAST([CaseNumber] AS NVARCHAR(20))))),
    CAST([CaseNumber] AS NVARCHAR(20)))
WHERE [CaseKey] LIKE CONCAT('%-TC', CAST([CaseNumber] AS NVARCHAR(20)));
");

        migrationBuilder.DropTable(
            name: "WorkItemComments");

        migrationBuilder.DropTable(
            name: "WorkItemHistory");

        migrationBuilder.DropTable(
            name: "WorkItems");

        migrationBuilder.DropColumn(
            name: "NextWorkItemNumber",
            table: "Projects");
    }
}
