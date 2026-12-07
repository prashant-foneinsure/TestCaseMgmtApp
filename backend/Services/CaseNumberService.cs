using System.Data;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using TestCaseMgmt.Api.Data;

namespace TestCaseMgmt.Api.Services;

/// <summary>
/// Allocates concurrency-safe sequential test case numbers and keys using an atomic SQL UPDATE.
/// </summary>
public sealed class CaseNumberService(AppDbContext db)
{
    public Task<(int CaseNumber, string CaseKey)> AllocateNextCaseKeyAsync(
        int projectId,
        string projectCode,
        CancellationToken ct = default) =>
        AllocateSingleAsync(projectId, projectCode, ct);

    private async Task<(int CaseNumber, string CaseKey)> AllocateSingleAsync(
        int projectId,
        string projectCode,
        CancellationToken ct)
    {
        var startNumber = await AllocateCaseNumberRangeAsync(projectId, 1, ct);
        return (startNumber, $"{projectCode}-{startNumber}");
    }

    public async Task<int> AllocateCaseNumberRangeAsync(
        int projectId,
        int count,
        CancellationToken ct = default)
    {
        if (count <= 0)
        {
            throw new ArgumentOutOfRangeException(nameof(count), "Count must be greater than zero.");
        }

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
            command.CommandText = """
                UPDATE Projects
                SET NextCaseNumber = NextCaseNumber + @count
                OUTPUT DELETED.NextCaseNumber
                WHERE Id = @projectId AND DeletedAt IS NULL;
                """;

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
