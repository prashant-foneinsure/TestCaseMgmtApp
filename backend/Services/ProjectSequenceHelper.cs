using System.Data;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using TestCaseMgmt.Api.Data;

namespace TestCaseMgmt.Api.Services;

internal enum ProjectSequenceKind
{
    TestCase,
    WorkItem
}

/// <summary>
/// Executes atomic, transaction-aware project sequence increments in SQL Server.
/// </summary>
internal static class ProjectSequenceHelper
{
    private const string IncrementCaseNumberSql = """
        UPDATE Projects
        SET NextCaseNumber = NextCaseNumber + @count
        OUTPUT DELETED.NextCaseNumber
        WHERE Id = @projectId AND DeletedAt IS NULL;
        """;

    private const string IncrementWorkItemNumberSql = """
        UPDATE Projects
        SET NextWorkItemNumber = NextWorkItemNumber + @count
        OUTPUT DELETED.NextWorkItemNumber
        WHERE Id = @projectId AND DeletedAt IS NULL;
        """;

    public static async Task<int> AllocateRangeAsync(
        AppDbContext db,
        ProjectSequenceKind kind,
        int projectId,
        int count,
        CancellationToken ct = default)
    {
        if (count <= 0)
        {
            throw new ArgumentOutOfRangeException(nameof(count), "Count must be greater than zero.");
        }

        var sql = kind switch
        {
            ProjectSequenceKind.TestCase => IncrementCaseNumberSql,
            ProjectSequenceKind.WorkItem => IncrementWorkItemNumberSql,
            _ => throw new ArgumentOutOfRangeException(nameof(kind))
        };

        var connection = db.Database.GetDbConnection();
        var shouldClose = connection.State != ConnectionState.Open;
        if (shouldClose)
        {
            await connection.OpenAsync(ct);
        }

        try
        {
            await using var command = connection.CreateCommand();
            command.Transaction = db.Database.CurrentTransaction?.GetDbTransaction();
            command.CommandText = sql;

            command.Parameters.Add(new SqlParameter("@projectId", SqlDbType.Int) { Value = projectId });
            command.Parameters.Add(new SqlParameter("@count", SqlDbType.Int) { Value = count });

            var result = await command.ExecuteScalarAsync(ct);
            if (result is null || result == DBNull.Value)
            {
                throw new InvalidOperationException($"Project {projectId} was not found or is deleted.");
            }

            return Convert.ToInt32(result);
        }
        finally
        {
            if (shouldClose)
            {
                await connection.CloseAsync();
            }
        }
    }
}
