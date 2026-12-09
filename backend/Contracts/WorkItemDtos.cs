using System.ComponentModel.DataAnnotations;
using TestCaseMgmt.Api.Domain;

namespace TestCaseMgmt.Api.Contracts;

public sealed record WorkItemSummaryDto(
    int Id,
    int ProjectId,
    int WorkItemNumber,
    string WorkItemKey,
    WorkItemType Type,
    string Title,
    WorkItemStatus Status,
    WorkItemPriority Priority,
    int? ParentId,
    string? ParentKey,
    string? ParentTitle,
    int? AssigneeUserId,
    string? AssigneeName,
    int ChildCount,
    int CommentCount,
    int LinkedTestCaseCount,
    string RowVersion,
    int CreatedByUserId,
    int UpdatedByUserId,
    DateTime CreatedAt,
    DateTime UpdatedAt);

public sealed record WorkItemParentSummaryDto(
    int Id,
    string WorkItemKey,
    string Title,
    WorkItemType Type,
    WorkItemStatus Status);

public sealed record WorkItemChildSummaryDto(
    int Id,
    string WorkItemKey,
    string Title,
    WorkItemType Type,
    WorkItemStatus Status,
    WorkItemPriority Priority,
    int? AssigneeUserId,
    string? AssigneeName);

public sealed record WorkItemLinkedAttachmentDto(
    int Id,
    string OriginalFileName,
    string ContentType,
    long SizeBytes);

public sealed record WorkItemLinkedRunItemDto(
    int TestRunItemId,
    int TestRunId,
    string TestRunName,
    string? Environment,
    string CaseKeySnapshot,
    string TitleSnapshot,
    TestRunItemStatus Status,
    string? Comment,
    string? ExecutedByName,
    DateTime? ExecutedAt,
    IReadOnlyList<WorkItemLinkedAttachmentDto> Attachments);

public sealed record WorkItemDetailDto(
    int Id,
    int ProjectId,
    int WorkItemNumber,
    string WorkItemKey,
    WorkItemType Type,
    string Title,
    string? Description,
    string? AcceptanceCriteria,
    WorkItemStatus Status,
    WorkItemPriority Priority,
    int? ParentId,
    WorkItemParentSummaryDto? Parent,
    IReadOnlyList<WorkItemChildSummaryDto> Children,
    IReadOnlyList<WorkItemLinkedRunItemDto> LinkedRunItems,
    int? AssigneeUserId,
    string? AssigneeName,
    int CreatedByUserId,
    string CreatedByName,
    int UpdatedByUserId,
    string UpdatedByName,
    int CommentCount,
    int LinkedTestCaseCount,
    string RowVersion,
    DateTime CreatedAt,
    DateTime UpdatedAt);

public sealed record CreateWorkItemRequest(
    WorkItemType Type,
    [Required, MaxLength(300)] string Title,
    int? ParentId = null,
    [MaxLength(20000)] string? Description = null,
    [MaxLength(20000)] string? AcceptanceCriteria = null,
    WorkItemStatus? Status = null,
    WorkItemPriority? Priority = null,
    int? AssigneeUserId = null);

public sealed record UpdateWorkItemRequest(
    WorkItemType Type,
    int? ParentId,
    [Required, MaxLength(300)] string Title,
    [MaxLength(20000)] string? Description,
    [MaxLength(20000)] string? AcceptanceCriteria,
    WorkItemStatus Status,
    WorkItemPriority Priority,
    int? AssigneeUserId,
    [Required] string RowVersion);

public sealed record UpdateWorkItemStatusRequest(
    WorkItemStatus Status,
    [Required] string RowVersion);

public sealed record WorkItemHistoryDto(
    int Id,
    int WorkItemId,
    int ChangedByUserId,
    string ChangedByName,
    DateTime ChangedAt,
    string FieldName,
    string? OldValue,
    string? NewValue,
    string Summary);

public sealed record WorkItemCommentDto(
    int Id,
    int WorkItemId,
    int AuthorUserId,
    string AuthorName,
    string AuthorUsername,
    string Body,
    DateTime CreatedAt,
    DateTime UpdatedAt);

public sealed record CreateWorkItemCommentRequest(
    [Required, MaxLength(8000)] string Body);

public sealed record UpdateWorkItemCommentRequest(
    [Required, MaxLength(8000)] string Body);
