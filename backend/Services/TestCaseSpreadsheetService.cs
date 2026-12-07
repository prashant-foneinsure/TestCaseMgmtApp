using System.Globalization;
using System.Text;
using ClosedXML.Excel;
using CsvHelper;
using CsvHelper.Configuration;
using TestCaseMgmt.Api.Contracts;
using TestCaseMgmt.Api.Domain;
using TestCaseMgmt.Api.Domain.Entities;

namespace TestCaseMgmt.Api.Services;

/// <summary>
/// Serializes and parses test cases to/from Excel (.xlsx) and CSV spreadsheets.
/// Uses multi-row grouping: first row carries test case metadata (+ optional step 1),
/// and subsequent rows with blank Title append additional steps.
/// </summary>
public sealed class TestCaseSpreadsheetService
{
    private static readonly string[] ExportHeaders =
    [
        "CaseKey",
        "ModulePath",
        "Title",
        "Preconditions",
        "Priority",
        "Type",
        "AutomationStatus",
        "Tags",
        "StepNumber",
        "StepAction",
        "StepTestData",
        "StepExpectedResult"
    ];

    public sealed record ExportRow(
        string CaseKey,
        string ModulePath,
        string Title,
        string? Preconditions,
        string Priority,
        string Type,
        string AutomationStatus,
        string Tags,
        int? StepNumber,
        string? StepAction,
        string? StepTestData,
        string? StepExpectedResult);

    public sealed record SpreadsheetParseResult(
        IReadOnlyList<TestCaseBulkImportService.BulkImportRowInput> Cases,
        IReadOnlyList<BulkImportRowErrorDto> Errors,
        int TotalDataRows);

    public List<ExportRow> BuildExportRows(
        IReadOnlyList<TestCase> testCases,
        IReadOnlyDictionary<int, string> modulePaths)
    {
        var rows = new List<ExportRow>();
        foreach (var tc in testCases)
        {
            var modulePath = modulePaths.GetValueOrDefault(tc.ModuleId, string.Empty);
            var tags = string.Join(", ", TestCaseHelper.ParseTags(tc.Tags));
            var orderedSteps = tc.Steps.OrderBy(s => s.StepNumber).ToList();

            if (orderedSteps.Count == 0)
            {
                rows.Add(new ExportRow(
                    tc.CaseKey,
                    modulePath,
                    tc.Title,
                    tc.Preconditions,
                    tc.Priority.ToString(),
                    tc.Type.ToString(),
                    tc.AutomationStatus.ToString(),
                    tags,
                    null,
                    null,
                    null,
                    null));
                continue;
            }

            for (var i = 0; i < orderedSteps.Count; i++)
            {
                var step = orderedSteps[i];
                if (i == 0)
                {
                    rows.Add(new ExportRow(
                        tc.CaseKey,
                        modulePath,
                        tc.Title,
                        tc.Preconditions,
                        tc.Priority.ToString(),
                        tc.Type.ToString(),
                        tc.AutomationStatus.ToString(),
                        tags,
                        step.StepNumber,
                        step.Action,
                        step.TestData,
                        step.ExpectedResult));
                }
                else
                {
                    rows.Add(new ExportRow(
                        string.Empty,
                        string.Empty,
                        string.Empty,
                        null,
                        string.Empty,
                        string.Empty,
                        string.Empty,
                        string.Empty,
                        step.StepNumber,
                        step.Action,
                        step.TestData,
                        step.ExpectedResult));
                }
            }
        }

        return rows;
    }

    public List<ExportRow> BuildTemplateRows()
    {
        return
        [
            new ExportRow(
                string.Empty,
                "Authentication / Login",
                "Verify login succeeds with valid credentials",
                "User account exists and is active.",
                nameof(TestCasePriority.High),
                nameof(TestCaseType.Smoke),
                nameof(AutomationStatus.Automated),
                "auth, smoke",
                1,
                "Navigate to /login and enter valid email and password",
                "user@example.com / Secret@123",
                "User is redirected to /projects dashboard."),
            new ExportRow(
                string.Empty,
                string.Empty,
                string.Empty,
                null,
                string.Empty,
                string.Empty,
                string.Empty,
                string.Empty,
                2,
                "Verify user initials appear in top navigation bar",
                null,
                "Top bar displays authenticated user name and role."),
            new ExportRow(
                string.Empty,
                "Authentication / Password Reset",
                "Reject login with invalid password",
                null,
                nameof(TestCasePriority.Medium),
                nameof(TestCaseType.Security),
                nameof(AutomationStatus.Manual),
                "auth, negative",
                1,
                "Submit login form with incorrect password",
                "user@example.com / WrongPass",
                "API returns 401 and displays invalid credentials message.")
        ];
    }

