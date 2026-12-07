import type { ModuleTreeNodeDto } from '../types/api';

export function findModuleById(
  nodes: ModuleTreeNodeDto[],
  targetId: number,
): ModuleTreeNodeDto | null {
  for (const node of nodes) {
    if (node.id === targetId) {
      return node;
    }
    const found = findModuleById(node.children, targetId);
    if (found) {
      return found;
    }
  }
  return null;
}

export function getModuleBreadcrumb(
  nodes: ModuleTreeNodeDto[],
  targetId: number,
): ModuleTreeNodeDto[] {
  for (const node of nodes) {
    if (node.id === targetId) {
      return [node];
    }
    const childPath = getModuleBreadcrumb(node.children, targetId);
    if (childPath.length > 0) {
      return [node, ...childPath];
    }
  }
  return [];
}

export function collectAllModuleIds(nodes: ModuleTreeNodeDto[]): number[] {
  const ids: number[] = [];
  const stack = [...nodes];
  while (stack.length > 0) {
    const current = stack.pop();
    if (!current) continue;
    ids.push(current.id);
    for (const child of current.children) {
      stack.push(child);
    }
  }
  return ids;
}

export function collectSubtreeIds(root: ModuleTreeNodeDto): Set<number> {
  const ids = new Set<number>();
  const stack = [root];
  while (stack.length > 0) {
    const current = stack.pop();
    if (!current) continue;
    ids.add(current.id);
    for (const child of current.children) {
      stack.push(child);
    }
  }
  return ids;
}

export interface FlattenedModuleOption {
  node: ModuleTreeNodeDto;
  depth: number;
}

export function flattenModuleTree(
  nodes: ModuleTreeNodeDto[],
  depth = 0,
): FlattenedModuleOption[] {
  const result: FlattenedModuleOption[] = [];
  for (const node of nodes) {
    result.push({ node, depth });
    if (node.children.length > 0) {
      result.push(...flattenModuleTree(node.children, depth + 1));
    }
  }
  return result;
}

export interface ModulePathOption {
  id: number;
  name: string;
  path: string;
}

export function flattenModulePaths(
  nodes: ModuleTreeNodeDto[],
  parentPath = '',
): ModulePathOption[] {
  const result: ModulePathOption[] = [];
  for (const node of nodes) {
    const path = parentPath ? `${parentPath} / ${node.name}` : node.name;
    result.push({ id: node.id, name: node.name, path });
    if (node.children.length > 0) {
      result.push(...flattenModulePaths(node.children, path));
    }
  }
  return result;
}
