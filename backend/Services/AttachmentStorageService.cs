using Microsoft.Extensions.Options;
using TestCaseMgmt.Api.Configuration;

namespace TestCaseMgmt.Api.Services;

/// <summary>
/// Validates and persists screenshot evidence files outside the repository under Storage:UploadsPath.
/// </summary>
public sealed class AttachmentStorageService
{
    private static readonly byte[] PngSignature = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A];

    private readonly string _rootPath;
    private readonly string _rootPathWithSeparator;
    private readonly long _maxFileSizeBytes;

    public AttachmentStorageService(IOptions<StorageOptions> options)
    {
        var rawPath = options.Value.UploadsPath;
        if (string.IsNullOrWhiteSpace(rawPath))
        {
            throw new InvalidOperationException("Storage:UploadsPath is not configured.");
        }

        _rootPath = Path.GetFullPath(rawPath.Trim());
        _rootPathWithSeparator = _rootPath.EndsWith(Path.DirectorySeparatorChar)
            ? _rootPath
            : _rootPath + Path.DirectorySeparatorChar;
        _maxFileSizeBytes = options.Value.MaxFileSizeBytes > 0
            ? options.Value.MaxFileSizeBytes
            : 10 * 1024 * 1024;
    }

    public sealed record SaveResult(
        bool Success,
        string? ErrorTitle,
        string? ErrorDetail,
        string? OriginalFileName,
        string? StoredFileName,
        string? ContentType,
        long SizeBytes);

    public async Task<SaveResult> SaveImageAsync(IFormFile? file, CancellationToken ct)
    {
        if (file is null || file.Length <= 0)
        {
            return Fail("Empty attachment", "An image file is required.");
        }

        if (file.Length > _maxFileSizeBytes)
        {
            return Fail(
                "Attachment too large",
                $"Attachment size ({file.Length} bytes) exceeds the maximum allowed size of {_maxFileSizeBytes / (1024 * 1024)} MB.");
        }

        var declaredMime = NormalizeContentType(file.ContentType);
        if (declaredMime is not ("image/png" or "image/jpeg" or "image/webp"))
        {
            return Fail(
                "Unsupported attachment type",
                "Only image/png, image/jpeg, and image/webp files are allowed.");
        }

        await using var inputStream = file.OpenReadStream();
        var header = new byte[12];
        var headerBytesRead = await ReadExactUpToAsync(inputStream, header, ct);

        var detected = DetectImageFormat(header.AsSpan(0, headerBytesRead));
        if (detected is null || !string.Equals(detected.Value.ContentType, declaredMime, StringComparison.Ordinal))
        {
            return Fail(
                "Invalid image content",
                "File content does not match a valid PNG, JPEG, or WebP image.");
        }

        Directory.CreateDirectory(_rootPath);

        var storedFileName = $"{Guid.NewGuid():N}{detected.Value.Extension}";
        var fullPath = Path.Combine(_rootPath, storedFileName);

        try
        {
            await using var outputStream = new FileStream(
                fullPath,
                FileMode.CreateNew,
                FileAccess.Write,
                FileShare.None,
                bufferSize: 81920,
                useAsync: true);

            await outputStream.WriteAsync(header.AsMemory(0, headerBytesRead), ct);
            await inputStream.CopyToAsync(outputStream, 81920, ct);
            await outputStream.FlushAsync(ct);
        }
        catch
        {
            TryDeletePhysicalFile(fullPath);
            throw;
        }

        var originalName = Path.GetFileName(file.FileName);
        if (string.IsNullOrWhiteSpace(originalName))
        {
            originalName = $"screenshot{detected.Value.Extension}";
        }
        else if (originalName.Length > 260)
        {
            originalName = originalName[^260..];
        }

        return new SaveResult(
            true,
            null,
            null,
            originalName,
            storedFileName,
            detected.Value.ContentType,
            file.Length);
    }

    public bool TryResolveExistingFilePath(string storedFileName, out string fullPath)
    {
        fullPath = string.Empty;
        if (string.IsNullOrWhiteSpace(storedFileName) ||
            Path.GetFileName(storedFileName) != storedFileName)
        {
            return false;
        }

        var candidate = Path.GetFullPath(Path.Combine(_rootPath, storedFileName));
        if (!candidate.StartsWith(_rootPathWithSeparator, StringComparison.OrdinalIgnoreCase))
        {
            return false;
        }

        if (!File.Exists(candidate))
        {
            return false;
        }

        fullPath = candidate;
        return true;
    }

    public void DeleteIfExists(string storedFileName)
    {
        if (TryResolveExistingFilePath(storedFileName, out var fullPath))
        {
            TryDeletePhysicalFile(fullPath);
        }
    }

    private static void TryDeletePhysicalFile(string fullPath)
    {
        try
        {
            if (File.Exists(fullPath))
            {
                File.Delete(fullPath);
            }
        }
        catch
        {
            // Best-effort cleanup so caller errors are not masked.
        }
    }

    private static string NormalizeContentType(string? contentType)
    {
        if (string.IsNullOrWhiteSpace(contentType))
        {
            return string.Empty;
        }

        var semiIndex = contentType.IndexOf(';');
        var raw = semiIndex >= 0 ? contentType[..semiIndex] : contentType;
        return raw.Trim().ToLowerInvariant();
    }

    private static async Task<int> ReadExactUpToAsync(Stream stream, byte[] buffer, CancellationToken ct)
    {
        var totalRead = 0;
        while (totalRead < buffer.Length)
        {
            var read = await stream.ReadAsync(buffer.AsMemory(totalRead, buffer.Length - totalRead), ct);
            if (read == 0)
            {
                break;
            }

            totalRead += read;
        }

        return totalRead;
    }

    private static (string ContentType, string Extension)? DetectImageFormat(ReadOnlySpan<byte> header)
    {
        if (header.Length >= PngSignature.Length && header[..PngSignature.Length].SequenceEqual(PngSignature))
        {
            return ("image/png", ".png");
        }

        if (header.Length >= 3 && header[0] == 0xFF && header[1] == 0xD8 && header[2] == 0xFF)
        {
            return ("image/jpeg", ".jpg");
        }

        if (header.Length >= 12 &&
            header[0] == (byte)'R' && header[1] == (byte)'I' && header[2] == (byte)'F' && header[3] == (byte)'F' &&
            header[8] == (byte)'W' && header[9] == (byte)'E' && header[10] == (byte)'B' && header[11] == (byte)'P')
        {
            return ("image/webp", ".webp");
        }

        return null;
    }

    private static SaveResult Fail(string title, string detail) =>
        new(false, title, detail, null, null, null, 0);
}