    public byte[] ExportXlsx(IReadOnlyList<ExportRow> rows, string sheetName = "TestCases")
    {
        using var workbook = new XLWorkbook();
        var worksheet = workbook.Worksheets.Add(sheetName);

        for (var col = 0; col < ExportHeaders.Length; col++)
        {
            var cell = worksheet.Cell(1, col + 1);
            cell.Value = ExportHeaders[col];
            cell.Style.Font.Bold = true;
            cell.Style.Fill.BackgroundColor = XLColor.FromHtml("#EEF2FF");
            cell.Style.Font.FontColor = XLColor.FromHtml("#1E1B4B");
            cell.Style.Border.BottomBorder = XLBorderStyleValues.Thin;
            cell.Style.Border.BottomBorderColor = XLColor.FromHtml("#C7D2FE");
        }

        for (var r = 0; r < rows.Count; r++)
        {
            var row = rows[r];
            var xlRow = r + 2;

            worksheet.Cell(xlRow, 1).Value = row.CaseKey;
            worksheet.Cell(xlRow, 2).Value = row.ModulePath;
            worksheet.Cell(xlRow, 3).Value = row.Title;
            worksheet.Cell(xlRow, 4).Value = row.Preconditions ?? string.Empty;
            worksheet.Cell(xlRow, 5).Value = row.Priority;
            worksheet.Cell(xlRow, 6).Value = row.Type;
            worksheet.Cell(xlRow, 7).Value = row.AutomationStatus;
            worksheet.Cell(xlRow, 8).Value = row.Tags;
            if (row.StepNumber.HasValue)
            {
                worksheet.Cell(xlRow, 9).Value = row.StepNumber.Value;
            }
            worksheet.Cell(xlRow, 10).Value = row.StepAction ?? string.Empty;
            worksheet.Cell(xlRow, 11).Value = row.StepTestData ?? string.Empty;
            worksheet.Cell(xlRow, 12).Value = row.StepExpectedResult ?? string.Empty;

            worksheet.Row(xlRow).Style.Alignment.Vertical = XLAlignmentVerticalValues.Top;
            worksheet.Row(xlRow).Style.Alignment.WrapText = true;
        }

        worksheet.SheetView.FreezeRows(1);
        if (rows.Count > 0)
        {
            worksheet.Range(1, 1, rows.Count + 1, ExportHeaders.Length).SetAutoFilter();
        }

        var widths = new double[] { 14, 34, 42, 34, 12, 14, 18, 22, 12, 42, 28, 42 };
        for (var col = 0; col < widths.Length; col++)
        {
            worksheet.Column(col + 1).Width = widths[col];
        }

        using var ms = new MemoryStream();
        workbook.SaveAs(ms);
        return ms.ToArray();
    }

    public byte[] ExportCsv(IReadOnlyList<ExportRow> rows)
    {
        using var ms = new MemoryStream();
        using var writer = new StreamWriter(ms, new UTF8Encoding(encoderShouldEmitUTF8Identifier: true));
        using var csv = new CsvWriter(writer, new CsvConfiguration(CultureInfo.InvariantCulture));

        foreach (var header in ExportHeaders)
        {
            csv.WriteField(header);
        }
        csv.NextRecord();

        foreach (var row in rows)
        {
            csv.WriteField(row.CaseKey);
            csv.WriteField(row.ModulePath);
            csv.WriteField(row.Title);
            csv.WriteField(row.Preconditions ?? string.Empty);
            csv.WriteField(row.Priority);
            csv.WriteField(row.Type);
            csv.WriteField(row.AutomationStatus);
            csv.WriteField(row.Tags);
            csv.WriteField(row.StepNumber?.ToString(CultureInfo.InvariantCulture) ?? string.Empty);
            csv.WriteField(row.StepAction ?? string.Empty);
            csv.WriteField(row.StepTestData ?? string.Empty);
            csv.WriteField(row.StepExpectedResult ?? string.Empty);
            csv.NextRecord();
        }

        writer.Flush();
        return ms.ToArray();
    }

