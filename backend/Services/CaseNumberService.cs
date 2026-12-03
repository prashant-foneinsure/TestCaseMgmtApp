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
    public async Task<(int CaseNumber, string CaseKey)> AllocateNextCaseKeyAsync(
        int projectId,
        string projectCode,
        CancellationToken ct = default)
    {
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
                SET NextCaseNumber = NextCaseNumber + 1
                OUTPUT DELETED.NextCaseNumber
                WHERE Id = @projectId AND DeletedAt IS NULL;
                """;

            command.Parameters.Add(new SqlParameter("@projectId", SqlDbType.Int) { Value = projectId });

            var result = await command.ExecuteScalarAsync(ct);
            if (result is null || result == DBNull.Value)
            {
                throw new InvalidOperationException($"Project {projectId} was not found or is deleted.");
            }

            var caseNumber = Convert.ToInt32(result);
            return (caseNumber, $"{projectCode}-{caseNumber}");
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
