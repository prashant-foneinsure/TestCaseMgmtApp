using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace TestCaseMgmt.Api.Data.Migrations;

/// <inheritdoc />
public partial class _20261207114840_AddUsernameAndOptionalEmail : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropIndex(
            name: "IX_Users_Email",
            table: "Users");

        migrationBuilder.AlterColumn<string>(
            name: "Email",
            table: "Users",
            type: "nvarchar(256)",
            maxLength: 256,
            nullable: true,
            oldClrType: typeof(string),
            oldType: "nvarchar(256)",
            oldMaxLength: 256);

        migrationBuilder.AddColumn<string>(
            name: "Username",
            table: "Users",
            type: "nvarchar(100)",
            maxLength: 100,
            nullable: false,
            defaultValue: "");

        migrationBuilder.Sql(@"
UPDATE [Users]
SET [Email] = NULL
WHERE [Email] IS NOT NULL AND LTRIM(RTRIM([Email])) = '';

UPDATE [Users]
SET [Username] = LTRIM(RTRIM([Username]))
WHERE [Username] <> LTRIM(RTRIM([Username]));

;WITH Base AS (
    SELECT
        [Id],
        CASE
            WHEN LTRIM(RTRIM(ISNULL([Username], ''))) <> '' THEN LEFT(LTRIM(RTRIM([Username])), 100)
            WHEN [Email] IS NOT NULL AND CHARINDEX('@', [Email]) > 1 THEN LEFT(LEFT([Email], CHARINDEX('@', [Email]) - 1), 100)
            WHEN [Email] IS NOT NULL AND LTRIM(RTRIM([Email])) <> '' THEN LEFT(LTRIM(RTRIM([Email])), 100)
            ELSE CONCAT('user', [Id])
        END AS BaseName
    FROM [Users]
),
Normalized AS (
    SELECT
        [Id],
        CASE
            WHEN NULLIF(LTRIM(RTRIM(BaseName)), '') IS NULL THEN CONCAT('user', [Id])
            ELSE LEFT(LTRIM(RTRIM(BaseName)), 100)
        END AS BaseName
    FROM Base
),
Ranked AS (
    SELECT
        [Id],
        BaseName,
        ROW_NUMBER() OVER (PARTITION BY LOWER(BaseName) ORDER BY [Id]) AS rn
    FROM Normalized
),
Resolved AS (
    SELECT
        [Id],
        CASE
            WHEN rn = 1 THEN BaseName
            ELSE LEFT(BaseName, CASE WHEN 100 - LEN(CONCAT('_', rn)) < 1 THEN 1 ELSE 100 - LEN(CONCAT('_', rn)) END) + CONCAT('_', rn)
        END AS FinalUsername
    FROM Ranked
)
UPDATE u
SET u.[Username] = r.FinalUsername
FROM [Users] u
INNER JOIN Resolved r ON r.[Id] = u.[Id]
WHERE LTRIM(RTRIM(ISNULL(u.[Username], ''))) = '' OR u.[Username] <> r.FinalUsername;
");

        migrationBuilder.CreateIndex(
            name: "IX_Users_Email",
            table: "Users",
            column: "Email",
            unique: true,
            filter: "[Email] IS NOT NULL");

        migrationBuilder.CreateIndex(
            name: "IX_Users_Username",
            table: "Users",
            column: "Username",
            unique: true);
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropIndex(
            name: "IX_Users_Email",
            table: "Users");

        migrationBuilder.DropIndex(
            name: "IX_Users_Username",
            table: "Users");

        migrationBuilder.DropColumn(
            name: "Username",
            table: "Users");

        migrationBuilder.Sql(@"UPDATE [Users] SET [Email] = CONCAT('user', [Id], '@local.invalid') WHERE [Email] IS NULL;");

        migrationBuilder.AlterColumn<string>(
            name: "Email",
            table: "Users",
            type: "nvarchar(256)",
            maxLength: 256,
            nullable: false,
            defaultValue: "",
            oldClrType: typeof(string),
            oldType: "nvarchar(256)",
            oldMaxLength: 256,
            oldNullable: true);

        migrationBuilder.CreateIndex(
            name: "IX_Users_Email",
            table: "Users",
            column: "Email",
            unique: true);
    }
}