    public SpreadsheetParseResult ParseXlsx(Stream stream)
    {
        using var workbook = new XLWorkbook(stream);
        var worksheet = workbook.Worksheets.FirstOrDefault(ws =>
            string.Equals(ws.Name, "TestCases", StringComparison.OrdinalIgnoreCase))
            ?? workbook.Worksheets.FirstOrDefault();

        if (worksheet is null)
        {
            return new SpreadsheetParseResult(
                [],
                [new BulkImportRowErrorDto(1, null, "Workbook contains no worksheets.")],
                0);
        }

        var range = worksheet.RangeUsed();
        if (range is null)
        {
            return new SpreadsheetParseResult(
                [],
                [new BulkImportRowErrorDto(1, null, "Worksheet is empty.")],
                0);
        }

        var firstRow = range.FirstRow().RowNumber();
        var lastRow = range.LastRow().RowNumber();
        var firstCol = range.FirstColumn().ColumnNumber();
        var lastCol = range.LastColumn().ColumnNumber();

        var headerMap = new Dictionary<string, int>(StringComparer.Ordinal);
        for (var col = firstCol; col <= lastCol; col++)
        {
            var rawHeader = worksheet.Cell(firstRow, col).GetFormattedString().Trim();
            var normalized = NormalizeHeader(rawHeader);
            if (!string.IsNullOrEmpty(normalized) && !headerMap.ContainsKey(normalized))
            {
                headerMap[normalized] = col;
            }
        }

        var rawRows = new List<RawSpreadsheetRow>();
        for (var r = firstRow + 1; r <= lastRow; r++)
        {
            string GetCell(params string[] aliases)
            {
                foreach (var alias in aliases)
                {
                    if (headerMap.TryGetValue(alias, out var colIdx))
                    {
                        return worksheet.Cell(r, colIdx).GetFormattedString().Trim();
                    }
                }
                return string.Empty;
            }

            rawRows.Add(new RawSpreadsheetRow(
                r,
                GetCell("modulepath", "module"),
                GetCell("title", "testcasetitle", "casename"),
                GetCell("preconditions", "precondition"),
                GetCell("priority"),
                GetCell("type", "testcasetype"),
                GetCell("automationstatus", "automation"),
                GetCell("tags", "tag"),
                GetCell("stepaction", "action"),
                GetCell("steptestdata", "testdata"),
                GetCell("stepexpectedresult", "expectedresult", "expected")));
        }

        return ParseNormalizedRows(headerMap.Keys, rawRows);
    }

    public SpreadsheetParseResult ParseCsv(Stream stream)
    {
        using var reader = new StreamReader(stream, Encoding.UTF8, detectEncodingFromByteOrderMarks: true, leaveOpen: true);
        var config = new CsvConfiguration(CultureInfo.InvariantCulture)
        {
            HasHeaderRecord = true,
            TrimOptions = TrimOptions.Trim,
            IgnoreBlankLines = false,
            MissingFieldFound = null
        };

        using var csv = new CsvReader(reader, config);
        if (!csv.Read() || !csv.ReadHeader() || csv.HeaderRecord is null)
        {
            return new SpreadsheetParseResult(
                [],
                [new BulkImportRowErrorDto(1, null, "CSV file is empty or missing a header row.")],
                0);
        }

        var headerMap = new Dictionary<string, int>(StringComparer.Ordinal);
        for (var i = 0; i < csv.HeaderRecord.Length; i++)
        {
            var normalized = NormalizeHeader(csv.HeaderRecord[i]);
            if (!string.IsNullOrEmpty(normalized) && !headerMap.ContainsKey(normalized))
            {
                headerMap[normalized] = i;
            }
        }

        var rawRows = new List<RawSpreadsheetRow>();
        var rowNumber = 1;
        while (csv.Read())
        {
            rowNumber++;
            string GetField(params string[] aliases)
            {
                foreach (var alias in aliases)
                {
                    if (headerMap.TryGetValue(alias, out var idx))
                    {
                        return (csv.GetField(idx) ?? string.Empty).Trim();
                    }
                }
                return string.Empty;
            }

            rawRows.Add(new RawSpreadsheetRow(
                rowNumber,
                GetField("modulepath", "module"),
                GetField("title", "testcasetitle", "casename"),
                GetField("preconditions", "precondition"),
                GetField("priority"),
                GetField("type", "testcasetype"),
                GetField("automationstatus", "automation"),
                GetField("tags", "tag"),
                GetField("stepaction", "action"),
                GetField("steptestdata", "testdata"),
                GetField("stepexpectedresult", "expectedresult", "expected")));
        }

        return ParseNormalizedRows(headerMap.Keys, rawRows);
    }

