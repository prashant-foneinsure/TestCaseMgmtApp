using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace TestCaseMgmt.Api.Data.Migrations;

/// <inheritdoc />
public partial class _20261209083522_AddTestRunItemLinkedWorkItem : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.AddColumn<int>(
            name: "LinkedWorkItemId",
            table: "TestRunItems",
            type: "int",
            nullable: true);

        migrationBuilder.CreateIndex(
            name: "IX_TestRunItems_LinkedWorkItemId",
            table: "TestRunItems",
            column: "LinkedWorkItemId");

        migrationBuilder.AddForeignKey(
            name: "FK_TestRunItems_WorkItems_LinkedWorkItemId",
            table: "TestRunItems",
            column: "LinkedWorkItemId",
            principalTable: "WorkItems",
            principalColumn: "Id",
            onDelete: ReferentialAction.Restrict);
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropForeignKey(
            name: "FK_TestRunItems_WorkItems_LinkedWorkItemId",
            table: "TestRunItems");

        migrationBuilder.DropIndex(
            name: "IX_TestRunItems_LinkedWorkItemId",
            table: "TestRunItems");

        migrationBuilder.DropColumn(
            name: "LinkedWorkItemId",
            table: "TestRunItems");
    }
}
