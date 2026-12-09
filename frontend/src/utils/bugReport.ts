import type {
  TestRunDetailDto,
  TestRunItemDto,
  TestRunLinkedWorkItemDto,
  WorkItemDetailDto,
} from '../types/api';
import { parseSnapshotSteps } from './testRunBadges';

export const BUG_TITLE_MAX_LENGTH = 300;
export const BUG_DESCRIPTION_MAX_LENGTH = 20000;

function truncate(value: string, maxLength: number): string {
  return value.length <= maxLength ? value : value.slice(0, maxLength);
}

function formatUtcStamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())} ${pad(
    date.getUTCHours(),
  )}:${pad(date.getUTCMinutes())} UTC`;
}

/**
 * Builds the default bug title: "[Bug] {CaseKey}: {Title}".
 */
export function buildDefaultBugTitle(item: TestRunItemDto): string {
  return truncate(`[Bug] ${item.caseKeySnapshot}: ${item.titleSnapshot}`, BUG_TITLE_MAX_LENGTH);
}

/**
 * Builds a pre-filled bug description mirroring the backend's default bug report layout.
 */
export function buildDefaultBugDescription(
  run: Pick<TestRunDetailDto, 'id' | 'name' | 'environment'>,
  item: TestRunItemDto,
): string {
  const lines: string[] = [];
  lines.push(`**Source Test Run:** ${run.name} (Run #${run.id})`);

  if (run.environment?.trim()) {
    lines.push(`**Environment:** ${run.environment.trim()}`);
  }

  if (item.modulePathSnapshot?.trim()) {
    lines.push(`**Module:** ${item.modulePathSnapshot.trim()}`);
  }

  lines.push(`**Test Case:** ${item.caseKeySnapshot} — ${item.titleSnapshot}`);
  lines.push(`**Execution Status:** ${item.status}`);

  if (item.executedByName && item.executedAt) {
    lines.push(`**Executed By:** ${item.executedByName} at ${formatUtcStamp(item.executedAt)}`);
  }

  if (item.comment?.trim()) {
    lines.push('');
    lines.push('**Failure Notes:**');
    lines.push(item.comment.trim());
  }

  if (item.preconditionsSnapshot?.trim()) {
    lines.push('');
    lines.push('**Preconditions:**');
    lines.push(item.preconditionsSnapshot.trim());
  }

  const steps = parseSnapshotSteps(item);
  if (steps.length > 0) {
    lines.push('');
    lines.push('**Test Steps:**');
    for (const step of steps) {
      const dataPart = step.testData?.trim() ? ` (Data: ${step.testData.trim()})` : '';
      const expectedPart = step.expectedResult?.trim()
        ? ` -> Expected: ${step.expectedResult.trim()}`
        : '';
      lines.push(`${step.stepNumber}. ${step.action}${dataPart}${expectedPart}`);
    }
  }

  lines.push('');
  if (item.attachments.length > 0) {
    const names = [...item.attachments]
      .sort((a, b) => a.uploadedAt.localeCompare(b.uploadedAt) || a.id - b.id)
      .map((a) => a.originalFileName)
      .join(', ');
    lines.push(`**Screenshots Attached:** ${item.attachments.length} (${names})`);
  } else {
    lines.push('**Screenshots Attached:** 0');
  }

  return truncate(lines.join('\n').trimEnd(), BUG_DESCRIPTION_MAX_LENGTH);
}

/**
 * Projects a full work item detail into the compact linked-work-item summary used on run items.
 */
export function toLinkedWorkItemSummary(
  detail: Pick<WorkItemDetailDto, 'id' | 'workItemKey' | 'type' | 'title' | 'status' | 'priority'>,
): TestRunLinkedWorkItemDto {
  return {
    id: detail.id,
    workItemKey: detail.workItemKey,
    type: detail.type,
    title: detail.title,
    status: detail.status,
    priority: detail.priority,
  };
}