    private static SpreadsheetParseResult ParseNormalizedRows(
        IEnumerable<string> normalizedHeaders,
        IReadOnlyList<RawSpreadsheetRow> rawRows)
    {
        var errors = new List<BulkImportRowErrorDto>();
        var headerSet = new HashSet<string>(normalizedHeaders, StringComparer.Ordinal);

        if (!headerSet.Contains("title") && !headerSet.Contains("testcasetitle") && !headerSet.Contains("casename"))
        {
            errors.Add(new BulkImportRowErrorDto(
                1,
                "Title",
                "Missing required 'Title' column in header row."));
            return new SpreadsheetParseResult([], errors, 0);
        }

        var cases = new List<TestCaseBulkImportService.BulkImportRowInput>();
        CaseAccumulator? currentCase = null;
        var nonEmptyRowCount = 0;

        foreach (var row in rawRows)
        {
            if (row.IsCompletelyBlank)
            {
                continue;
            }

            nonEmptyRowCount++;

            var hasStepContent =
                !string.IsNullOrEmpty(row.StepAction) ||
                !string.IsNullOrEmpty(row.StepTestData) ||
                !string.IsNullOrEmpty(row.StepExpectedResult);

            if (!string.IsNullOrEmpty(row.Title))
            {
                if (currentCase is not null)
                {
                    cases.Add(currentCase.ToInput());
                }

                var priority = ParseOptionalEnum<TestCasePriority>(row.Priority, row.RowNumber, "Priority", errors);
                var type = ParseOptionalEnum<TestCaseType>(row.Type, row.RowNumber, "Type", errors);
                var automation = ParseOptionalEnum<AutomationStatus>(row.AutomationStatus, row.RowNumber, "AutomationStatus", errors);
                var tags = string.IsNullOrWhiteSpace(row.Tags)
                    ? null
                    : row.Tags.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);

                currentCase = new CaseAccumulator(
                    row.RowNumber,
                    string.IsNullOrWhiteSpace(row.ModulePath) ? null : row.ModulePath,
                    row.Title,
                    string.IsNullOrWhiteSpace(row.Preconditions) ? null : row.Preconditions,
                    priority,
                    type,
                    automation,
                    tags);

                if (hasStepContent)
                {
                    AppendStep(currentCase, row, errors);
                }
            }
            else
            {
                var hasMetadataWithoutTitle =
                    !string.IsNullOrEmpty(row.ModulePath) ||
                    !string.IsNullOrEmpty(row.Preconditions) ||
                    !string.IsNullOrEmpty(row.Priority) ||
                    !string.IsNullOrEmpty(row.Type) ||
                    !string.IsNullOrEmpty(row.AutomationStatus) ||
                    !string.IsNullOrEmpty(row.Tags);

                if (hasMetadataWithoutTitle)
                {
                    errors.Add(new BulkImportRowErrorDto(
                        row.RowNumber,
                        "Title",
                        "Title is required on a new test case row. Leave metadata columns blank for continuation step rows."));
                    continue;
                }

                if (!hasStepContent)
                {
                    continue;
                }

                if (currentCase is null)
                {
                    errors.Add(new BulkImportRowErrorDto(
                        row.RowNumber,
                        "Title",
                        "Step row appears before any test case row with a Title."));
                    continue;
                }

                AppendStep(currentCase, row, errors);
            }
        }

        if (currentCase is not null)
        {
            cases.Add(currentCase.ToInput());
        }

