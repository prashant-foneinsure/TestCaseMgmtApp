using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using TestCaseMgmt.Api.Contracts;
using TestCaseMgmt.Api.Data;
using TestCaseMgmt.Api.Domain;
using TestCaseMgmt.Api.Domain.Entities;
using TestCaseMgmt.Api.Security;
using TestCaseMgmt.Api.Services;

namespace TestCaseMgmt.Api.Controllers;

[ApiController]
[Authorize]
public sealed class TestRunAttachmentsController(
    AppDbContext db,
    ProjectAccessService accessService,
    AttachmentStorageService storageService) : ControllerBase
{
    [HttpPost("api/test-run-items/{itemId:int}/attachments")]
    [RequestSizeLimit(11 * 1024 * 1024)]
    public async Task<ActionResult<TestRunAttachmentDto>> Upload(
        int itemId,
        IFormFile? file,
        CancellationToken ct)
    {
        var userId = User.GetUserId();
        if (userId is null)
        {
            return Unauthorized();
        }

        var itemInfo = await db.TestRunItems
            .AsNoTracking()
            .Where(i => i.Id == itemId)
            .Select(i => new { i.Id, i.TestRun.ProjectId, RunStatus = i.TestRun.Status })
            .FirstOrDefaultAsync(ct);

        if (itemInfo is null)
        {
            return NotFound();
        }

        var access = await accessService.GetAccessAsync(itemInfo.ProjectId, userId.Value, User.GetSystemRole(), ct);
        if (!access.CanExecuteTestRuns)
        {
            return Forbid();
        }

        if (itemInfo.RunStatus == TestRunStatus.Archived)
        {
            return BadRequest(new ProblemDetails
            {
                Status = StatusCodes.Status400BadRequest,
                Title = "Test run archived",
                Detail = "Attachments cannot be uploaded to an archived test run."
            });
        }

        var saveResult = await storageService.SaveImageAsync(file, ct);
        if (!saveResult.Success || saveResult.StoredFileName is null)
        {
            return BadRequest(new ProblemDetails
            {
                Status = StatusCodes.Status400BadRequest,
                Title = saveResult.ErrorTitle ?? "Invalid attachment",
                Detail = saveResult.ErrorDetail ?? "Could not store attachment."
            });
        }

        var attachment = new TestRunAttachment
        {
            TestRunItemId = itemId,
            OriginalFileName = saveResult.OriginalFileName!,
            StoredFileName = saveResult.StoredFileName,
            ContentType = saveResult.ContentType!,
            SizeBytes = saveResult.SizeBytes,
            UploadedByUserId = userId.Value,
            UploadedAt = DateTime.UtcNow
        };

        try
        {
            db.TestRunAttachments.Add(attachment);
            await db.SaveChangesAsync(ct);
        }
        catch
        {
            storageService.DeleteIfExists(saveResult.StoredFileName);
            throw;
        }

        var uploadedByName = await db.Users
            .AsNoTracking()
            .Where(u => u.Id == userId.Value)
            .Select(u => u.FullName)
            .FirstAsync(ct);

        return Created(
            $"/api/attachments/{attachment.Id}",
            new TestRunAttachmentDto(
                attachment.Id,
                attachment.TestRunItemId,
                attachment.OriginalFileName,
                attachment.ContentType,
                attachment.SizeBytes,
                attachment.UploadedByUserId,
                uploadedByName,
                attachment.UploadedAt));
    }

    [HttpGet("api/attachments/{id:int}")]
    public async Task<IActionResult> Download(int id, CancellationToken ct)
    {
        var userId = User.GetUserId();
        if (userId is null)
        {
            return Unauthorized();
        }

        var attachment = await db.TestRunAttachments
            .AsNoTracking()
            .Where(a => a.Id == id)
            .Select(a => new
            {
                a.Id,
                a.StoredFileName,
                a.ContentType,
                ProjectId = a.TestRunItem.TestRun.ProjectId
            })
            .FirstOrDefaultAsync(ct);

        if (attachment is null)
        {
            return NotFound();
        }

        var access = await accessService.GetAccessAsync(attachment.ProjectId, userId.Value, User.GetSystemRole(), ct);
        if (!access.HasReadAccess)
        {
            return Forbid();
        }

        if (!storageService.TryResolveExistingFilePath(attachment.StoredFileName, out var fullPath))
        {
            return NotFound();
        }

        return PhysicalFile(fullPath, attachment.ContentType, enableRangeProcessing: true);
    }

    [HttpDelete("api/attachments/{id:int}")]
    public async Task<IActionResult> Delete(int id, CancellationToken ct)
    {
        var userId = User.GetUserId();
        if (userId is null)
        {
            return Unauthorized();
        }

        var attachment = await db.TestRunAttachments
            .Include(a => a.TestRunItem)
                .ThenInclude(i => i.TestRun)
            .FirstOrDefaultAsync(a => a.Id == id, ct);

        if (attachment is null)
        {
            return NotFound();
        }

        var access = await accessService.GetAccessAsync(
            attachment.TestRunItem.TestRun.ProjectId,
            userId.Value,
            User.GetSystemRole(),
            ct);

        if (!access.CanExecuteTestRuns)
        {
            return Forbid();
        }

        if (attachment.TestRunItem.TestRun.Status == TestRunStatus.Archived)
        {
            return BadRequest(new ProblemDetails
            {
                Status = StatusCodes.Status400BadRequest,
                Title = "Test run archived",
                Detail = "Attachments cannot be deleted from an archived test run."
            });
        }

        var storedFileName = attachment.StoredFileName;
        db.TestRunAttachments.Remove(attachment);
        await db.SaveChangesAsync(ct);

        storageService.DeleteIfExists(storedFileName);
        return NoContent();
    }
}
