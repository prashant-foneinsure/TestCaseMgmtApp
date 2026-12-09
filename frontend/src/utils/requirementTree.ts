import type {
  CoverageStatus,
  RequirementTreeNodeDto,
  WorkItemStatus,
  WorkItemType,
} from '../types/api';

export interface RequirementTreeFilterCriteria {
  search: string;
  type: WorkItemType | '';
  status: WorkItemStatus | '';
  coverageStatus: CoverageStatus | '';
}

export function collectAllRequirementIds(nodes: RequirementTreeNodeDto[]): number[] {
  const ids: number[] = [];
  const stack = [...nodes];
  while (stack.length > 0) {
    const current = stack.pop()!;
    ids.push(current.id);
    for (const child of current.children) {
      stack.push(child);
    }
  }
  return ids;
}

export function hasActiveTreeFilters(criteria: RequirementTreeFilterCriteria): boolean {
  return (
    criteria.search.trim().length > 0 ||
    criteria.type !== '' ||
    criteria.status !== '' ||
    criteria.coverageStatus !== ''
  );
}

/**
 * Filters a requirement hierarchy while keeping ancestor nodes visible when any descendant matches.
 */
export function filterRequirementTree(
  nodes: RequirementTreeNodeDto[],
  criteria: RequirementTreeFilterCriteria,
): { filteredNodes: RequirementTreeNodeDto[]; autoExpandedIds: Set<number> } {
  const autoExpandedIds = new Set<number>();
  if (!hasActiveTreeFilters(criteria)) {
    return { filteredNodes: nodes, autoExpandedIds };
  }

  const term = criteria.search.trim().toLowerCase();

  function matchesSelf(node: RequirementTreeNodeDto): boolean {
    if (term) {
      const keyMatch = node.workItemKey.toLowerCase().includes(term);
      const titleMatch = node.title.toLowerCase().includes(term);
      const assigneeMatch = (node.assigneeName ?? '').toLowerCase().includes(term);
      if (!keyMatch && !titleMatch && !assigneeMatch) {
        return false;
      }
    }
    if (criteria.type && node.type !== criteria.type) {
      return false;
    }
    if (criteria.status && node.status !== criteria.status) {
      return false;
    }
    if (criteria.coverageStatus && node.coverageStatus !== criteria.coverageStatus) {
      return false;
    }
    return true;
  }

  function filterRecursive(node: RequirementTreeNodeDto): RequirementTreeNodeDto | null {
    const filteredChildren: RequirementTreeNodeDto[] = [];
    for (const child of node.children) {
      const filteredChild = filterRecursive(child);
      if (filteredChild) {
        filteredChildren.push(filteredChild);
      }
    }

    if (filteredChildren.length > 0) {
      autoExpandedIds.add(node.id);
    }

    if (matchesSelf(node) || filteredChildren.length > 0) {
      return {
        ...node,
        children: filteredChildren,
      };
    }

    return null;
  }

  const filteredNodes: RequirementTreeNodeDto[] = [];
  for (const root of nodes) {
    const filteredRoot = filterRecursive(root);
    if (filteredRoot) {
      filteredNodes.push(filteredRoot);
    }
  }

  return { filteredNodes, autoExpandedIds };
}