        if (nonEmptyRowCount == 0 && errors.Count == 0)
        {
            errors.Add(new BulkImportRowErrorDto(2, null, "Spreadsheet contains no data rows."));
        }

        return new SpreadsheetParseResult(cases, errors, nonEmptyRowCount);
    }

    private static void AppendStep(
        CaseAccumulator currentCase,
        RawSpreadsheetRow row,
        List<BulkImportRowErrorDto> errors)
    {
        var hasError = false;
        if (string.IsNullOrWhiteSpace(row.StepAction))
        {
            errors.Add(new BulkImportRowErrorDto(row.RowNumber, "StepAction", "StepAction is required when adding a test step."));
            hasError = true;
        }

        if (string.IsNullOrWhiteSpace(row.StepExpectedResult))
        {
            errors.Add(new BulkImportRowErrorDto(row.RowNumber, "StepExpectedResult", "StepExpectedResult is required when adding a test step."));
            hasError = true;
        }

        if (!hasError)
        {
            currentCase.Steps.Add(new TestStepRequest(
                row.StepAction,
                string.IsNullOrWhiteSpace(row.StepTestData) ? null : row.StepTestData,
                row.StepExpectedResult));
        }
    }

    private static TEnum? ParseOptionalEnum<TEnum>(
        string raw,
        int rowNumber,
        string fieldName,
        List<BulkImportRowErrorDto> errors)
        where TEnum : struct, Enum
    {
        if (string.IsNullOrWhiteSpace(raw))
        {
            return null;
        }

        // Normalize spaces/hyphens so "To Be Automated" matches "ToBeAutomated".
        var compact = raw.Replace(" ", string.Empty, StringComparison.Ordinal)
            .Replace("_", string.Empty, StringComparison.Ordinal)
            .Replace("-", string.Empty, StringComparison.Ordinal);

        if (Enum.TryParse<TEnum>(compact, ignoreCase: true, out var parsed) && Enum.IsDefined(parsed))
        {
            return parsed;
        }

        var allowed = string.Join(", ", Enum.GetNames<TEnum>());
        errors.Add(new BulkImportRowErrorDto(
            rowNumber,
            fieldName,
            $"Invalid {fieldName} value '{raw}'. Allowed values: {allowed}."));
        return null;
    }

    private static string NormalizeHeader(string header)
    {
        if (string.IsNullOrWhiteSpace(header))
        {
            return string.Empty;
        }

        var sb = new StringBuilder(header.Length);
        foreach (var ch in header)
        {
            if (char.IsLetterOrDigit(ch))
            {
                sb.Append(char.ToLowerInvariant(ch));
            }
        }
        return sb.ToString();
    }

    private sealed record RawSpreadsheetRow(
        int RowNumber,
        string ModulePath,
        string Title,
        string Preconditions,
        string Priority,
        string Type,
        string AutomationStatus,
        string Tags,
        string StepAction,
        string StepTestData,
        string StepExpectedResult)
    {
        public bool IsCompletelyBlank =>
            string.IsNullOrEmpty(ModulePath) &&
            string.IsNullOrEmpty(Title) &&
            string.IsNullOrEmpty(Preconditions) &&
            string.IsNullOrEmpty(Priority) &&
            string.IsNullOrEmpty(Type) &&
            string.IsNullOrEmpty(AutomationStatus) &&
            string.IsNullOrEmpty(Tags) &&
            string.IsNullOrEmpty(StepAction) &&
            string.IsNullOrEmpty(StepTestData) &&
            string.IsNullOrEmpty(StepExpectedResult);
    }

    private sealed class CaseAccumulator(
        int rowNumber,
        string? modulePath,
        string title,
        string? preconditions,
        TestCasePriority? priority,
        TestCaseType? type,
        AutomationStatus? automationStatus,
        IReadOnlyList<string>? tags)
    {
        public List<TestStepRequest> Steps { get; } = [];

        public TestCaseBulkImportService.BulkImportRowInput ToInput() =>
            new(rowNumber, new BulkTestCaseItemRequest(
                null,
                modulePath,
                title,
                preconditions,
                priority,
                type,
                automationStatus,
                tags,
                Steps));
    }
}
