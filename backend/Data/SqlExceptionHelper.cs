using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;

namespace TestCaseMgmt.Api.Data;

/// <summary>
/// Helpers for inspecting SQL Server database exceptions.
/// </summary>
public static class SqlExceptionHelper
{
    public static bool IsUniqueViolation(DbUpdateException ex)
    {
        return ex.InnerException is SqlException sqlEx && sqlEx.Number is 2601 or 2627;
    }
}
