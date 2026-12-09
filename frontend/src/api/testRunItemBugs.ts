import type {
  BugSuggestionDto,
  CreateBugFromTestRunItemRequest,
  LinkTestRunItemBugRequest,
  TestRunItemDto,
  WorkItemDetailDto,
} from '../types/api';
import { apiFetch } from './client';

/**
 * Lists existing project bugs already linked to the run item's test case or to its past failures.
 */
export function getBugSuggestionsApi(
  itemId: number,
  signal?: AbortSignal,
): Promise<BugSuggestionDto[]> {
  return apiFetch<BugSuggestionDto[]>(`/api/test-run-items/${itemId}/bug-suggestions`, {
    signal,
  });
}

/**
 * Creates a new Bug from a test run item and links it to the run item (and optionally the test case).
 */
export function createBugFromTestRunItemApi(
  itemId: number,
  request: CreateBugFromTestRunItemRequest,
): Promise<WorkItemDetailDto> {
  return apiFetch<WorkItemDetailDto>(`/api/test-run-items/${itemId}/create-bug`, {
    method: 'POST',
    body: JSON.stringify(request),
  });
}

/**
 * Links an existing work item (bug) to a test run item and returns the updated run item.
 */
export function linkTestRunItemBugApi(
  itemId: number,
  request: LinkTestRunItemBugRequest,
): Promise<TestRunItemDto> {
  return apiFetch<TestRunItemDto>(`/api/test-run-items/${itemId}/link-bug`, {
    method: 'PUT',
    body: JSON.stringify(request),
  });
}

/**
 * Removes the linked bug from a test run item.
 */
export function unlinkTestRunItemBugApi(itemId: number): Promise<void> {
  return apiFetch<void>(`/api/test-run-items/${itemId}/link-bug`, {
    method: 'DELETE',
  });
}
